"""Shared backbone for the StreamVans API: env/config, Mongo client, pydantic models, auth
dependencies (staff / driver / customer), demo-data scoping, calendar + payment + payout helpers.

Route modules live in routes/*.py and import everything from here via `from core import *`;
server.py builds the FastAPI app and mounts the routers. Nothing in this module registers a route."""
from fastapi import APIRouter, HTTPException, Depends, Request, BackgroundTasks, UploadFile, File, Form, Header, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from pathlib import Path
import os

# Load environment variables BEFORE importing local modules that read env at
# import time (e.g. emailer.py reads SENDGRID_API_KEY at module load).
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from motor.motor_asyncio import AsyncIOMotorClient
import logging
from pydantic import BaseModel, Field, EmailStr, field_validator
from typing import List, Optional, Dict, Any
import re
import uuid
from datetime import datetime, timezone, timedelta
import jwt

from pricing import (
    TIME_SLOTS, RESOURCES,
    find_package, compute_quote, slots_conflict, resource_capacity, current_config,
)
import website_sync
import services
import verification
from emailer import (
    send_booking_confirmation, send_payment_confirmation, send_quote_request, send_admin_notification,
    send_job_posted, send_new_bid, send_job_confirmed_customer, send_bid_won_driver,
    send_job_status_update, send_payout_due_admin, send_job_cancelled_driver,
    send_customer_access_link, send_dispute_admin,
    send_booking_reminder, send_job_reminder, _send as send_plain_email,
)
from fastapi.responses import Response, RedirectResponse

import asyncio
import calendar
import gcal
from auth import hash_password, verify_password, create_driver_token, decode_driver_token
from push import push_router, send_push
import messaging
import courier
import depot_staff
from connect import (
    create_express_account, create_account_link, create_login_link, get_account_status,
    create_transfer, get_session_payment_intent, refund_payment_intent,
    create_checkout_session, get_checkout_status,
)
from storage import put_object, get_object, init_storage, content_type_for, ALLOWED_EXT, MAX_FILE_BYTES, APP_NAME

logger = logging.getLogger(__name__)

# Required environment configuration — fail fast if missing so a deployed
# instance can never silently boot against the wrong database or with
# insecure default secrets.
mongo_url = os.environ["MONGO_URL"]
db_name = os.environ["DB_NAME"]

client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
db = client[db_name]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = "HS256"
STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD", "")
# Dedicated Apple App Review login — one credential pair valid in all 3 portals
# (Customer, Driver and Staff/Admin). Seeded on startup, see seed_review_account().
REVIEW_EMAIL = "review@streamvans.com"
REVIEW_PASSWORD = "Review123!"
STRIPE_API_KEY = os.environ.get("STRIPE_SECRET_KEY") or os.environ.get("STRIPE_API_KEY", "sk_test_emergent")
DEPOSIT_RATE = 0.30  # minimum online deposit = 30% of the booking total
COMMISSION_RATE = 0.05  # StreamVans marketplace commission (5%) retained from escrow
PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "https://www.streamvans.com")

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


_UK_PHONE_RE = re.compile(r"^0\d{9,10}$")
_UK_POSTCODE_RE = re.compile(r"^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$")


def _validate_uk_phone(v: str) -> str:
    d = re.sub(r"[\s()\-.]", "", v or "")
    if d.startswith("+44"):
        d = "0" + d[3:]
    elif d.startswith("0044"):
        d = "0" + d[4:]
    if not _UK_PHONE_RE.match(d):
        raise ValueError("Invalid UK phone number")
    return v


def _validate_uk_postcode_optional(v: str) -> str:
    if v and not _UK_POSTCODE_RE.match((v or "").strip().upper()):
        raise ValueError("Invalid UK postcode")
    return v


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
    stops: List[str] = Field(default_factory=list)
    notes: str = ""
    details: Dict[str, Any] = Field(default_factory=dict)  # items, loadSize, access/stairs/parking, etc.
    photoFileIds: List[str] = Field(default_factory=list)
    idempotencyKey: str = ""
    paymentChoice: str = "Pay online"
    termsAccepted: bool = False
    privacyAccepted: bool = False
    insuranceAccepted: bool = False
    accuracyAccepted: bool = False

    _v_phone = field_validator("phone")(_validate_uk_phone)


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

    _v_phone = field_validator("phone")(_validate_uk_phone)
    _v_pickup = field_validator("pickupPostcode")(_validate_uk_postcode_optional)
    _v_delivery = field_validator("deliveryPostcode")(_validate_uk_postcode_optional)


# ---------------- Marketplace models ----------------
class DriverRegisterInput(BaseModel):
    name: str
    email: EmailStr
    phone: str
    password: str
    vehicleType: str = ""
    vehicleReg: str = ""
    vehicleMakeModel: str = ""
    businessName: str = ""
    businessNumber: str = ""
    rightToWork: str = ""
    coverageArea: str = ""
    yearsExperience: str = ""
    servicesOffered: str = ""
    about: str = ""

    _v_phone = field_validator("phone")(_validate_uk_phone)


class DriverLoginInput(BaseModel):
    email: EmailStr
    password: str


class JobPostInput(BaseModel):
    jobType: str
    pickupArea: str = ""
    pickupFull: str = ""
    deliveryArea: str = ""
    deliveryFull: str = ""
    date: str = ""
    timePreference: str = ""
    itemDescription: str = ""
    accessNotes: str = ""
    budget: str = ""
    customerName: str
    customerEmail: EmailStr
    customerPhone: str
    photoFileIds: List[str] = []
    originUrl: str = ""

    _v_phone = field_validator("customerPhone")(_validate_uk_phone)


