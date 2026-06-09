from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, BackgroundTasks
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from pathlib import Path
import os

# Load environment variables BEFORE importing local modules that read env at
# import time (e.g. emailer.py reads SENDGRID_API_KEY at module load).
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import logging
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt

from pricing import (
    VAT_RATE, TIME_SLOTS, RESOURCES, CATEGORIES, PACKAGES,
    find_package, compute_quote, slots_conflict,
)
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionResponse, CheckoutStatusResponse, CheckoutSessionRequest,
)
from emailer import send_booking_confirmation, send_payment_confirmation, send_quote_request, send_admin_notification

logger = logging.getLogger(__name__)

# Defensive env reads: never crash at import-time if a var is momentarily
# missing during container/orchestrator startup (prevents restart loops).
mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
db_name = os.environ.get("DB_NAME", "streamvans")
if not os.environ.get("MONGO_URL"):
    logger.warning("MONGO_URL not set; falling back to localhost.")
if not os.environ.get("DB_NAME"):
    logger.warning("DB_NAME not set; falling back to 'streamvans'.")

client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
db = client[db_name]

JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret")
JWT_ALGO = "HS256"
STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "staff@streamvans.com")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD", "StreamVans2026!")
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "sk_test_emergent")
DEPOSIT_RATE = 0.30  # minimum online deposit = 30% of the booking total