class DriverStatusInput(BaseModel):
    status: str
    note: str = ""
    override: bool = False  # authorised manual exception when verifying without all documents approved


class DocReviewInput(BaseModel):
    status: str            # under_review | approved | rejected
    reason: str = ""       # required when rejecting
    expiresAt: str = ""    # YYYY-MM-DD for licence / insurance / MOT


class BidInput(BaseModel):
    amount: float
    message: str = ""
    etaText: str = ""


class AcceptBidInput(BaseModel):
    token: str
    bidId: str
    origin_url: str


class JobPodInput(BaseModel):
    photos: List[str] = Field(default_factory=list)       # data URLs (jpg/png) — stored in object storage
    signaturePaths: List[Any] = Field(default_factory=list)
    recipientName: str = ""
    note: str = ""
    lat: Optional[float] = None
    lng: Optional[float] = None


class JobStatusInput(BaseModel):
    status: str
    pod: Optional[JobPodInput] = None  # required when status == "delivered"
    clientRef: str = ""                # idempotency: same ref replayed → same result, no duplicate POD


class ReviewInput(BaseModel):
    token: str
    rating: int
    review: str = ""


class LocationInput(BaseModel):
    lat: float
    lng: float


class DisputeInput(BaseModel):
    token: str = ""
    reason: str


class DriverDisputeInput(BaseModel):
    reason: str


class DisputeResolveInput(BaseModel):
    resolution: str


class FeaturedInput(BaseModel):
    featured: bool


class CustomerAccessInput(BaseModel):
    email: EmailStr
    origin_url: str = ""


# ---------------- Customer app accounts (mobile) ----------------
class CustomerRegisterInput(BaseModel):
    name: str
    email: EmailStr
    phone: str
    password: str = Field(min_length=6)
    address: str = ""

    _v_phone = field_validator("phone")(_validate_uk_phone)


class CustomerLoginInput(BaseModel):
    email: EmailStr
    password: str


# ---------------- Auth helpers ----------------
def create_token(email: str) -> str:
    payload = {"sub": email, "role": "staff", "exp": datetime.now(timezone.utc) + timedelta(hours=12)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def create_customer_token(email: str) -> str:
    payload = {"sub": email, "role": "customer", "exp": datetime.now(timezone.utc) + timedelta(days=30)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_customer_email(token: str) -> str:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Your access link is invalid or has expired.")
    if payload.get("role") != "customer":
        raise HTTPException(status_code=403, detail="Invalid access token.")
    return payload["sub"]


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


# ---------------- Sample / demo data scoping ----------------
# Seeded demo + Apple-review rows are tagged demo=True. Real users never see
# them (they don't exist on the website); demo/review logins see everything.
DEMO_EMAILS = {"customer@streamvans.com", REVIEW_EMAIL}
DEMO_ID_RE = re.compile(r"^(CUS|DRV|JOB|BID)-(DEMO|REVIEW)|^SV-REVIEW")
NOT_DEMO = {"demo": {"$ne": True}}


def staff_scope(staff: dict) -> dict:
    """Mongo filter hiding demo rows unless the staff login is the review account."""
    return {} if staff.get("sub") == REVIEW_EMAIL else dict(NOT_DEMO)


def driver_scope(driver: dict) -> dict:
    return {} if (driver.get("demo") or driver.get("email") in DEMO_EMAILS) else dict(NOT_DEMO)


def is_demo_email(email: Optional[str]) -> bool:
    return (email or "").lower() in DEMO_EMAILS


def _conflict_count(slots, target: str) -> int:
    return sum(1 for s in slots if slots_conflict(s, target))


async def _taken_units(resource_id: str, date: str, slot: str) -> int:
    """Internal count of units occupying a resource/slot (bookings + admin blocks). Admin-only."""
    bookings = await db.bookings.find(
        {"resource": resource_id, "date": date, "status": {"$ne": "Cancelled"}},
        {"slot": 1, "_id": 0},
    ).to_list(1000)
    blocks = await db.blocks.find(
        {"resource": resource_id, "date": date},
        {"slot": 1, "_id": 0},
    ).to_list(1000)
    occupied = [b["slot"] for b in [*bookings, *blocks]]
    return _conflict_count(occupied, slot)


async def availability_for_resource(resource_id: str, date: str, slot: str) -> bool:
    return await _taken_units(resource_id, date, slot) < resource_capacity(resource_id)


async def get_current_driver(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_driver_token(creds.credentials)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    driver = await db.drivers.find_one({"id": payload["sub"]})
    if not driver:
        raise HTTPException(status_code=401, detail="Driver not found")
    return clean(driver)


async def get_current_customer(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    if payload.get("role") != "customer":
        raise HTTPException(status_code=403, detail="Not a customer token")
    customer = await db.customers.find_one({"email": payload.get("sub")})
    if not customer:
        raise HTTPException(status_code=401, detail="Customer not found")
    return clean(customer)


def customer_public(c: dict) -> dict:
    c = clean(c)
    c.pop("password_hash", None)
    return c


def driver_badge(completed: int) -> str:
    """Tier badge based on completed marketplace jobs."""
    if completed >= 50:
        return "Platinum"
    if completed >= 20:
        return "Gold"
    if completed >= 5:
        return "Silver"
    return "Bronze"


def driver_public(d: dict) -> dict:
    d = clean(d)
    d.pop("password_hash", None)
    d["completedJobs"] = int(d.get("completedJobs", 0))
    d["badge"] = driver_badge(d["completedJobs"])
    d["rating"] = round(float(d.get("rating", 0) or 0), 1)
    d["reviewCount"] = int(d.get("reviewCount", 0))
    d["totalEarnings"] = round(float(d.get("totalEarnings", 0) or 0), 2)
    d["featured"] = bool(d.get("featured", False))
    d["stripeConnected"] = bool(d.get("stripeAccountId"))
    d["payoutsEnabled"] = bool(d.get("payoutsEnabled", False))
    d["detailsSubmitted"] = bool(d.get("detailsSubmitted", False))
    d["checklist"] = verification.checklist(d)
    d["verification"] = verification.summary(d)
    return d


def driver_card(d: dict) -> dict:
    """Minimal public driver profile shown to a customer alongside a bid."""
    completed = int(d.get("completedJobs", 0))
    return {
        "id": d.get("id"), "name": d.get("name"), "vehicleType": d.get("vehicleType"),
        "vehicleMakeModel": d.get("vehicleMakeModel"), "businessName": d.get("businessName"),
        "rating": round(float(d.get("rating", 0) or 0), 1), "reviewCount": int(d.get("reviewCount", 0)),
        "completedJobs": completed, "badge": driver_badge(completed),
        "featured": bool(d.get("featured", False)),
    }


async def _resolve_viewer(token: Optional[str]):
    """Map a bearer token to ('staff', payload) / ('driver', driver_doc) / (None, None)."""
    if not token:
        return None, None
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        return None, None
    role = payload.get("role")
    if role == "staff":
        return "staff", payload
    if role == "driver":
        driver = await db.drivers.find_one({"id": payload.get("sub")})
        if driver:
            return "driver", driver
    if role == "customer":
        return "customer", {"email": payload.get("sub")}
    return None, None


# ---------------- Google Calendar integration ----------------

def _gcal_category(cat: str) -> str:
    return "Rental" if cat == "Vehicle Rental" else cat


def _gcal_payment_tag(booking: dict) -> str:
    ps = (booking.get("paymentStatus") or "").lower()
    if ps == "paid":
        return "Paid"
    if ps in ("deposit_paid", "deposit"):
        return "Deposit Paid"
    return "Deposit Unpaid"


def _gcal_payment_line(booking: dict) -> str:
    choice = booking.get("paymentChoice") or "Pay on site"
    ps = (booking.get("paymentStatus") or "unpaid").lower()
    if ps == "paid":
        return f"{choice} — paid"
    if ps in ("deposit_paid", "deposit"):
        return f"{choice} — deposit paid"
    return f"{choice} — unpaid"


def _gcal_slot_times(date: str, slot: str):
    """Map 'YYYY-MM-DD' + slot label to RFC3339 start/end datetimes (no tz offset; tz set separately)."""
    prefix = next((p for p in gcal.SLOT_TIMES if (slot or "").startswith(p)), "Morning")
    sh, sm, eh, em = gcal.SLOT_TIMES[prefix]
    start = f"{date}T{sh:02d}:{sm:02d}:00"
    end = f"{date}T{eh:02d}:{em:02d}:00"
    return start, end


def _build_calendar_event(booking: dict) -> dict:
    first_name = (booking.get("customerName") or "").split(" ")[0] or "Customer"
    cat = _gcal_category(booking.get("category", ""))
    pkg = booking.get("package", "")
    ref = booking.get("id", "")
    pickup = booking.get("pickup") or "—"
    dropoff = booking.get("dropoff") or "—"
    items = booking.get("notes") or "—"
    start, end = _gcal_slot_times(booking.get("date", ""), booking.get("slot", ""))

    title = f"{ref} | {cat} | {pkg} | {first_name} | {_gcal_payment_tag(booking)}"
    description = (
        f"Booking Ref: {ref}\n"
        f"Customer: {booking.get('customerName', '')}\n"
        f"Phone: {booking.get('phone', '')}\n"
        f"Email: {booking.get('email', '')}\n\n"
        f"Service: {cat} — {pkg}\n"
        f"Payment: {_gcal_payment_line(booking)}\n"
        f"Deposit: 30% required\n"
        f"Status: {booking.get('status', '')}\n\n"
        f"Pickup:\n{pickup}\n\n"
        f"Drop-off:\n{dropoff}\n\n"
        f"Items:\n{items}\n\n"
        f"Notes:\nCustomer must pay deposit to secure vehicle and staff."
    )
    return {
        "summary": title,
        "location": f"Pickup: {pickup} — Drop-off: {dropoff}",
        "description": description,
        "start": {"dateTime": start, "timeZone": gcal.TZ},
        "end": {"dateTime": end, "timeZone": gcal.TZ},
    }


def _job_event_times(job: dict):
    """Return (start, end) Google event time objects for a job (timed if slot known, else all-day)."""
    date = (job.get("date") or "").strip()
    tp = job.get("timePreference") or ""

    def all_day(d: str):
        try:
            nxt = (datetime.strptime(d, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        except Exception:
            d = now_iso()[:10]
            nxt = (datetime.strptime(d, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        return {"date": d}, {"date": nxt}

    if len(date) == 10 and date[4] == "-":
        prefix = next((p for p in gcal.SLOT_TIMES if tp.startswith(p)), None)
        if prefix:
            sh, sm, eh, em = gcal.SLOT_TIMES[prefix]
            return ({"dateTime": f"{date}T{sh:02d}:{sm:02d}:00", "timeZone": gcal.TZ},
                    {"dateTime": f"{date}T{eh:02d}:{em:02d}:00", "timeZone": gcal.TZ})
        return all_day(date)
    return all_day((job.get("createdAt") or now_iso())[:10])


def _build_job_calendar_event(job: dict) -> dict:
    first_name = (job.get("customerName") or "").split(" ")[0] or "Customer"
    jt = job.get("jobType", "Job")
    ref = job.get("id", "")
    route = f"{job.get('pickupArea') or '—'} → {job.get('deliveryArea') or '—'}"
    pickup = job.get("pickupFull") or job.get("pickupArea") or "—"
    dropoff = job.get("deliveryFull") or job.get("deliveryArea") or "—"
    items = job.get("itemDescription") or "—"
    paid = (job.get("paymentStatus") or "").lower() == "paid"
    pay_tag = "Paid (escrow held)" if paid else "Unpaid"
    status = (job.get("status") or "open").title()
    start, end = _job_event_times(job)
    title = f"{ref} | {jt} | {route} | {first_name} | {pay_tag}"
    description = (
        f"Job Ref: {ref}\n"
        f"Customer: {job.get('customerName', '')}\n"
        f"Phone: {job.get('customerPhone', '')}\n"
        f"Email: {job.get('customerEmail', '')}\n\n"
        f"Job Type: {jt}\n"
        f"Route: {route}\n"
        f"Budget: {job.get('budget') or '—'}\n"
        f"Payment: {pay_tag}\n"
        f"Status: {status}\n\n"
        f"Pickup:\n{pickup}\n\n"
        f"Drop-off:\n{dropoff}\n\n"
        f"Items:\n{items}\n\n"
        f"Access notes:\n{job.get('accessNotes') or '—'}"
    )
    return {
        "summary": title,
        "location": f"Pickup: {pickup} — Drop-off: {dropoff}",
        "description": description,
        "start": start,
        "end": end,
    }


async def _sync_calendar(collection: str, doc: dict, body: dict):
    """Create or update (if calendarEventId exists) a Google Calendar event. Best-effort."""
    try:
        if not gcal.configured():
            return
        s = await db.settings.find_one({"key": gcal.SETTINGS_KEY})
        if not s or not s.get("refresh_token"):
            return
        rt, cal = s["refresh_token"], s.get("calendarId", "primary")
        eid = doc.get("calendarEventId")
        if eid:
            ev = await asyncio.to_thread(gcal.update_event, rt, cal, eid, body)
        else:
            ev = await asyncio.to_thread(gcal.create_event, rt, cal, body)
        await db[collection].update_one(
            {"id": doc["id"]},
            {"$set": {"calendarEventId": ev.get("id"), "calendarLink": ev.get("htmlLink")}},
        )
    except Exception as e:
        logger.warning("Calendar sync failed for %s: %s", doc.get("id"), e)


async def _remove_calendar(collection: str, doc: dict):
    try:
        eid = doc.get("calendarEventId")
        if not eid or not gcal.configured():
            return
        s = await db.settings.find_one({"key": gcal.SETTINGS_KEY})
        if not s or not s.get("refresh_token"):
            return
        await asyncio.to_thread(gcal.delete_event, s["refresh_token"], s.get("calendarId", "primary"), eid)
        await db[collection].update_one({"id": doc["id"]}, {"$unset": {"calendarEventId": "", "calendarLink": ""}})
    except Exception as e:
        logger.warning("Calendar delete failed for %s: %s", doc.get("id"), e)


async def sync_booking_calendar(booking_id: str):
    b = await db.bookings.find_one({"id": booking_id})
    if b:
        await _sync_calendar("bookings", b, _build_calendar_event(b))


async def delete_booking_calendar(booking_id: str):
    b = await db.bookings.find_one({"id": booking_id})
    if b:
        await _remove_calendar("bookings", b)


async def sync_job_calendar(job_id: str):
    j = await db.jobs.find_one({"id": job_id})
    if j:
        await _sync_calendar("jobs", j, _build_job_calendar_event(j))


async def delete_job_calendar(job_id: str):
    j = await db.jobs.find_one({"id": job_id})
    if j:
        await _remove_calendar("jobs", j)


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
        "paymentIntentId": txn.get("paymentIntentId"), "chargeId": txn.get("chargeId"),
    }
    await db.bookings.update_one({"id": txn["bookingId"]}, {"$set": update})
    booking.update(update)
    asyncio.create_task(sync_booking_calendar(txn["bookingId"]))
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
    await messaging.send_message(booking.get("phone"), messaging.t_booking("paid", booking), "booking_paid", "auto", {"id": booking["id"], "type": "booking"})


# ================= UPLOADS =================
async def _store_upload(file: UploadFile, owner_type: str, owner_id: str, doc_type: str) -> dict:
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else ""
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=400, detail="Unsupported file type. Use JPG, PNG, WEBP, HEIC or PDF.")
    data = await file.read()
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 15 MB).")
    file_id = uuid.uuid4().hex
    path = f"{APP_NAME}/{owner_type}/{owner_id}/{file_id}.{ext}"
    ctype = file.content_type or content_type_for(file.filename)
    result = put_object(path, data, ctype)
    rec = {
        "id": file_id, "storage_path": result["path"], "original_filename": file.filename,
        "content_type": ctype, "size": result.get("size", len(data)),
        "ownerType": owner_type, "ownerId": owner_id, "docType": doc_type,
        "is_deleted": False, "created_at": now_iso(),
    }
    await db.files.insert_one(rec)
    return rec


def _doc_entry(doc_type: str, rec: dict, expires_at: str = "") -> dict:
    return {"type": verification.normalise_doc_type(doc_type), "fileId": rec["id"], "originalFilename": rec["original_filename"],
            "uploadedAt": rec["created_at"], "status": "submitted", "expiresAt": (expires_at or "")[:10] or None}


async def _record_driver_doc(driver: dict, entry: dict) -> None:
    """Append the upload; a resubmission puts a rejected/pending driver back under review."""
    update: Dict[str, Any] = {"$push": {"documents": entry}, "$set": {"documentsUpdatedAt": now_iso()}}
    if driver.get("status") == "rejected":
        update["$set"]["status"] = "pending"
        update["$push"]["statusHistory"] = {"status": "pending", "by": "driver", "at": now_iso(), "reason": "Documents resubmitted"}
    await db.drivers.update_one({"id": driver["id"]}, update)


# ---- base64 uploads (mobile app sends data URIs) ----
class DocBase64Input(BaseModel):
    docType: str
    filename: str = "document.jpg"
    dataUrl: str
    expiresAt: str = ""


class PhotoBase64Input(BaseModel):
    filename: str = "photo.jpg"
    dataUrl: str


def _decode_data_url(data_url: str) -> bytes:
    import base64 as _b64
    if "," in data_url:
        data_url = data_url.split(",", 1)[1]
    return _b64.b64decode(data_url)


async def _store_bytes(data: bytes, filename: str, owner_type: str, owner_id: str, doc_type: str) -> dict:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else "jpg"
    if ext not in ALLOWED_EXT:
        ext = "jpg"
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(status_code=400, detail="File too large (max 15 MB).")
    file_id = uuid.uuid4().hex
    path = f"{APP_NAME}/{owner_type}/{owner_id}/{file_id}.{ext}"
    ctype = content_type_for(f"x.{ext}")
    result = put_object(path, data, ctype)
    rec = {
        "id": file_id, "storage_path": result["path"], "original_filename": filename,
        "content_type": ctype, "size": result.get("size", len(data)),
        "ownerType": owner_type, "ownerId": owner_id, "docType": doc_type,
        "is_deleted": False, "created_at": now_iso(),
    }
    await db.files.insert_one(rec)
    return rec


# ================= JOBS =================
# UK postcode outward code (e.g. "DD1", "EH3", "SW1A"). Matched at the start of a postcode.
_UK_POSTCODE_RE = re.compile(r"\b([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}\b", re.IGNORECASE)


def _extract_area(full_address: str) -> str:
    """Privacy-safe 'general area' derived server-side from a full address.

    Priority: UK postcode outward code -> city (last comma segment) -> "" (no leak).
    NEVER returns the full street address, even when the input has no commas.
    """
    if not full_address:
        return ""
    text = full_address.strip()
    m = _UK_POSTCODE_RE.search(text)
    if m:
        return m.group(1).upper()
    parts = [p.strip() for p in text.split(",") if p.strip()]
    if len(parts) >= 2:
        # Last segment is typically the city/town. Strip any trailing postcode fragment.
        city = parts[-1]
        city = re.sub(r"\b[A-Z]{1,2}\d[A-Z\d]?\b", "", city, flags=re.IGNORECASE).strip()
        return city or parts[-1]
    # Single segment, no comma, no postcode: cannot safely identify an area -> hide it.
    return ""


def _job_public(j: dict) -> dict:
    """Privacy-safe job for drivers: general areas only, NO contact / full address."""
    return {
        "id": j["id"], "jobType": j.get("jobType"), "pickupArea": j.get("pickupArea"),
        "deliveryArea": j.get("deliveryArea"), "date": j.get("date"), "timePreference": j.get("timePreference"),
        "itemDescription": j.get("itemDescription"), "accessNotes": j.get("accessNotes"),
        "budget": j.get("budget"), "photos": j.get("photos", []), "status": j.get("status"),
        "createdAt": j.get("createdAt"), "reactivated": bool(j.get("reactivated")), "reactivatedAt": j.get("reactivatedAt"),
    }


def _manage_url(job: dict) -> str:
    origin = (job.get("siteOrigin") or PUBLIC_BASE_URL).rstrip("/")
    return f"{origin}/job/{job['id']}?token={job.get('customerToken', '')}"


def _bid_public(bid: dict, driver: Optional[dict]) -> dict:
    return {
        "id": bid["id"], "amount": round(float(bid.get("amount", 0)), 2),
        "message": bid.get("message", ""), "etaText": bid.get("etaText", ""),
        "status": bid.get("status", "submitted"), "createdAt": bid.get("createdAt"),
        "driver": driver_card(driver) if driver else {"name": "StreamVans partner"},
    }


async def _bids_for_job(job_id: str) -> List[dict]:
    bids = await db.bids.find({"jobId": job_id}, {"_id": 0}).sort("amount", 1).to_list(500)
    out = []
    for b in bids:
        d = await db.drivers.find_one({"id": b.get("driverId")})
        out.append(_bid_public(b, d))
    # Featured (premium) drivers surface first, then by lowest price.
    out.sort(key=lambda x: (not x["driver"].get("featured", False), x["amount"]))
    return out


def _is_expired(job: dict) -> bool:
    """An open job whose scheduled date has passed is treated as expired."""
    if job.get("status") != "open":
        return False
    d = job.get("date")
    return bool(d) and d < datetime.now(timezone.utc).date().isoformat()


def _job_customer_view(job: dict, bids: List[dict], assigned: Optional[dict]) -> dict:
    paid = job.get("paymentStatus") == "paid"
    view = {
        "id": job["id"], "jobType": job.get("jobType"), "status": job.get("status"),
        "paymentStatus": job.get("paymentStatus", "unpaid"),
        "pickupFull": job.get("pickupFull"), "deliveryFull": job.get("deliveryFull"),
        "date": job.get("date"), "timePreference": job.get("timePreference"),
        "itemDescription": job.get("itemDescription"), "accessNotes": job.get("accessNotes"),
        "budget": job.get("budget"), "photos": job.get("photos", []),
        "customerName": job.get("customerName"), "createdAt": job.get("createdAt"),
        "bids": bids, "acceptedBidId": job.get("acceptedBidId"),
        "acceptedAmount": job.get("acceptedAmount"), "reviewed": bool(job.get("reviewed")),
        "rating": job.get("rating"), "expired": _is_expired(job),
        "refundStatus": job.get("refundStatus"),
        "payoutStatus": job.get("payoutStatus"),
        "dispute": job.get("dispute"),
        "pod": job.get("pod"), "completedAt": job.get("completedAt"), "statusUpdatedAt": job.get("statusUpdatedAt"),
        "cancelledAt": job.get("cancelledAt"), "cancelReason": job.get("cancelReason"),
        "reactivated": bool(job.get("reactivated")), "reactivations": job.get("reactivations", []),
    }
    # Driver contact is unlocked for the customer only after the escrow deposit is paid.
    if paid and assigned:
        view["driver"] = {**driver_card(assigned), "phone": assigned.get("phone"), "email": assigned.get("email")}
        if job.get("status") in ("en_route", "loading", "delivered") and job.get("driverLocation"):
            view["driverLocation"] = job["driverLocation"]
    return view


ACTIVE_FLOW = ["accepted", "en_route", "loading", "delivered"]


async def _apply_payment_to_job(txn: dict) -> Optional[dict]:
    """On paid escrow: assign the driver, hold funds, compute commission, decline other bids.
    Atomic on paymentStatus so a duplicate payment event can never re-assign or double count."""
    job = await db.jobs.find_one({"id": txn["jobId"]})
    if not job or job.get("paymentStatus") == "paid":
        return None
    amount = round(float(txn.get("amount") or 0), 2)
    commission = round(amount * COMMISSION_RATE, 2)
    earnings = round(amount - commission, 2)
    update = {
        "status": "accepted", "paymentStatus": "paid", "escrowStatus": "held", "payoutStatus": "held",
        "assignedDriverId": txn["driverId"], "acceptedBidId": txn["bidId"], "acceptedAmount": amount,
        "commission": commission, "driverEarnings": earnings, "paidAt": now_iso(),
        "chargeId": txn.get("chargeId"), "paymentIntentId": txn.get("paymentIntentId"),
    }
    res = await db.jobs.update_one({"id": job["id"], "paymentStatus": {"$ne": "paid"}}, {"$set": update})
    if res.modified_count != 1:
        return None
    await db.bids.update_one({"id": txn["bidId"]}, {"$set": {"status": "accepted"}})
    await db.bids.update_many(
        {"jobId": job["id"], "id": {"$ne": txn["bidId"]}}, {"$set": {"status": "declined"}}
    )
    job.update(update)
    asyncio.create_task(sync_job_calendar(job["id"]))
    await notify(txn["driverId"], "You won the job! 🎉",
                 f"{job.get('jobType', 'Job')} is booked and paid — £{earnings:g} held in escrow for you.",
                 "won", job["id"], url="/(driver)/my-jobs")
    await notify(job.get("customerEmail"), "Driver booked ✓",
                 f"Payment received — your driver is confirmed for {job.get('jobType', 'your job')}.",
                 "payment", job["id"], url=f"/(customer)/job/{job['id']}?token={job.get('customerToken', '')}")
    return job


async def _finalize_job_payment(txn: dict) -> None:
    job = await _apply_payment_to_job(txn)
    if not job:
        return
    driver = await db.drivers.find_one({"id": job["assignedDriverId"]})
    try:
        send_job_confirmed_customer(clean(job), _manage_url(job), driver_card(driver) if driver else {})
        if driver:
            send_bid_won_driver(driver, clean(job))
        send_admin_notification(_job_as_booking(job), "payment_success")
    except Exception as e:  # noqa: BLE001
        logger.warning("job payment emails skipped: %s", e)
    await messaging.send_message(job.get("customerPhone"), messaging.t_job("driver_assigned", job, {"driverName": (driver or {}).get("name")}), "job_driver_assigned", "auto", {"id": job["id"], "type": "job"})
    if driver:
        await messaging.send_message(driver.get("phone"), messaging.t_driver("bid_won", {"jobId": job["id"], "jobType": job.get("jobType"), "date": job.get("date")}), "driver_bid_won", "auto", {"id": job["id"], "type": "job"}, audience="driver")


def _job_as_booking(job: dict) -> dict:
    """Adapt a marketplace job to the admin-notification shape (reuses booking email template)."""
    return {
        "id": job.get("id"), "status": job.get("status"), "paymentChoice": "Escrow (online)",
        "paymentStatus": job.get("paymentStatus"), "customerName": job.get("customerName"),
        "email": job.get("customerEmail"), "phone": job.get("customerPhone"),
        "category": "Marketplace", "package": job.get("jobType"),
        "date": job.get("date"), "slot": job.get("timePreference"),
        "pickup": job.get("pickupFull"), "dropoff": job.get("deliveryFull"),
        "notes": job.get("itemDescription"), "createdBy": "Customer (marketplace)",
        "total": job.get("acceptedAmount"), "subtotal": job.get("acceptedAmount"), "vat": 0,
    }


# ---------------- Completion + payout approval (customer / admin) ----------------
# Payout states: held (escrow, job in progress) → awaiting_approval (completed, POD on file, no dispute)
#              → paid (Stripe transfer) | due (manual payout) → paid.   held + holdReason when blocked.
async def _attempt_auto_payout(job: dict) -> dict:
    """Try to transfer the driver's 95% via Stripe Connect; fall back to 'due' (manual admin payout)."""
    driver = await db.drivers.find_one({"id": job.get("assignedDriverId")})
    earnings = round(float(job.get("driverEarnings") or 0), 2)
    if driver and driver.get("stripeAccountId") and driver.get("payoutsEnabled") and earnings > 0:
        try:
            transfer_id = create_transfer(driver["stripeAccountId"], earnings, job["id"],
                                          source_transaction=job.get("chargeId"))
            logger.info("Payout £%.2f to driver %s for job %s (transfer %s)", earnings, driver["id"], job["id"], transfer_id)
            return {"payoutStatus": "paid", "escrowStatus": "released", "payoutPaidAt": now_iso(),
                    "payoutMethod": "stripe_connect", "transferId": transfer_id}
        except Exception as e:  # noqa: BLE001
            logger.error("Payout transfer failed for job %s: %s", job["id"], e)
    return {"payoutStatus": "due"}


def payout_hold_reason(job: dict) -> Optional[str]:
    """Why a completed job's payout can't go to approval yet (None = clear)."""
    if (job.get("dispute") or {}).get("status") == "open":
        return "dispute_open"
    if not job.get("pod"):
        return "missing_pod"
    return None


HOLD_LABELS = {"dispute_open": "Open dispute — resolve it first", "missing_pod": "No proof of delivery on file — driver must add POD or admin records a manual exception"}


def completion_payout_fields(job: dict) -> dict:
    """Payout fields to set when a paid job is marked completed."""
    if job.get("paymentStatus") != "paid" or not job.get("assignedDriverId"):
        return {}
    reason = payout_hold_reason(job)
    if reason:
        return {"payoutStatus": "held", "holdReason": reason, "holdSince": now_iso()}
    return {"payoutStatus": "awaiting_approval", "holdReason": None, "awaitingApprovalSince": now_iso()}


async def _mark_job_completed(job: dict, by: str, background_tasks: BackgroundTasks) -> dict:
    """Shared completion path (customer confirm / admin). Idempotent per job."""
    payout = completion_payout_fields(job)
    res = await db.jobs.update_one({"id": job["id"], "status": {"$ne": "completed"}},
                                   {"$set": {"status": "completed", "completedAt": now_iso(), "completedBy": by, **payout}})
    if res.modified_count != 1:
        return {"payoutStatus": job.get("payoutStatus")}
    job.update({"status": "completed", **payout})
    background_tasks.add_task(sync_job_calendar, job["id"])
    driver_id = job.get("assignedDriverId")
    if driver_id and job.get("paymentStatus") == "paid":
        await db.drivers.update_one({"id": driver_id}, {"$inc": {"completedJobs": 1, "totalEarnings": round(float(job.get("driverEarnings") or 0), 2)}})
        held = payout.get("payoutStatus") == "held"
        await notify(driver_id, "Job completed ✓",
                     (f"Payout on hold: {HOLD_LABELS.get(payout.get('holdReason'), payout.get('holdReason'))}." if held
                      else "Completion confirmed — your payout is awaiting StreamVans approval."),
                     "payout", job["id"], url="/(driver)/earnings")
    return payout


class PayoutApproveInput(BaseModel):
    note: str = ""
    overrideHold: bool = False  # authorised manual exception (e.g. POD supplied offline)


# ---------------- Disputes ----------------
async def _open_dispute(job: dict, by: str, reason: str) -> None:
    update: Dict[str, Any] = {"dispute": {"by": by, "reason": reason, "status": "open", "createdAt": now_iso()}}
    # Money stays in escrow while a dispute is open — an approved-but-unpaid payout is pulled back on hold.
    if job.get("payoutStatus") in ("awaiting_approval", "due"):
        update.update({"payoutStatus": "held", "holdReason": "dispute_open", "holdSince": now_iso()})
    await db.jobs.update_one({"id": job["id"]}, {"$set": update})
    try:
        send_dispute_admin(clean(job), by, reason)
    except Exception as e:  # noqa: BLE001
        logger.warning("dispute email skipped: %s", e)


# ---------------- Notifications centre + push ----------------
async def notify(audience: str, title: str, body: str, kind: str = "info",
                 job_id: Optional[str] = None, url: Optional[str] = None):
    """Store an in-app notification and best-effort push.
    audience = customer email OR driver id (matches the JWT `sub` claim)."""
    if not audience:
        return
    await db.notifications.insert_one({
        "id": f"NTF-{uuid.uuid4().hex[:10].upper()}", "audience": audience, "title": title,
        "body": body[:300], "kind": kind, "jobId": job_id, "url": url, "read": False, "createdAt": now_iso(),
    })
    try:
        data = {"title": title, "message": body[:180]}
        if url:
            data["action_url"] = url
        await send_push([audience], data)
    except Exception as e:  # noqa: BLE001
        logger.warning("push skipped (%s): %s", audience, e)


def _audience_from_token(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> str:
    """Any authenticated user (customer email / driver id / staff email)."""
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        return payload["sub"]
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ---------------- In-app chat (customer <-> assigned driver) ----------------
class ChatInput(BaseModel):
    text: str
    token: Optional[str] = None


async def _chat_viewer(job_id: str, token: Optional[str],
                       creds: Optional[HTTPAuthorizationCredentials]) -> tuple:
    """Returns (job, viewer) where viewer is 'customer' or 'driver'.
    Chat unlocks once a driver is booked (paid escrow)."""
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if not job.get("assignedDriverId"):
        raise HTTPException(status_code=400, detail="Chat opens once a driver is booked.")
    if token and job.get("customerToken") and token == job.get("customerToken"):
        return job, "customer"
    if creds:
        try:
            payload = decode_driver_token(creds.credentials)
            if payload["sub"] == job["assignedDriverId"]:
                return job, "driver"
        except jwt.PyJWTError:
            pass
    raise HTTPException(status_code=403, detail="You don't have access to this chat.")


# ---------------- Driver availability (online/offline) ----------------
class AvailabilityInput(BaseModel):
    online: bool


# ---------------- Saved addresses (customer) ----------------
class AddressInput(BaseModel):
    label: str
    address: str


# ---------------- Recurring bookings (repeat without re-entering) ----------------
class RepeatInput(BaseModel):
    frequency: str  # weekly | biweekly | monthly
    count: int = 1


def _add_interval(d, frequency: str, steps: int):
    if frequency == "monthly":
        month_index = d.month - 1 + steps
        year, month = d.year + month_index // 12, month_index % 12 + 1
        day = min(d.day, calendar.monthrange(year, month)[1])
        return d.replace(year=year, month=month, day=day)
    return d + timedelta(days={"weekly": 7, "biweekly": 14}[frequency] * steps)


async def _flag_driver_assignments(driver_id: str, reason: str, by: str) -> Dict[str, int]:
    """Suspension: new work is blocked by status; EXISTING assignments are flagged for dispatch review."""
    flag = {"dispatchReview": {"reason": reason, "at": now_iso(), "by": by}}
    j = await db.jobs.update_many({"assignedDriverId": driver_id, "status": {"$in": ["accepted", "en_route", "loading", "delivered"]}}, {"$set": flag})
    r = await db.courier_rounds.update_many({"driverId": driver_id, "dispatchStage": {"$in": ["driver_accepted", "dispatched"]}}, {"$set": flag})
    return {"jobs": j.modified_count, "rounds": r.modified_count}


class AdminAssignInput(BaseModel):
    driverId: str


class AdminReasonInput(BaseModel):
    reason: str


PAYOUT_STATES = ["held", "awaiting_approval", "due", "paid"]


# ---------------- Price-change alert delivery (push to staff devices + SMS/WhatsApp to the admin phone) ----------------
ALERT_PREFS_KEY = "alert_prefs"
STAFF_PUSH_PREFIX = "staff:"  # staff devices register for push as "staff:<email>" (avoids clashing with a customer of the same email)


def _default_alert_prefs() -> Dict[str, Any]:
    return {"phone": (os.environ.get("ADMIN_ALERT_PHONE") or "").strip(), "channel": "auto", "smsEnabled": True, "pushEnabled": True}


async def get_alert_prefs() -> Dict[str, Any]:
    doc = await db.settings.find_one({"key": ALERT_PREFS_KEY}, {"_id": 0, "key": 0}) or {}
    return {**_default_alert_prefs(), **doc}


async def _staff_push_ids() -> List[str]:
    """Every staff email that has signed in to the app (+ the env admin), as push user ids."""
    emails = {e for e in (STAFF_EMAIL, REVIEW_EMAIL) if e}
    emails.update(d["email"] for d in await db.staff_logins.find({}, {"_id": 0, "email": 1}).to_list(50) if d.get("email"))
    return [f"{STAFF_PUSH_PREFIX}{e}" for e in sorted(emails)]


async def price_change_fanout(alert: Dict[str, Any]) -> Dict[str, Any]:
    """Website changed a price/time slot → tell staff NOW: push to their devices + SMS/WhatsApp to the admin phone."""
    prefs = await get_alert_prefs()
    result: Dict[str, Any] = {"push": 0, "pushError": None, "message": None}
    items = alert.get("items") or []
    if prefs.get("pushEnabled", True):
        ids = await _staff_push_ids()
        result["push"] = len(ids)
        try:
            await send_push(ids, {"title": alert["title"], "message": alert.get("body") or "Open Alerts to review", "action_url": "/(admin)/alerts"},
                            idempotency_key=f"price-change-{alert['id']}")
        except Exception as e:  # noqa: BLE001
            result["pushError"] = str(e)[:200]
            logger.warning("price-change push skipped: %s", e)
    if prefs.get("smsEnabled", True) and prefs.get("phone"):
        lines = "\n".join(f"• {i}" for i in items[:5]) + ("\n…" if len(items) > 5 else "")
        body = f"StreamVans: {alert['title']}.\n{lines}\nOpen the app → Alerts to review."
        result["message"] = await messaging.send_message(prefs["phone"], body, "admin_price_change", prefs.get("channel", "auto"),
                                                         {"id": alert["id"], "changes": len(items)}, audience="staff")
    return result


website_sync.on_price_change = price_change_fanout


class AlertPrefsInput(BaseModel):
    phone: str = ""
    channel: str = "auto"
    smsEnabled: bool = True
    pushEnabled: bool = True


class ReactivateInput(BaseModel):
    date: str = ""
    note: str = ""
    customerAuthorised: bool = False


class TestMessageInput(BaseModel):
    to: str
    body: str = "Test message from the StreamVans app."
    channel: str = "auto"


# Everything in this module (including underscore helpers) is shared with the route modules via `from core import *`.
__all__ = [n for n in dir() if not n.startswith("__")]