app = FastAPI(title="StreamVans Ltd API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def gen_booking_id():
    d = datetime.now(timezone.utc)
    rand = uuid.uuid4().hex[:4].upper()
    return f"SV-{d.strftime('%Y%m%d')}-{rand}"


# ---------------- Models ----------------
class LoginInput(BaseModel):
    email: str
    password: str


class QuoteInput(BaseModel):
    category: str
    packageId: str
    fields: Dict[str, Any] = Field(default_factory=dict)


class BookingInput(BaseModel):
    customerName: str
    email: EmailStr
    phone: str
    createdBy: str = "Customer online"
    category: str
    packageId: str
    fields: Dict[str, Any] = Field(default_factory=dict)
    bookingDate: str
    timeSlot: str
    pickup: str = ""
    dropoff: str = ""
    notes: str = ""
    paymentChoice: str = "Pay online"
    termsAccepted: bool = False
    privacyAccepted: bool = False
    insuranceAccepted: bool = False
    accuracyAccepted: bool = False


class StatusUpdate(BaseModel):
    status: str


class BookingStartedInput(BaseModel):
    customerName: str = ""
    email: str = ""
    phone: str = ""
    category: str = ""
    packageId: str = ""
    fields: Dict[str, Any] = Field(default_factory=dict)
    bookingDate: str = ""
    timeSlot: str = ""
    pickup: str = ""
    dropoff: str = ""
    notes: str = ""
    paymentChoice: str = ""



class BlockInput(BaseModel):
    resource: str
    date: str
    slot: str
    note: str = ""


class CheckoutInput(BaseModel):
    bookingId: str
    origin_url: str
    amount: Optional[float] = None   # amount to charge now (deposit/custom); None = full total
    paymentType: str = "full"        # full | deposit | custom


class QuoteRequestInput(BaseModel):
    name: str
    email: EmailStr
    phone: str
    serviceType: str = ""
    pickupPostcode: str = ""
    deliveryPostcode: str = ""
    date: str = ""
    description: str = ""


# ---------------- Auth helpers ----------------
def create_token(email: str) -> str:
    payload = {"sub": email, "role": "staff", "exp": datetime.now(timezone.utc) + timedelta(hours=12)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def require_staff(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        if payload.get("role") != "staff":
            raise HTTPException(status_code=403, detail="Forbidden")
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


def clean(doc: dict) -> dict:
    doc = dict(doc)
    doc.pop("_id", None)
    return doc


async def availability_for_resource(resource_id: str, date: str, slot: str) -> bool:
    cursor = db.bookings.find(
        {"resource": resource_id, "date": date, "status": {"$ne": "Cancelled"}},
        {"slot": 1, "_id": 0},
    )
    async for b in cursor:
        if slots_conflict(b["slot"], slot):
            return False
    cursor = db.blocks.find(
        {"resource": resource_id, "date": date},
        {"slot": 1, "_id": 0},
    )
    async for b in cursor:
        if slots_conflict(b["slot"], slot):
            return False
    return True


# ---------------- Routes ----------------
@api_router.get("/")
async def root():
    return {"message": "StreamVans Ltd API"}


@api_router.get("/health")
async def health():
    # Lightweight liveness probe - no DB call so it always responds fast.
    return {"status": "ok"}


@api_router.get("/config")
async def config():
    stripe_mode = "live" if STRIPE_API_KEY.startswith("sk_live") else "test"
    return {"categories": CATEGORIES, "packages": PACKAGES, "resources": RESOURCES,
            "timeSlots": TIME_SLOTS, "vatRate": VAT_RATE, "stripeMode": stripe_mode}


@api_router.post("/auth/staff/login")
async def staff_login(data: LoginInput):
    if data.email == STAFF_EMAIL and data.password == STAFF_PASSWORD:
        return {"token": create_token(data.email), "email": data.email}
    raise HTTPException(status_code=401, detail="Invalid credentials")


@api_router.post("/quote")
async def quote(data: QuoteInput):
    pkg = find_package(data.category, data.packageId)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    return compute_quote(pkg, data.fields)


@api_router.post("/quote-request")
async def quote_request(data: QuoteRequestInput, background_tasks: BackgroundTasks):
    record = {
        "id": f"QR-{uuid.uuid4().hex[:8].upper()}",
        "createdAt": now_iso(),
        **data.dict(),
        "status": "New",
    }
    await db.quote_requests.insert_one(record)
    background_tasks.add_task(send_quote_request, dict(record))
    return {"ok": True, "id": record["id"]}


@api_router.get("/quote-requests")
async def list_quote_requests(_: dict = Depends(require_staff)):
    docs = await db.quote_requests.find({}, {"_id": 0}).sort("createdAt", -1).to_list(1000)
    return docs


@api_router.get("/availability")
async def availability(date: str):
    # Fetch all bookings & blocks for the date once (2 queries total), then
    # compute availability per resource/slot in memory (avoids N+1 queries).
    bookings = await db.bookings.find(
        {"date": date, "status": {"$ne": "Cancelled"}},
        {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)
    blocks = await db.blocks.find(
        {"date": date},
        {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)

    taken = {}  # resource_id -> list of occupied slots
    for entry in [*bookings, *blocks]:
        taken.setdefault(entry["resource"], []).append(entry["slot"])

    result = []
    for r in RESOURCES:
        occupied = taken.get(r["id"], [])
        free = [slot for slot in TIME_SLOTS
                if not any(slots_conflict(o, slot) for o in occupied)]
        result.append({**r, "freeSlots": free, "available": len(free) > 0})
    return result


@api_router.post("/bookings")
async def create_booking(data: BookingInput, background_tasks: BackgroundTasks):
    pkg = find_package(data.category, data.packageId)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    if not (data.termsAccepted and data.privacyAccepted and data.insuranceAccepted and data.accuracyAccepted):
        raise HTTPException(status_code=400, detail="All policies must be accepted")
    if not await availability_for_resource(pkg["resource"], data.bookingDate, data.timeSlot):
        raise HTTPException(status_code=409, detail="Resource not available for the selected date/slot")

    q = compute_quote(pkg, data.fields)
    booking = {
        "id": gen_booking_id(),
        "createdAt": now_iso(),
        "customerName": data.customerName,
        "email": data.email,
        "phone": data.phone,
        "createdBy": data.createdBy,
        "category": data.category,
        "packageId": data.packageId,
        "package": pkg["name"],
        "resource": pkg["resource"],
        "date": data.bookingDate,
        "slot": data.timeSlot,
        "pickup": data.pickup,
        "dropoff": data.dropoff,
        "notes": data.notes,
        "breakdown": q["breakdown"],
        "subtotal": q["subtotal"],
        "vat": q["vat"],
        "total": q["total"],
        "paymentChoice": data.paymentChoice,
        "paymentStatus": "unpaid",
        "status": "Awaiting Payment" if data.paymentChoice == "Pay online" else "Confirmed",
    }
    await db.bookings.insert_one(booking)
    background_tasks.add_task(send_booking_confirmation, dict(booking))
    background_tasks.add_task(send_admin_notification, clean(dict(booking)), "created")
    return clean(booking)


@api_router.post("/bookings/started")
async def booking_started(data: BookingStartedInput, background_tasks: BackgroundTasks):
    """Lightweight abandoned-cart signal: notify admin a booking was started
    but not yet completed. Does not persist to the bookings collection."""
    pkg = find_package(data.category, data.packageId)
    if pkg:
        q = compute_quote(pkg, data.fields)
    else:
        q = {"breakdown": [], "subtotal": 0, "vat": 0, "total": 0}
    draft = {
        "id": gen_booking_id(),
        "createdAt": now_iso(),
        "customerName": data.customerName,
        "email": data.email,
        "phone": data.phone,
        "createdBy": "Customer online",
        "category": data.category,
        "package": pkg["name"] if pkg else data.packageId,
        "date": data.bookingDate,
        "slot": data.timeSlot,
        "pickup": data.pickup,
        "dropoff": data.dropoff,
        "notes": data.notes,
        "breakdown": q["breakdown"],
        "subtotal": q["subtotal"],
        "vat": q["vat"],
        "total": q["total"],
        "paymentChoice": data.paymentChoice,
        "paymentStatus": "unpaid",
        "status": "Started (incomplete)",
    }
    background_tasks.add_task(send_admin_notification, draft, "started")
    return {"ok": True}


@api_router.get("/bookings")
async def list_bookings(_: dict = Depends(require_staff)):
    projection = {"_id": 0, "id": 1, "date": 1, "slot": 1, "package": 1,
                  "customerName": 1, "email": 1, "phone": 1, "total": 1,
                  "status": 1, "paymentStatus": 1, "category": 1, "createdAt": 1}
    docs = await db.bookings.find({}, projection).sort("createdAt", -1).to_list(1000)
    return [clean(d) for d in docs]


@api_router.get("/bookings/{booking_id}")
async def get_booking(booking_id: str):
    doc = await db.bookings.find_one({"id": booking_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Booking not found")
    return clean(doc)


@api_router.post("/bookings/{booking_id}/resend-confirmation")
async def resend_confirmation(booking_id: str, background_tasks: BackgroundTasks, _: dict = Depends(require_staff)):
    booking = await db.bookings.find_one({"id": booking_id})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    background_tasks.add_task(send_booking_confirmation, clean(booking))
    if booking.get("paymentStatus") == "paid":
        background_tasks.add_task(send_payment_confirmation, clean(booking))
    return {"ok": True}


@api_router.patch("/bookings/{booking_id}/status")
async def update_status(booking_id: str, data: StatusUpdate, background_tasks: BackgroundTasks, _: dict = Depends(require_staff)):
    res = await db.bookings.update_one({"id": booking_id}, {"$set": {"status": data.status}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Booking not found")
    booking = await db.bookings.find_one({"id": booking_id})
    if booking:
        if data.status == "Cancelled":
            background_tasks.add_task(send_admin_notification, clean(booking), "cancelled")
        elif data.status == "Confirmed":
            background_tasks.add_task(send_admin_notification, clean(booking), "confirmed")
    return {"ok": True}


@api_router.post("/blocks")
async def create_block(data: BlockInput, _: dict = Depends(require_staff)):
    block = {"id": f"BLK-{uuid.uuid4().hex[:8]}", "createdAt": now_iso(),
             "resource": data.resource, "date": data.date, "slot": data.slot,
             "note": data.note or "Blocked by staff", "status": "Blocked"}
    await db.blocks.insert_one(block)
    return clean(block)


@api_router.get("/blocks")
async def list_blocks():
    projection = {"_id": 0, "id": 1, "resource": 1, "date": 1, "slot": 1, "note": 1, "createdAt": 1}
    docs = await db.blocks.find({}, projection).sort("createdAt", -1).to_list(1000)
    return [clean(d) for d in docs]


@api_router.delete("/blocks/{block_id}")
async def delete_block(block_id: str, _: dict = Depends(require_staff)):
    res = await db.blocks.delete_one({"id": block_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Block not found")
    return {"ok": True}


# ---------------- Payments ----------------
def get_stripe(request: Request) -> StripeCheckout:
    host_url = str(request.base_url)
    webhook_url = f"{host_url}api/webhook/stripe"
    return StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)


@api_router.post("/payments/checkout/session")
async def create_checkout(data: CheckoutInput, request: Request):
    booking = await db.bookings.find_one({"id": data.bookingId})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    amount = float(booking["total"])  # server-side amount, never from frontend
    booking_total = round(amount, 2)
    deposit_min = round(booking_total * DEPOSIT_RATE, 2)

    # Decide how much to charge now. Defaults to the full total.
    pay_now = booking_total
    payment_type = "full"
    if data.amount is not None:
        pay_now = round(float(data.amount), 2)
        payment_type = data.paymentType if data.paymentType in ("deposit", "custom") else "custom"
        if pay_now < deposit_min - 0.01:
            raise HTTPException(status_code=400,
                                detail=f"Minimum payment is the 30% deposit (\u00a3{deposit_min:.2f}).")
        if pay_now > booking_total + 0.01:
            raise HTTPException(status_code=400, detail="Payment cannot exceed the booking total.")
    is_deposit = pay_now + 0.01 < booking_total

    origin = data.origin_url.rstrip("/")
    success_url = f"{origin}/?session_id={{CHECKOUT_SESSION_ID}}#booking"
    cancel_url = f"{origin}/#booking"
    metadata = {"bookingId": booking["id"], "email": booking["email"],
                "paymentType": payment_type, "isDeposit": str(is_deposit)}

    stripe_checkout = get_stripe(request)
    req = CheckoutSessionRequest(amount=pay_now, currency="gbp",
                                 success_url=success_url, cancel_url=cancel_url, metadata=metadata)
    session: CheckoutSessionResponse = await stripe_checkout.create_checkout_session(req)

    txn = {"id": str(uuid.uuid4()), "createdAt": now_iso(), "session_id": session.session_id,
           "bookingId": booking["id"], "email": booking["email"], "amount": pay_now,
           "bookingTotal": booking_total, "paymentType": payment_type, "isDeposit": is_deposit,
           "currency": "gbp", "metadata": metadata, "payment_status": "initiated", "status": "open"}
    await db.payment_transactions.insert_one(txn)
    return {"url": session.url, "session_id": session.session_id}


@api_router.get("/payments/checkout/status/{session_id}")
async def checkout_status(session_id: str, request: Request, background_tasks: BackgroundTasks):
    txn = await db.payment_transactions.find_one({"session_id": session_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")

    stripe_checkout = get_stripe(request)
    try:
        status: CheckoutStatusResponse = await stripe_checkout.get_checkout_status(session_id)
    except Exception as e:  # noqa: BLE001
        # A failed lookup (expired/unknown session, transient Stripe/proxy error, or a
        # key/account mismatch) must never 500 the return-from-payment poll. Fall back to
        # the last known status stored locally so the frontend can degrade gracefully.
        logger.warning("Stripe status lookup failed for %s: %s", session_id, e)
        return {"status": txn.get("status", "open"),
                "payment_status": txn.get("payment_status", "initiated"),
                "amount_total": None, "currency": txn.get("currency", "gbp")}

    # Only update + flip booking once (idempotent)
    already_paid = txn.get("payment_status") == "paid"
    await db.payment_transactions.update_one(
        {"session_id": session_id},
        {"$set": {"payment_status": status.payment_status, "status": status.status, "updatedAt": now_iso()}},
    )
    if status.payment_status == "paid" and not already_paid:
        booking = await _apply_payment_to_booking(txn)
        if booking:
            background_tasks.add_task(send_payment_confirmation, clean(booking))
            background_tasks.add_task(send_admin_notification, clean(booking), "payment_success")
    elif status.status == "expired" and not already_paid:
        booking = await db.bookings.find_one({"id": txn["bookingId"]})
        if booking and not txn.get("failure_notified"):
            await db.payment_transactions.update_one(
                {"session_id": session_id}, {"$set": {"failure_notified": True}},
            )
            background_tasks.add_task(send_admin_notification, clean(booking), "payment_failed")

    return {"status": status.status, "payment_status": status.payment_status,
            "amount_total": status.amount_total, "currency": status.currency}


async def _apply_payment_to_booking(txn: dict) -> Optional[dict]:
    """Mark a booking paid (or deposit-paid) based on the txn amount; return the booking."""
    booking = await db.bookings.find_one({"id": txn["bookingId"]})
    if not booking:
        return None
    total = round(float(booking.get("total") or 0), 2)
    paid = round(float(txn.get("amount") or total), 2)
    is_deposit = paid + 0.01 < total
    update = {
        "amountPaid": paid,
        "balanceDue": round(max(total - paid, 0), 2),
        "paymentStatus": "deposit_paid" if is_deposit else "paid",
        "paymentType": txn.get("paymentType", "full"),
        "status": "Confirmed",
    }
    await db.bookings.update_one({"id": txn["bookingId"]}, {"$set": update})
    booking.update(update)
    return clean(booking)


async def _finalize_paid_booking(txn: dict) -> None:
    """Mark a booking paid/confirmed and send customer + admin emails (webhook path)."""
    booking = await _apply_payment_to_booking(txn)
    if not booking:
        return
    try:
        send_payment_confirmation(clean(booking))
        send_admin_notification(clean(booking), "payment_success")
    except Exception as e:  # noqa: BLE001
        logger.error(f"Payment email failed: {e}")


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    sig = request.headers.get("Stripe-Signature")
    stripe_checkout = get_stripe(request)
    try:
        event = await stripe_checkout.handle_webhook(body, sig)
    except Exception as e:
        logger.error(f"Webhook error: {e}")
        raise HTTPException(status_code=400, detail="Invalid webhook")

    if not event.session_id:
        return {"received": True}
    txn = await db.payment_transactions.find_one({"session_id": event.session_id})
    if not txn or txn.get("payment_status") == "paid":
        return {"received": True}

    await db.payment_transactions.update_one(
        {"session_id": event.session_id},
        {"$set": {"payment_status": event.payment_status, "updatedAt": now_iso()}},
    )
    if event.payment_status == "paid":
        await _finalize_paid_booking(txn)
    return {"received": True}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
