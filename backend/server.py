from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, BackgroundTasks, UploadFile, File, Form, Header, Query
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
    # Packages/prices/slots mirror the live website (see website_sync.py), minus discontinued services.
    return {**services.active_config(), "services": services.catalogue(),
            "discontinuedCategories": sorted(services.DISCONTINUED_CATEGORIES),
            "depositRate": DEPOSIT_RATE, "stripeMode": stripe_mode,
            "websiteSyncedAt": website_sync.state.get("lastSyncAt")}


@api_router.get("/content")
async def site_content():
    """Services, areas-covered copy, FAQs and CMS-hidden sections — pulled from the live website."""
    return {"services": website_sync.CONTENT.get("services") or [],
            "areas": website_sync.CONTENT.get("areas") or {},
            "faqs": website_sync.CONTENT.get("faqs") or {"default": [], "byService": {}},
            "hiddenSections": website_sync.CONTENT.get("hiddenSections") or [],
            "syncedAt": website_sync.CONTENT.get("syncedAt")}


@api_router.post("/auth/staff/login")
async def staff_login(data: LoginInput):
    ok = (bool(STAFF_EMAIL) and bool(STAFF_PASSWORD)
          and data.email == STAFF_EMAIL and data.password == STAFF_PASSWORD) or (
        data.email == REVIEW_EMAIL and data.password == REVIEW_PASSWORD)
    if ok:
        await db.staff_logins.update_one({"email": data.email}, {"$set": {"email": data.email, "lastLoginAt": now_iso()}}, upsert=True)
        return {"token": create_token(data.email), "email": data.email}
    raise HTTPException(status_code=401, detail="Invalid credentials")


@api_router.post("/quote")
async def quote(data: QuoteInput):
    pkg = find_package(data.category, data.packageId)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    blocked = services.validate_bookable(data.category, pkg)
    if blocked:
        raise HTTPException(status_code=410, detail=blocked)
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
        if services.is_discontinued_category(r.get("category")):
            continue
        occupied = taken.get(r["id"], [])
        cap = resource_capacity(r["id"])
        free = [slot for slot in TIME_SLOTS
                if _conflict_count(occupied, slot) < cap]
        result.append({**r, "freeSlots": free, "available": len(free) > 0})
    return result


@api_router.get("/availability/check")
async def availability_check(category: str, resource: str, date: str, slot: str):
    """Public, privacy-safe availability check. Returns ONLY whether the selected
    service/vehicle/date/time is bookable — never capacity, slot counts or fleet numbers."""
    valid = next((r for r in RESOURCES if r["id"] == resource and r["category"] == category), None)
    if not valid or services.is_discontinued_category(category):
        raise HTTPException(status_code=400, detail="Invalid service or vehicle selection.")
    if slot not in TIME_SLOTS:
        raise HTTPException(status_code=400, detail="Invalid time selection.")
    return {"available": await availability_for_resource(resource, date, slot)}


@api_router.get("/admin/availability")
async def admin_availability(date: str, _: dict = Depends(require_staff)):
    """Admin-only capacity grid: capacity / booked / remaining per vehicle per slot."""
    bookings = await db.bookings.find(
        {"date": date, "status": {"$ne": "Cancelled"}}, {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)
    blocks = await db.blocks.find({"date": date}, {"resource": 1, "slot": 1, "_id": 0}).to_list(1000)
    taken = {}
    for e in [*bookings, *blocks]:
        taken.setdefault(e["resource"], []).append(e["slot"])
    result = []
    for r in RESOURCES:
        cap = resource_capacity(r["id"])
        occupied = taken.get(r["id"], [])
        slots = []
        for s in TIME_SLOTS:
            booked = min(_conflict_count(occupied, s), cap)
            slots.append({"slot": s, "capacity": cap, "booked": booked, "remaining": cap - booked})
        result.append({**r, "capacity": cap, "slots": slots})
    return result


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


@api_router.get("/calendar/status")
async def calendar_status(_: dict = Depends(require_staff)):
    s = await db.settings.find_one({"key": gcal.SETTINGS_KEY}, {"_id": 0})
    return {
        "configured": gcal.configured(),
        "connected": bool(s and s.get("refresh_token")),
        "email": (s or {}).get("email", ""),
        "connectedAt": (s or {}).get("connectedAt", ""),
    }


@api_router.get("/calendar/login")
async def calendar_login(origin_url: str, _: dict = Depends(require_staff)):
    if not gcal.configured():
        raise HTTPException(status_code=400, detail="Google Calendar is not configured on the server.")
    return {"authorization_url": gcal.auth_url(origin_url)}


@api_router.post("/calendar/disconnect")
async def calendar_disconnect(_: dict = Depends(require_staff)):
    await db.settings.delete_one({"key": gcal.SETTINGS_KEY})
    return {"ok": True}


@api_router.get("/oauth/calendar/callback")
async def calendar_callback(code: str = None, state: str = None, error: str = None):
    origin = gcal.decode_state(state) if state else ""
    if error or not code or not origin:
        return RedirectResponse(f"{origin}/staff?calendar=error")
    try:
        tokens = await asyncio.to_thread(gcal.exchange_code, code, origin)
        access = tokens.get("access_token", "")
        email = await asyncio.to_thread(gcal.get_email, access) if access else ""
        existing = await db.settings.find_one({"key": gcal.SETTINGS_KEY})
        refresh = tokens.get("refresh_token") or (existing or {}).get("refresh_token")
        if not refresh:
            return RedirectResponse(f"{origin}/staff?calendar=error")
        await db.settings.update_one(
            {"key": gcal.SETTINGS_KEY},
            {"$set": {
                "key": gcal.SETTINGS_KEY,
                "refresh_token": refresh,
                "email": email,
                "calendarId": (existing or {}).get("calendarId", "primary"),
                "connectedAt": now_iso(),
            }},
            upsert=True,
        )
        return RedirectResponse(f"{origin}/staff?calendar=connected")
    except Exception as e:
        logger.warning("Calendar OAuth callback failed: %s", e)
        return RedirectResponse(f"{origin}/staff?calendar=error")


@api_router.post("/bookings")
async def create_booking(data: BookingInput, background_tasks: BackgroundTasks):
    pkg = find_package(data.category, data.packageId)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    blocked = services.validate_bookable(data.category, pkg)
    if blocked:
        raise HTTPException(status_code=410, detail=blocked)
    if not (data.termsAccepted and data.privacyAccepted and data.insuranceAccepted and data.accuracyAccepted):
        raise HTTPException(status_code=400, detail="All policies must be accepted")
    if data.idempotencyKey:
        dup = await db.bookings.find_one({"idempotencyKey": data.idempotencyKey}, {"_id": 0})
        if dup:
            return dup  # same submission replayed (double tap / retry) → never a duplicate booking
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
        "service": services.service_for_package(data.category, pkg),
        "packageId": data.packageId,
        "package": pkg["name"],
        "resource": pkg["resource"],
        "date": data.bookingDate,
        "slot": data.timeSlot,
        "pickup": data.pickup,
        "dropoff": data.dropoff,
        "stops": [s for s in (data.stops or []) if s.strip()],
        "notes": data.notes,
        "details": data.details or {},
        "photos": data.photoFileIds or [],
        "breakdown": q["breakdown"],
        "subtotal": q["subtotal"],
        "vat": q["vat"],
        "total": q["total"],
        "paymentChoice": data.paymentChoice,
        "paymentStatus": "unpaid",
        "status": "Awaiting Payment" if data.paymentChoice == "Pay online" else "Confirmed",
    }
    if data.idempotencyKey:
        booking["idempotencyKey"] = data.idempotencyKey
    if is_demo_email(str(data.email)):
        booking["demo"] = True
    await db.bookings.insert_one(booking)
    background_tasks.add_task(send_booking_confirmation, dict(booking))
    background_tasks.add_task(send_admin_notification, clean(dict(booking)), "created")
    background_tasks.add_task(sync_booking_calendar, booking["id"])
    background_tasks.add_task(messaging.send_message, booking.get("phone"), messaging.t_booking("received", booking), "booking_received", "auto", {"id": booking["id"], "type": "booking"})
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
async def list_bookings(staff: dict = Depends(require_staff)):
    projection = {"_id": 0, "id": 1, "date": 1, "slot": 1, "package": 1,
                  "customerName": 1, "email": 1, "phone": 1, "total": 1,
                  "status": 1, "paymentStatus": 1, "category": 1, "createdAt": 1, "service": 1}
    docs = await db.bookings.find(staff_scope(staff), projection).sort("createdAt", -1).to_list(1000)
    today = datetime.now(timezone.utc).date().isoformat()
    out = []
    for d in docs:
        d = clean(d)
        if services.is_discontinued_category(d.get("category")):
            d["discontinued"] = True
            d["needsReview"] = d.get("status") not in ("Cancelled", "Completed") and (d.get("date") or "") >= today
        out.append(d)
    return out


def _booking_redacted(doc: dict) -> dict:
    """Anonymous lookup (website confirmation page) — reference, service, date, status only."""
    keep = ("id", "createdAt", "category", "service", "package", "date", "slot", "status", "paymentStatus",
            "total", "subtotal", "vat", "breakdown", "amountPaid", "balanceDue", "paymentChoice")
    out = {k: doc.get(k) for k in keep if k in doc}
    email = str(doc.get("email") or "")
    if "@" in email:
        local, _, domain = email.partition("@")
        out["email"] = f"{local[:1]}***@{domain}"
    return out


@api_router.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    doc = await db.bookings.find_one({"id": booking_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Booking not found")
    role, viewer = await _resolve_viewer(creds.credentials if creds else None)
    owner = role == "customer" and viewer and str(viewer.get("email", "")).lower() == str(doc.get("email", "")).lower()
    if role == "staff" or owner:
        return clean(doc)
    return _booking_redacted(clean(doc))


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
            background_tasks.add_task(delete_booking_calendar, booking_id)
            background_tasks.add_task(messaging.send_message, booking.get("phone"), messaging.t_booking("cancelled", booking), "booking_cancelled", "auto", {"id": booking_id, "type": "booking"})
        else:
            if data.status == "Confirmed":
                background_tasks.add_task(send_admin_notification, clean(booking), "confirmed")
                background_tasks.add_task(messaging.send_message, booking.get("phone"), messaging.t_booking("confirmed", booking), "booking_confirmed", "auto", {"id": booking_id, "type": "booking"})
            background_tasks.add_task(sync_booking_calendar, booking_id)
    return {"ok": True}


@api_router.post("/blocks")
async def create_block(data: BlockInput, _: dict = Depends(require_staff)):
    block = {"id": f"BLK-{uuid.uuid4().hex[:8]}", "createdAt": now_iso(),
             "resource": data.resource, "date": data.date, "slot": data.slot,
             "note": data.note or "Blocked by staff", "status": "Blocked"}
    await db.blocks.insert_one(block)
    return clean(block)


@api_router.get("/blocks")
async def list_blocks(_: dict = Depends(require_staff)):
    projection = {"_id": 0, "id": 1, "resource": 1, "date": 1, "slot": 1, "note": 1, "createdAt": 1}
    docs = await db.blocks.find({}, projection).sort("createdAt", -1).to_list(1000)
    return [clean(d) for d in docs]


@api_router.delete("/blocks/{block_id}")
async def delete_block(block_id: str, _: dict = Depends(require_staff)):
    res = await db.blocks.delete_one({"id": block_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Block not found")
    return {"ok": True}


# ---------------- Payments (real Stripe — Checkout + Connect on merchant account) ----------------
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

    desc = f"StreamVans booking {booking['id']} ({'deposit' if is_deposit else 'full'})"
    session = create_checkout_session(pay_now, desc, success_url, cancel_url, metadata)

    txn = {"id": str(uuid.uuid4()), "createdAt": now_iso(), "session_id": session["id"],
           "bookingId": booking["id"], "email": booking["email"], "amount": pay_now,
           "bookingTotal": booking_total, "paymentType": payment_type, "isDeposit": is_deposit,
           "currency": "gbp", "metadata": metadata, "payment_status": "initiated", "status": "open"}
    await db.payment_transactions.insert_one(txn)
    return {"url": session["url"], "session_id": session["id"]}


@api_router.get("/payments/checkout/status/{session_id}")
async def checkout_status(session_id: str, request: Request, background_tasks: BackgroundTasks):
    txn = await db.payment_transactions.find_one({"session_id": session_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")

    try:
        status = get_checkout_status(session_id)
    except Exception as e:  # noqa: BLE001
        # A failed lookup (expired/unknown session or transient Stripe error) must never 500
        # the return-from-payment poll. Fall back to the last known local status.
        logger.warning("Stripe status lookup failed for %s: %s", session_id, e)
        return {"status": txn.get("status", "open"),
                "payment_status": txn.get("payment_status", "initiated"),
                "amount_total": None, "currency": txn.get("currency", "gbp")}

    txn_update = {"payment_status": status["payment_status"], "status": status["status"], "updatedAt": now_iso()}
    if status.get("payment_intent_id"):
        txn_update["paymentIntentId"] = status["payment_intent_id"]
    if status.get("charge_id"):
        txn_update["chargeId"] = status["charge_id"]
    claimed = False
    if status["payment_status"] == "paid":
        # Atomic claim: whichever of poll / webhook / retry flips the txn to paid FIRST finalises it.
        # Anything else sees matched_count 0 → no duplicate booking/job updates or emails.
        res = await db.payment_transactions.update_one(
            {"session_id": session_id, "payment_status": {"$ne": "paid"}}, {"$set": txn_update})
        claimed = res.modified_count == 1
    else:
        await db.payment_transactions.update_one({"session_id": session_id}, {"$set": txn_update})
    txn = {**txn, **txn_update}

    if claimed:
        if txn.get("kind") == "job":
            await _finalize_job_payment(txn)
        else:
            booking = await _apply_payment_to_booking(txn)
            if booking:
                background_tasks.add_task(send_payment_confirmation, clean(booking))
                background_tasks.add_task(send_admin_notification, clean(booking), "payment_success")
    elif status["status"] == "expired" and txn.get("payment_status") != "paid" and txn.get("kind") != "job":
        booking = await db.bookings.find_one({"id": txn["bookingId"]})
        if booking and not txn.get("failure_notified"):
            await db.payment_transactions.update_one(
                {"session_id": session_id}, {"$set": {"failure_notified": True}},
            )
            background_tasks.add_task(send_admin_notification, clean(booking), "payment_failed")

    return {"status": status["status"], "payment_status": status["payment_status"],
            "amount_total": status["amount_total"], "currency": status["currency"]}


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


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    import stripe as _stripe
    body = await request.body()
    sig = request.headers.get("Stripe-Signature")
    secret = os.environ.get("STRIPE_WEBHOOK_SECRET", "")
    if not secret:
        # No webhook configured (the mobile app polls status). Accept and ignore.
        return {"received": True}
    try:
        event = _stripe.Webhook.construct_event(body, sig, secret)
    except Exception as e:  # noqa: BLE001
        logger.error(f"Webhook error: {e}")
        raise HTTPException(status_code=400, detail="Invalid webhook")

    if event.get("type") in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
        session_id = event["data"]["object"]["id"]
        txn = await db.payment_transactions.find_one({"session_id": session_id})
        if txn and txn.get("payment_status") != "paid":
            try:
                st = get_checkout_status(session_id)
                upd = {"payment_status": "paid", "status": st["status"], "updatedAt": now_iso()}
                if st.get("payment_intent_id"):
                    upd["paymentIntentId"] = st["payment_intent_id"]
                if st.get("charge_id"):
                    upd["chargeId"] = st["charge_id"]
                res = await db.payment_transactions.update_one(
                    {"session_id": session_id, "payment_status": {"$ne": "paid"}}, {"$set": upd})
                if res.modified_count != 1:
                    return {"received": True, "duplicate": True}  # the app poll already finalised it
                txn = {**txn, **upd}
                if txn.get("kind") == "job":
                    await _finalize_job_payment(txn)
                else:
                    await _finalize_paid_booking(txn)
            except Exception as e:  # noqa: BLE001
                logger.error(f"Webhook finalize failed: {e}")
    return {"received": True}


# ================= MARKETPLACE: DRIVER AUTH =================
@api_router.post("/drivers/register")
async def driver_register(data: DriverRegisterInput):
    email = data.email.lower().strip()
    if await db.drivers.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    driver_id = f"DRV-{uuid.uuid4().hex[:8].upper()}"
    doc = {
        "id": driver_id, "name": data.name.strip(), "email": email, "phone": data.phone.strip(),
        "password_hash": hash_password(data.password),
        "vehicleType": data.vehicleType, "vehicleReg": data.vehicleReg, "vehicleMakeModel": data.vehicleMakeModel,
        "businessName": data.businessName, "businessNumber": data.businessNumber, "rightToWork": data.rightToWork,
        "coverageArea": data.coverageArea, "yearsExperience": data.yearsExperience,
        "servicesOffered": data.servicesOffered, "about": data.about,
        "status": "pending", "documents": [], "rating": 0, "reviewCount": 0, "createdAt": now_iso(),
    }
    await db.drivers.insert_one(doc)
    return {"token": create_driver_token(driver_id, email), "driver": driver_public(doc)}


@api_router.post("/drivers/login")
async def driver_login(data: DriverLoginInput):
    email = data.email.lower().strip()
    driver = await db.drivers.find_one({"email": email})
    if not driver or not verify_password(data.password, driver.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"token": create_driver_token(driver["id"], email), "driver": driver_public(driver)}


@api_router.get("/drivers/me")
async def driver_me(driver: dict = Depends(get_current_driver)):
    return driver_public(driver)


class ConnectOnboardInput(BaseModel):
    origin_url: str


@api_router.post("/drivers/connect/onboard")
async def driver_connect_onboard(data: ConnectOnboardInput, driver: dict = Depends(get_current_driver)):
    """Create (or reuse) the driver's Stripe Express account and return an onboarding link."""
    account_id = driver.get("stripeAccountId")
    try:
        if not account_id:
            account_id = create_express_account(driver["email"], driver.get("name", ""))
            await db.drivers.update_one({"id": driver["id"]}, {"$set": {"stripeAccountId": account_id}})
        origin = data.origin_url.rstrip("/")
        url = create_account_link(
            account_id,
            refresh_url=f"{origin}/driver/dashboard?connect=refresh",
            return_url=f"{origin}/driver/dashboard?connect=done",
        )
        return {"url": url}
    except Exception as e:  # noqa: BLE001
        logger.error("Stripe Connect onboarding failed for %s: %s", driver["id"], e)
        msg = str(e)
        if "signed up for Connect" in msg:
            raise HTTPException(
                status_code=400,
                detail="Stripe Connect isn't enabled on the StreamVans Stripe account yet. "
                       "An admin must enable Connect at dashboard.stripe.com/connect, then try again.",
            )
        raise HTTPException(status_code=400, detail="Could not start Stripe payout setup. Please try again.")


@api_router.get("/drivers/connect/status")
async def driver_connect_status(driver: dict = Depends(get_current_driver)):
    account_id = driver.get("stripeAccountId")
    if not account_id:
        return {"connected": False, "payoutsEnabled": False, "detailsSubmitted": False, "chargesEnabled": False}
    try:
        st = get_account_status(account_id)
    except Exception as e:  # noqa: BLE001
        logger.warning("Connect status lookup failed for %s: %s", driver["id"], e)
        return {"connected": True, "payoutsEnabled": bool(driver.get("payoutsEnabled")),
                "detailsSubmitted": bool(driver.get("detailsSubmitted")), "chargesEnabled": bool(driver.get("chargesEnabled"))}
    await db.drivers.update_one({"id": driver["id"]}, {"$set": {
        "payoutsEnabled": st["payoutsEnabled"], "chargesEnabled": st["chargesEnabled"],
        "detailsSubmitted": st["detailsSubmitted"],
    }})
    return {"connected": True, **st}


@api_router.post("/drivers/connect/login-link")
async def driver_connect_login_link(driver: dict = Depends(get_current_driver)):
    """Express dashboard link so connected drivers can view payouts/balance."""
    account_id = driver.get("stripeAccountId")
    if not account_id:
        raise HTTPException(status_code=400, detail="Set up payouts first.")
    try:
        return {"url": create_login_link(account_id)}
    except Exception as e:  # noqa: BLE001
        logger.error("Connect login link failed: %s", e)
        raise HTTPException(status_code=502, detail="Could not open your Stripe dashboard.")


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


@api_router.post("/uploads/driver-doc")
async def upload_driver_doc(docType: str = Form(...), file: UploadFile = File(...), expiresAt: str = Form(""),
                            driver: dict = Depends(get_current_driver)):
    rec = await _store_upload(file, "driver", driver["id"], verification.normalise_doc_type(docType))
    await _record_driver_doc(driver, _doc_entry(docType, rec, expiresAt))
    return {"fileId": rec["id"], "docType": verification.normalise_doc_type(docType), "status": "submitted"}


@api_router.post("/uploads/job-photo")
async def upload_job_photo(file: UploadFile = File(...)):
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else ""
    if ext not in {"jpg", "jpeg", "png", "webp", "heic"}:
        raise HTTPException(status_code=400, detail="Photos must be JPG, PNG, WEBP or HEIC.")
    rec = await _store_upload(file, "job", "unassigned", "job-photo")
    return {"fileId": rec["id"]}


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
    ctype = MIME_TYPES.get(ext, "image/jpeg") if False else content_type_for(f"x.{ext}")
    result = put_object(path, data, ctype)
    rec = {
        "id": file_id, "storage_path": result["path"], "original_filename": filename,
        "content_type": ctype, "size": result.get("size", len(data)),
        "ownerType": owner_type, "ownerId": owner_id, "docType": doc_type,
        "is_deleted": False, "created_at": now_iso(),
    }
    await db.files.insert_one(rec)
    return rec


@api_router.post("/uploads/driver-doc-base64")
async def upload_driver_doc_base64(data: DocBase64Input, driver: dict = Depends(get_current_driver)):
    key = verification.normalise_doc_type(data.docType)
    rec = await _store_bytes(_decode_data_url(data.dataUrl), data.filename, "driver", driver["id"], key)
    await _record_driver_doc(driver, _doc_entry(data.docType, rec, data.expiresAt))
    return {"fileId": rec["id"], "docType": key, "status": "submitted"}


@api_router.post("/uploads/job-photo-base64")
async def upload_job_photo_base64(data: PhotoBase64Input):
    rec = await _store_bytes(_decode_data_url(data.dataUrl), data.filename, "job", "unassigned", "job-photo")
    return {"fileId": rec["id"]}


@api_router.get("/files/{file_id}")
async def serve_file(file_id: str, authorization: Optional[str] = Header(None), token: Optional[str] = Query(None),
                     jobToken: Optional[str] = Query(None)):
    rec = await db.files.find_one({"id": file_id, "is_deleted": False})
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")
    bearer = token or (authorization[7:] if authorization and authorization.startswith("Bearer ") else None)
    role, viewer = await _resolve_viewer(bearer)
    if rec["ownerType"] == "driver":
        # Identity / licence / insurance documents: the driver themself or staff ONLY.
        allowed = role == "staff" or (role == "driver" and viewer and viewer.get("id") == rec["ownerId"])
    elif rec.get("docType") == "job-pod":
        # Proof of delivery: staff, the assigned driver, or the customer via their job token.
        job = await db.jobs.find_one({"id": rec["ownerId"]}, {"_id": 0, "assignedDriverId": 1, "customerToken": 1})
        allowed = role == "staff" or (role == "driver" and viewer and job and viewer.get("id") == job.get("assignedDriverId")) \
            or bool(jobToken and job and job.get("customerToken") == jobToken)
    else:  # job photo — staff or any verified driver
        allowed = role == "staff" or (role == "driver" and viewer and viewer.get("status") == "verified")
    if not allowed:
        raise HTTPException(status_code=403, detail="Not authorized to view this file")
    content, ctype = get_object(rec["storage_path"])
    return Response(content=content, media_type=rec.get("content_type", ctype))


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


@api_router.post("/jobs")
async def create_job(data: JobPostInput, background_tasks: BackgroundTasks):
    job_id = f"JOB-{uuid.uuid4().hex[:8].upper()}"
    customer_token = uuid.uuid4().hex
    site_origin = (data.originUrl or PUBLIC_BASE_URL).rstrip("/")
    doc = {"id": job_id, **data.dict(), "photos": data.photoFileIds, "status": "open", "createdAt": now_iso()}
    for k in ("photoFileIds", "originUrl"):
        doc.pop(k, None)
    # Privacy: derive the driver-visible general area server-side and DISCARD any
    # client-supplied area so the full street address can never leak pre-deposit.
    doc["pickupArea"] = _extract_area(data.pickupFull)
    doc["deliveryArea"] = _extract_area(data.deliveryFull)
    doc["customerToken"] = customer_token
    doc["siteOrigin"] = site_origin
    if is_demo_email(data.customerEmail):
        doc["demo"] = True
    doc["bidCount"] = 0
    doc["paymentStatus"] = "unpaid"
    doc["assignedDriverId"] = None
    doc["acceptedBidId"] = None
    await db.jobs.insert_one(doc)
    if data.photoFileIds:
        await db.files.update_many({"id": {"$in": data.photoFileIds}}, {"$set": {"ownerId": job_id}})
    manage_url = f"{site_origin}/job/{job_id}?token={customer_token}"
    background_tasks.add_task(send_job_posted, clean(doc), manage_url)
    background_tasks.add_task(sync_job_calendar, job_id)
    return {"ok": True, "id": job_id, "token": customer_token, "manageUrl": manage_url}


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


@api_router.get("/jobs/{job_id}/manage")
async def manage_job(job_id: str, token: str = Query(...)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != token:
        raise HTTPException(status_code=404, detail="Job not found")
    bids = await _bids_for_job(job_id)
    assigned = None
    if job.get("assignedDriverId"):
        assigned = await db.drivers.find_one({"id": job["assignedDriverId"]})
    return _job_customer_view(job, bids, assigned)


# ---------------- Bidding (drivers) ----------------
@api_router.post("/jobs/{job_id}/bids")
async def submit_bid(job_id: str, data: BidInput, driver: dict = Depends(get_current_driver)):
    if driver.get("status") != "verified":
        raise HTTPException(status_code=403, detail="Your account must be verified to bid.")
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") != "open":
        raise HTTPException(status_code=400, detail="This job is no longer accepting bids.")
    if data.amount <= 0:
        raise HTTPException(status_code=400, detail="Bid amount must be greater than zero.")
    existing = await db.bids.find_one({"jobId": job_id, "driverId": driver["id"]})
    now = now_iso()
    if existing:
        await db.bids.update_one(
            {"id": existing["id"]},
            {"$set": {"amount": round(data.amount, 2), "message": data.message,
                      "etaText": data.etaText, "updatedAt": now}},
        )
        bid_id = existing["id"]
    else:
        bid_id = f"BID-{uuid.uuid4().hex[:8].upper()}"
        await db.bids.insert_one({
            "id": bid_id, "jobId": job_id, "driverId": driver["id"], "driverName": driver.get("name"),
            "amount": round(data.amount, 2), "message": data.message, "etaText": data.etaText,
            "status": "submitted", "createdAt": now, **({"demo": True} if driver_scope(driver) == {} else {}),
        })
        await db.jobs.update_one({"id": job_id}, {"$inc": {"bidCount": 1}})
    background_tasks_email = clean(job)
    try:
        send_new_bid(background_tasks_email, _manage_url(job), driver_card(driver), round(data.amount, 2))
    except Exception as e:  # noqa: BLE001
        logger.warning("new-bid email skipped: %s", e)
    await notify(job.get("customerEmail"), "New bid on your job",
                 f"{driver.get('name')} bid £{round(data.amount, 2):g} on your {job.get('jobType', 'job')}.",
                 "bid", job_id, url=f"/(customer)/job/{job_id}?token={job.get('customerToken', '')}")
    return {"ok": True, "id": bid_id, "updated": bool(existing)}


@api_router.get("/drivers/my-bids")
async def my_bids(driver: dict = Depends(get_current_driver)):
    bids = await db.bids.find({"driverId": driver["id"]}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    out = []
    for b in bids:
        job = await db.jobs.find_one({"id": b["jobId"]})
        if not job:
            continue
        won = job.get("assignedDriverId") == driver["id"]
        out.append({
            **b,
            "job": _job_public(job) if not won else None,
            "jobStatus": job.get("status"),
            "won": won,
        })
    return out


@api_router.get("/drivers/my-jobs")
async def my_jobs(driver: dict = Depends(get_current_driver)):
    """Jobs assigned to this driver (won + paid): full address + customer contact unlocked."""
    jobs = await db.jobs.find(
        {"assignedDriverId": driver["id"]}, {"_id": 0, "customerToken": 0}
    ).sort("createdAt", -1).to_list(500)
    return jobs


ACTIVE_FLOW = ["accepted", "en_route", "loading", "delivered"]


@api_router.patch("/jobs/{job_id}/driver-status")
async def driver_update_status(job_id: str, data: JobStatusInput, driver: dict = Depends(get_current_driver)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("assignedDriverId") != driver["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    new_status = data.status
    if new_status not in ("en_route", "loading", "delivered"):
        raise HTTPException(status_code=400, detail="Invalid status update.")
    cur = job.get("status")
    if cur == new_status and data.clientRef and job.get("statusClientRef") == data.clientRef:
        return {"ok": True, "status": new_status, "duplicate": True}  # replayed submission (offline retry / double tap)
    if cur not in ACTIVE_FLOW or ACTIVE_FLOW.index(new_status) <= ACTIVE_FLOW.index(cur):
        raise HTTPException(status_code=400, detail="That status change is not allowed from the current state.")
    update: Dict[str, Any] = {"status": new_status, "statusUpdatedAt": now_iso(), "statusClientRef": data.clientRef or None}
    if new_status == "delivered":
        pod = data.pod
        if not pod or (not pod.photos and not pod.signaturePaths):
            raise HTTPException(status_code=400, detail="Proof of delivery is required: add at least one photo or a signature.")
        photo_ids = []
        for i, durl in enumerate(pod.photos[:6]):
            rec = await _store_bytes(_decode_data_url(durl), f"pod-{i + 1}.jpg", "job", job_id, "job-pod")
            photo_ids.append(rec["id"])
        update["pod"] = {"photoFileIds": photo_ids, "signaturePaths": pod.signaturePaths, "recipientName": pod.recipientName.strip(),
                         "note": pod.note.strip(), "lat": pod.lat, "lng": pod.lng, "at": now_iso(), "by": driver["id"]}
    res = await db.jobs.update_one({"id": job_id, "status": cur}, {"$set": update})
    if res.modified_count != 1:
        raise HTTPException(status_code=409, detail="The job changed while you were updating it. Pull to refresh and try again.")
    status_text = {"en_route": "Your driver is on the way 🚚", "loading": "Your driver has arrived and is loading",
                   "delivered": "Delivered! Please confirm completion"}[new_status]
    await notify(job.get("customerEmail"), status_text,
                 f"{job.get('jobType', 'Job')} — status updated by your driver.",
                 "status", job_id, url=f"/(customer)/job/{job_id}?token={job.get('customerToken', '')}")
    try:
        send_job_status_update(clean(job), _manage_url(job), new_status)
    except Exception as e:  # noqa: BLE001
        logger.warning("status email skipped: %s", e)
    await messaging.send_message(job.get("customerPhone"), messaging.t_job("status", job, {"status": new_status}), "job_status", "auto", {"id": job_id, "type": "job"})
    return {"ok": True, "status": new_status}


# ---------------- Accept bid + escrow payment (customer) ----------------
@api_router.post("/jobs/{job_id}/accept-bid")
async def accept_bid(job_id: str, data: AcceptBidInput, request: Request):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != data.token:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") != "open":
        raise HTTPException(status_code=400, detail="A driver has already been booked for this job.")
    bid = await db.bids.find_one({"id": data.bidId, "jobId": job_id})
    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found")
    amount = round(float(bid["amount"]), 2)

    origin = data.origin_url.rstrip("/")
    success_url = f"{origin}/job/{job_id}?token={data.token}&session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}/job/{job_id}?token={data.token}"
    metadata = {"kind": "job", "jobId": job_id, "bidId": data.bidId, "email": job.get("customerEmail", "")}

    desc = f"StreamVans job {job_id} — {job.get('jobType','move')}"
    session = create_checkout_session(amount, desc, success_url, cancel_url, metadata)

    txn = {"id": str(uuid.uuid4()), "createdAt": now_iso(), "session_id": session["id"],
           "kind": "job", "jobId": job_id, "bidId": data.bidId, "driverId": bid["driverId"],
           "email": job.get("customerEmail", ""), "amount": amount, "currency": "gbp",
           "metadata": metadata, "payment_status": "initiated", "status": "open"}
    await db.payment_transactions.insert_one(txn)
    return {"url": session["url"], "session_id": session["id"]}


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


@api_router.post("/jobs/{job_id}/confirm-complete")
async def confirm_complete(job_id: str, background_tasks: BackgroundTasks, token: str = Query(...)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != token:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") == "completed":
        return {"ok": True, "status": "completed", "payoutStatus": job.get("payoutStatus")}
    if job.get("status") != "delivered":
        raise HTTPException(status_code=400, detail="The job must be marked delivered before you can confirm completion.")
    payout = await _mark_job_completed(job, "customer", background_tasks)
    return {"ok": True, "status": "completed", "payoutStatus": payout.get("payoutStatus")}


class PayoutApproveInput(BaseModel):
    note: str = ""
    overrideHold: bool = False  # authorised manual exception (e.g. POD supplied offline)


@api_router.post("/admin/jobs/{job_id}/payout/approve")
async def admin_approve_payout(job_id: str, data: PayoutApproveInput, staff: dict = Depends(require_staff)):
    """Release a completed job's payout: Stripe Connect transfer when the driver is onboarded, otherwise 'due' for manual payment."""
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") != "completed" or job.get("paymentStatus") != "paid":
        raise HTTPException(status_code=400, detail="Only completed, paid jobs can have their payout approved.")
    if job.get("payoutStatus") in ("paid", "due"):
        raise HTTPException(status_code=400, detail="This payout has already been approved.")
    reason = payout_hold_reason(job)
    if reason == "dispute_open":
        raise HTTPException(status_code=400, detail=HOLD_LABELS[reason])
    if reason and not data.overrideHold:
        raise HTTPException(status_code=400, detail=HOLD_LABELS[reason])
    if reason and not data.note.strip():
        raise HTTPException(status_code=400, detail="A reason is required to approve a payout without proof of delivery.")
    approval = {"by": staff.get("sub"), "at": now_iso(), "note": data.note.strip(), "exception": reason}
    payout = await _attempt_auto_payout(job)
    await db.jobs.update_one({"id": job_id}, {"$set": {**payout, "holdReason": None, "payoutApproval": approval}})
    earnings = round(float(job.get("driverEarnings") or 0), 2)
    if payout["payoutStatus"] == "paid":
        await notify(job.get("assignedDriverId"), "Payout released 💸", f"£{earnings:g} for {job.get('jobType', 'your job')} has been sent to your Stripe account.", "payout", job_id, url="/(driver)/earnings")
    else:
        await notify(job.get("assignedDriverId"), "Payout approved", f"£{earnings:g} for {job.get('jobType', 'your job')} is approved and will be paid manually by StreamVans.", "payout", job_id, url="/(driver)/earnings")
        driver = await db.drivers.find_one({"id": job.get("assignedDriverId")})
        try:
            send_payout_due_admin(clean(job), driver_card(driver) if driver else {})
        except Exception as e:  # noqa: BLE001
            logger.warning("payout-due email skipped: %s", e)
    return {"ok": True, "payoutStatus": payout["payoutStatus"], "method": payout.get("payoutMethod", "manual")}


@api_router.post("/jobs/{job_id}/review")
async def review_job(job_id: str, data: ReviewInput):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != data.token:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") != "completed":
        raise HTTPException(status_code=400, detail="You can only review a completed job.")
    if job.get("reviewed"):
        raise HTTPException(status_code=400, detail="You've already reviewed this job.")
    if not (1 <= data.rating <= 5):
        raise HTTPException(status_code=400, detail="Rating must be between 1 and 5.")
    await db.jobs.update_one(
        {"id": job_id},
        {"$set": {"reviewed": True, "rating": data.rating, "review": data.review, "reviewedAt": now_iso()}},
    )
    driver_id = job.get("assignedDriverId")
    if driver_id:
        driver = await db.drivers.find_one({"id": driver_id})
        old_count = int(driver.get("reviewCount", 0))
        old_rating = float(driver.get("rating", 0) or 0)
        new_count = old_count + 1
        new_rating = round((old_rating * old_count + data.rating) / new_count, 2)
        await db.drivers.update_one(
            {"id": driver_id}, {"$set": {"rating": new_rating, "reviewCount": new_count}}
        )
    return {"ok": True}


# ---------------- Live location (driver -> customer) ----------------
@api_router.post("/jobs/{job_id}/location")
async def update_location(job_id: str, data: LocationInput, driver: dict = Depends(get_current_driver)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("assignedDriverId") != driver["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") not in ("accepted", "en_route", "loading", "delivered"):
        raise HTTPException(status_code=400, detail="Location sharing is only available for active jobs.")
    await db.jobs.update_one(
        {"id": job_id},
        {"$set": {"driverLocation": {"lat": data.lat, "lng": data.lng, "at": now_iso()}}},
    )
    return {"ok": True}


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


@api_router.post("/jobs/{job_id}/dispute")
async def raise_dispute(job_id: str, data: DisputeInput):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != data.token:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("paymentStatus") != "paid":
        raise HTTPException(status_code=400, detail="You can only raise a dispute on a booked job.")
    if (job.get("dispute") or {}).get("status") == "open":
        raise HTTPException(status_code=400, detail="A dispute is already open for this job.")
    await _open_dispute(job, "customer", data.reason)
    return {"ok": True}


@api_router.post("/jobs/{job_id}/driver-dispute")
async def raise_driver_dispute(job_id: str, data: DriverDisputeInput, driver: dict = Depends(get_current_driver)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("assignedDriverId") != driver["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    if (job.get("dispute") or {}).get("status") == "open":
        raise HTTPException(status_code=400, detail="A dispute is already open for this job.")
    await _open_dispute(job, "driver", data.reason)
    return {"ok": True}


# ---------------- Customer dashboard (magic link) ----------------
@api_router.post("/customer/request-access")
async def customer_request_access(data: CustomerAccessInput, background_tasks: BackgroundTasks):
    email = data.email.lower().strip()
    has_jobs = await db.jobs.count_documents({"customerEmail": email})
    has_bookings = await db.bookings.count_documents({"email": email})
    # Always respond ok so we don't reveal whether an email is on file.
    if has_jobs or has_bookings:
        origin = (data.origin_url or PUBLIC_BASE_URL).rstrip("/")
        link = f"{origin}/my-jobs?token={create_customer_token(email)}"
        background_tasks.add_task(send_customer_access_link, email, link)
    return {"ok": True}


@api_router.get("/customer/dashboard")
async def customer_dashboard(token: str = Query(...)):
    email = decode_customer_email(token)
    jobs = await db.jobs.find(
        {"customerEmail": email}, {"_id": 0, "siteOrigin": 0}
    ).sort("createdAt", -1).to_list(500)
    job_list = [{
        "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
        "paymentStatus": j.get("paymentStatus"), "pickupArea": j.get("pickupArea"),
        "deliveryArea": j.get("deliveryArea"), "date": j.get("date"),
        "acceptedAmount": j.get("acceptedAmount"), "createdAt": j.get("createdAt"),
        "token": j.get("customerToken"), "kind": "job",
    } for j in jobs]
    bookings = await db.bookings.find({"email": email}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    booking_list = [{
        "id": b["id"], "category": b.get("category"), "package": b.get("package"),
        "status": b.get("status"), "paymentStatus": b.get("paymentStatus"),
        "date": b.get("date") or b.get("bookingDate"), "slot": b.get("slot") or b.get("timeSlot"),
        "pickup": b.get("pickup"), "dropoff": b.get("dropoff"),
        "total": b.get("total"), "subtotal": b.get("subtotal"), "vat": b.get("vat"),
        "createdAt": b.get("createdAt"), "customerName": b.get("customerName"), "kind": "booking",
    } for b in bookings]
    return {"email": email, "jobs": job_list, "bookings": booking_list}


# ================= CUSTOMER APP ACCOUNTS (mobile) =================
@api_router.post("/customers/register")
async def customer_register(data: CustomerRegisterInput):
    email = data.email.lower().strip()
    if await db.customers.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    doc = {
        "id": f"CUS-{uuid.uuid4().hex[:8].upper()}",
        "name": data.name.strip(), "email": email, "phone": data.phone.strip(),
        "address": data.address, "password_hash": hash_password(data.password),
        "createdAt": now_iso(),
    }
    await db.customers.insert_one(doc)
    return {"token": create_customer_token(email), "customer": customer_public(doc)}


@api_router.post("/customers/login")
async def customer_login(data: CustomerLoginInput):
    email = data.email.lower().strip()
    customer = await db.customers.find_one({"email": email})
    if not customer or not verify_password(data.password, customer.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"token": create_customer_token(email), "customer": customer_public(customer)}


@api_router.get("/customers/me")
async def customer_me(customer: dict = Depends(get_current_customer)):
    return customer_public(customer)


@api_router.get("/customers/my-orders")
async def customer_my_orders(customer: dict = Depends(get_current_customer)):
    """Authenticated (bearer) equivalent of /customer/dashboard, keyed to the logged-in email."""
    email = customer["email"]
    jobs = await db.jobs.find({"customerEmail": email}, {"_id": 0, "siteOrigin": 0}).sort("createdAt", -1).to_list(500)
    job_list = [{
        "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
        "paymentStatus": j.get("paymentStatus"), "pickupArea": j.get("pickupArea"),
        "deliveryArea": j.get("deliveryArea"), "date": j.get("date"),
        "acceptedAmount": j.get("acceptedAmount"), "budget": j.get("budget"),
        "bidCount": j.get("bidCount", 0), "createdAt": j.get("createdAt"),
        "token": j.get("customerToken"), "kind": "job",
    } for j in jobs]
    bookings = await db.bookings.find({"email": email}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    booking_list = [{
        "id": b["id"], "category": b.get("category"), "package": b.get("package"),
        "status": b.get("status"), "paymentStatus": b.get("paymentStatus"),
        "date": b.get("date") or b.get("bookingDate"), "slot": b.get("slot") or b.get("timeSlot"),
        "pickup": b.get("pickup"), "dropoff": b.get("dropoff"),
        "total": b.get("total"), "subtotal": b.get("subtotal"), "vat": b.get("vat"),
        "createdAt": b.get("createdAt"), "customerName": b.get("customerName"), "kind": "booking",
    } for b in bookings]
    return {"email": email, "customer": customer_public(customer), "jobs": job_list, "bookings": booking_list}


# ---------------- Account deletion (App Store 5.1.1(v)) ----------------
@api_router.delete("/customers/me")
async def delete_customer_account(customer: dict = Depends(get_current_customer)):
    """Permanently delete the customer account. Personal data is removed;
    historical business records are kept but anonymised."""
    email = customer["email"]
    active = await db.jobs.count_documents({
        "customerEmail": email, "paymentStatus": "paid",
        "status": {"$in": ["accepted", "en_route", "loading", "delivered"]},
    })
    if active:
        raise HTTPException(status_code=400,
                            detail="You have a paid job in progress. Complete or cancel it first, then delete your account.")
    await db.jobs.update_many({"customerEmail": email, "status": "open"},
                              {"$set": {"status": "cancelled", "cancelledAt": now_iso()}})
    await db.jobs.update_many({"customerEmail": email},
                              {"$set": {"customerName": "Deleted user", "customerEmail": "",
                                        "customerPhone": "", "customerToken": ""}})
    await db.bookings.update_many({"email": email},
                                  {"$set": {"customerName": "Deleted user", "email": "", "phone": ""}})
    await db.customers.delete_one({"id": customer["id"]})
    logger.info("Customer account deleted: %s", customer["id"])
    return {"ok": True, "deleted": True}


@api_router.delete("/drivers/me")
async def delete_driver_account(driver: dict = Depends(get_current_driver)):
    """Permanently delete the driver account. Blocked while a booked job is in
    progress (escrow protection); open bids are withdrawn."""
    active = await db.jobs.count_documents({
        "assignedDriverId": driver["id"],
        "status": {"$in": ["accepted", "en_route", "loading", "delivered"]},
    })
    if active:
        raise HTTPException(status_code=400,
                            detail="You have an active booked job. Complete it first, then delete your account.")
    open_bids = await db.bids.find({"driverId": driver["id"], "status": "submitted"}).to_list(500)
    for b in open_bids:
        await db.jobs.update_one({"id": b["jobId"], "bidCount": {"$gt": 0}}, {"$inc": {"bidCount": -1}})
    await db.bids.delete_many({"driverId": driver["id"], "status": "submitted"})
    await db.bids.update_many({"driverId": driver["id"]}, {"$set": {"driverName": "Deleted driver"}})
    await db.drivers.delete_one({"id": driver["id"]})
    logger.info("Driver account deleted: %s", driver["id"])
    return {"ok": True, "deleted": True}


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


@api_router.get("/notifications")
async def list_notifications(audience: str = Depends(_audience_from_token)):
    items = await db.notifications.find({"audience": audience}, {"_id": 0}).sort("createdAt", -1).to_list(50)
    unread = sum(1 for i in items if not i.get("read"))
    return {"items": items, "unread": unread}


@api_router.post("/notifications/read")
async def mark_notifications_read(audience: str = Depends(_audience_from_token)):
    await db.notifications.update_many({"audience": audience, "read": False}, {"$set": {"read": True}})
    return {"ok": True}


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


@api_router.get("/jobs/{job_id}/chat")
async def get_chat(job_id: str, token: Optional[str] = Query(None),
                   creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    job, viewer = await _chat_viewer(job_id, token, creds)
    msgs = await db.messages.find({"jobId": job_id}, {"_id": 0}).sort("createdAt", 1).to_list(500)
    await db.messages.update_many({"jobId": job_id, "sender": {"$ne": viewer}, "read": False},
                                  {"$set": {"read": True}})
    if viewer == "customer":
        drv = await db.drivers.find_one({"id": job["assignedDriverId"]})
        partner = (drv or {}).get("name", "Your driver")
    else:
        partner = job.get("customerName") or "Customer"
    return {"viewer": viewer, "partnerName": partner, "jobType": job.get("jobType"), "messages": msgs}


@api_router.post("/jobs/{job_id}/chat")
async def post_chat(job_id: str, data: ChatInput,
                    creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    job, viewer = await _chat_viewer(job_id, data.token, creds)
    text = (data.text or "").strip()[:1000]
    if not text:
        raise HTTPException(status_code=400, detail="Message can't be empty")
    msg = {"id": f"MSG-{uuid.uuid4().hex[:10].upper()}", "jobId": job_id, "sender": viewer,
           "text": text, "read": False, "createdAt": now_iso()}
    await db.messages.insert_one(msg)
    if viewer == "customer":
        await notify(job["assignedDriverId"], f"Message from {job.get('customerName') or 'your customer'}",
                     text, "chat", job_id, url=f"/(driver)/chat/{job_id}")
    else:
        drv = await db.drivers.find_one({"id": job["assignedDriverId"]})
        await notify(job.get("customerEmail") or "", f"Message from {(drv or {}).get('name', 'your driver')}",
                     text, "chat", job_id,
                     url=f"/(customer)/chat/{job_id}?token={job.get('customerToken', '')}")
    return clean(msg)


# ---------------- Driver availability (online/offline) ----------------
class AvailabilityInput(BaseModel):
    online: bool


@api_router.patch("/drivers/availability")
async def set_availability(data: AvailabilityInput, driver: dict = Depends(get_current_driver)):
    await db.drivers.update_one({"id": driver["id"]}, {"$set": {"online": data.online}})
    return {"ok": True, "online": data.online}


# ---------------- Saved addresses (customer) ----------------
class AddressInput(BaseModel):
    label: str
    address: str


@api_router.get("/customers/addresses")
async def list_addresses(customer: dict = Depends(get_current_customer)):
    return customer.get("savedAddresses", [])


@api_router.post("/customers/addresses")
async def add_address(data: AddressInput, customer: dict = Depends(get_current_customer)):
    label = (data.label or "").strip()[:40] or "Address"
    address = (data.address or "").strip()[:200]
    if not address:
        raise HTTPException(status_code=400, detail="Address can't be empty")
    if len(customer.get("savedAddresses", [])) >= 10:
        raise HTTPException(status_code=400, detail="You can save up to 10 addresses. Remove one first.")
    entry = {"id": f"ADR-{uuid.uuid4().hex[:8].upper()}", "label": label, "address": address}
    await db.customers.update_one({"id": customer["id"]}, {"$push": {"savedAddresses": entry}})
    return entry


@api_router.delete("/customers/addresses/{addr_id}")
async def delete_address(addr_id: str, customer: dict = Depends(get_current_customer)):
    await db.customers.update_one({"id": customer["id"]}, {"$pull": {"savedAddresses": {"id": addr_id}}})
    return {"ok": True}


# ---------------- Driver performance stats ----------------
@api_router.get("/drivers/stats")
async def driver_stats(driver: dict = Depends(get_current_driver)):
    """Bid win rate, average response time, rating trend and monthly history."""
    bids = await db.bids.find({"driverId": driver["id"]}, {"_id": 0}).to_list(1000)
    total_bids = len(bids)
    won = sum(1 for b in bids if b.get("status") == "accepted")
    win_rate = round(won / total_bids * 100) if total_bids else 0

    # Response time = minutes between a job being posted and this driver's bid.
    job_ids = list({b["jobId"] for b in bids})
    job_created = {j["id"]: j.get("createdAt") for j in await db.jobs.find(
        {"id": {"$in": job_ids}}, {"_id": 0, "id": 1, "createdAt": 1}).to_list(1000)}
    resp_minutes = []
    for b in bids:
        posted, bid_at = job_created.get(b["jobId"]), b.get("createdAt")
        if not posted or not bid_at:
            continue
        try:
            mins = (datetime.fromisoformat(bid_at) - datetime.fromisoformat(posted)).total_seconds() / 60
            resp_minutes.append(max(0.0, mins))
        except ValueError:
            continue
    avg_response = round(sum(resp_minutes) / len(resp_minutes)) if resp_minutes else None

    rated = await db.jobs.find(
        {"assignedDriverId": driver["id"], "rating": {"$gte": 1}},
        {"_id": 0, "rating": 1, "reviewedAt": 1, "jobType": 1},
    ).sort("reviewedAt", 1).to_list(200)
    trend = [{"date": (r.get("reviewedAt") or "")[:10], "rating": r["rating"], "jobType": r.get("jobType")}
             for r in rated][-10:]

    completed = await db.jobs.find(
        {"assignedDriverId": driver["id"], "status": "completed"},
        {"_id": 0, "completedAt": 1, "driverEarnings": 1},
    ).to_list(1000)
    monthly: Dict[str, dict] = {}
    for j in completed:
        m = (j.get("completedAt") or "")[:7]
        if not m:
            continue
        row = monthly.setdefault(m, {"month": m, "completed": 0, "earnings": 0.0})
        row["completed"] += 1
        row["earnings"] = round(row["earnings"] + float(j.get("driverEarnings") or 0), 2)
    monthly_list = sorted(monthly.values(), key=lambda x: x["month"])[-6:]

    return {
        "totalBids": total_bids, "wonBids": won, "winRate": win_rate,
        "avgResponseMinutes": avg_response,
        "rating": round(float(driver.get("rating", 0) or 0), 1),
        "reviewCount": int(driver.get("reviewCount", 0)),
        "completedJobs": int(driver.get("completedJobs", 0)),
        "totalEarnings": round(float(driver.get("totalEarnings", 0) or 0), 2),
        "ratingTrend": trend, "monthly": monthly_list,
    }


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


@api_router.post("/bookings/{booking_id}/repeat")
async def repeat_booking(booking_id: str, data: RepeatInput, background_tasks: BackgroundTasks,
                         customer: dict = Depends(get_current_customer)):
    if data.frequency not in ("weekly", "biweekly", "monthly"):
        raise HTTPException(status_code=400, detail="Frequency must be weekly, biweekly or monthly.")
    count = max(1, min(int(data.count or 1), 12))
    src = await db.bookings.find_one({"id": booking_id})
    if not src or (src.get("email") or "").lower() != customer["email"].lower():
        raise HTTPException(status_code=404, detail="Booking not found")
    try:
        base = datetime.strptime(src["date"], "%Y-%m-%d").date()
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=400, detail="This booking has no valid date to repeat from.")
    today = datetime.now(timezone.utc).date()
    if base < today:
        base = today

    series_id = src.get("seriesId") or f"SR-{uuid.uuid4().hex[:8].upper()}"
    drop = {"id", "createdAt", "paymentStatus", "status", "amountPaid", "balanceDue",
            "reminderSent", "reminderSentAt", "calendarEventId", "seriesId", "recurrence"}
    created, skipped = [], []
    for i in range(1, count + 1):
        occ_date = _add_interval(base, data.frequency, i).isoformat()
        if not await availability_for_resource(src["resource"], occ_date, src["slot"]):
            skipped.append(occ_date)
            continue
        clone = {k: v for k, v in clean(src).items() if k not in drop}
        clone.update({
            "id": gen_booking_id(), "createdAt": now_iso(), "date": occ_date,
            "paymentStatus": "unpaid",
            "status": "Awaiting Payment" if src.get("paymentChoice") == "Pay online" else "Confirmed",
            "seriesId": series_id, "recurrence": {"frequency": data.frequency, "index": i},
        })
        await db.bookings.insert_one(clone)
        background_tasks.add_task(sync_booking_calendar, clone["id"])
        created.append({"id": clone["id"], "date": occ_date})
    await db.bookings.update_one({"id": booking_id}, {"$set": {"seriesId": series_id}})
    if created:
        await notify(customer["email"], "Repeat bookings created",
                     f"{len(created)} {data.frequency} repeat(s) of {src.get('package', 'your booking')} scheduled.",
                     "info", url="/(customer)/orders")
    return {"ok": True, "seriesId": series_id, "created": created, "skipped": skipped}



@api_router.post("/jobs/{job_id}/cancel")
async def cancel_job(job_id: str, background_tasks: BackgroundTasks, token: str = Query(...)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != token:
        raise HTTPException(status_code=404, detail="Job not found")
    status = job.get("status")
    if status == "completed":
        raise HTTPException(status_code=400, detail="A completed job can't be cancelled.")
    if status == "cancelled":
        return {"ok": True, "status": "cancelled", "refund": job.get("refundStatus") == "due"}
    update = {"status": "cancelled", "cancelledAt": now_iso()}
    refund_due = job.get("paymentStatus") == "paid"
    if refund_due:
        # Escrow funds were held -> flag for a manual refund; the driver is NOT paid out.
        update["refundStatus"] = "due"
        update["payoutStatus"] = "cancelled"
    await db.jobs.update_one({"id": job_id}, {"$set": update})
    await db.bids.update_many({"jobId": job_id, "status": "submitted"}, {"$set": {"status": "declined"}})
    background_tasks.add_task(delete_job_calendar, job_id)
    assigned_id = job.get("assignedDriverId")
    if assigned_id:
        driver = await db.drivers.find_one({"id": assigned_id})
        if driver:
            try:
                send_job_cancelled_driver(driver, clean({**job, **update}))
            except Exception as e:  # noqa: BLE001
                logger.warning("cancel email skipped: %s", e)
    return {"ok": True, "status": "cancelled", "refund": refund_due}


@api_router.delete("/jobs/{job_id}/bids/me")
async def withdraw_bid(job_id: str, driver: dict = Depends(get_current_driver)):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") != "open":
        raise HTTPException(status_code=400, detail="You can only withdraw a bid while the job is still open.")
    bid = await db.bids.find_one({"jobId": job_id, "driverId": driver["id"]})
    if not bid:
        raise HTTPException(status_code=404, detail="You have no bid on this job.")
    await db.bids.delete_one({"id": bid["id"]})
    await db.jobs.update_one({"id": job_id}, {"$inc": {"bidCount": -1}})
    return {"ok": True}


@api_router.get("/jobs/available")
async def available_jobs(driver: dict = Depends(get_current_driver)):
    if driver.get("status") != "verified":
        raise HTTPException(status_code=403, detail="Your account must be verified to view jobs.")
    today = datetime.now(timezone.utc).date().isoformat()
    # Hide jobs whose scheduled date has already passed (expired) — drivers shouldn't bid on stale jobs.
    query = {"status": "open", "$or": [{"date": ""}, {"date": None}, {"date": {"$gte": today}}], **driver_scope(driver)}
    jobs = await db.jobs.find(query, {"_id": 0}).sort("createdAt", -1).to_list(500)
    out = []
    my = await db.bids.find({"driverId": driver["id"]}, {"_id": 0, "jobId": 1, "amount": 1, "id": 1}).to_list(500)
    my_map = {b["jobId"]: b for b in my}
    for j in jobs:
        pub = _job_public(j)
        if j["id"] in my_map:
            pub["myBid"] = {"id": my_map[j["id"]]["id"], "amount": my_map[j["id"]]["amount"]}
        out.append(pub)
    return out


# ================= ADMIN (staff) =================
@api_router.get("/admin/drivers")
async def admin_list_drivers(staff: dict = Depends(require_staff), status: str = "", q: str = ""):
    query: Dict[str, Any] = dict(staff_scope(staff))
    if status:
        query["status"] = {"$in": status.split(",")}
    if q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": rx}, {"email": rx}, {"vehicleReg": rx}, {"vehicleType": rx}, {"businessName": rx}]
    docs = await db.drivers.find(query, {"password_hash": 0, "_id": 0}).sort("createdAt", -1).to_list(1000)
    out = []
    for d in docs:
        v = verification.summary(d)
        out.append({**d, "verification": v, "docReview": ("awaiting" if v["awaitingReview"] else "complete" if v["allApproved"] else "incomplete"),
                    "badge": driver_badge(int(d.get("completedJobs", 0)))})
    return out


@api_router.get("/admin/drivers/{driver_id}")
async def admin_driver_detail(driver_id: str, _: dict = Depends(require_staff)):
    d = await db.drivers.find_one({"id": driver_id}, {"password_hash": 0, "_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Driver not found")
    active_jobs = await db.jobs.find({"assignedDriverId": driver_id, "status": {"$in": ["accepted", "en_route", "loading", "delivered"]}},
                                     {"_id": 0, "id": 1, "jobType": 1, "status": 1, "date": 1, "dispatchReview": 1}).to_list(50)
    active_rounds = await db.courier_rounds.find({"driverId": driver_id, "dispatchStage": {"$in": ["driver_accepted", "dispatched"]}},
                                                 {"_id": 0, "id": 1, "partnerRouteId": 1, "deliveryDate": 1, "dispatchStage": 1, "dispatchReview": 1}).to_list(50)
    return {**driver_public(d), "activeJobs": active_jobs, "activeRounds": active_rounds}


@api_router.patch("/admin/drivers/{driver_id}/documents/{file_id}")
async def admin_review_document(driver_id: str, file_id: str, data: DocReviewInput, staff: dict = Depends(require_staff)):
    """Approve / reject / mark under review one uploaded document — reviewer, time and reason are recorded."""
    if data.status not in ("under_review", "approved", "rejected"):
        raise HTTPException(status_code=400, detail="status must be under_review, approved or rejected")
    if data.status == "rejected" and not data.reason.strip():
        raise HTTPException(status_code=400, detail="Give the driver a reason so they can resubmit the right document.")
    d = await db.drivers.find_one({"id": driver_id, "documents.fileId": file_id})
    if not d:
        raise HTTPException(status_code=404, detail="Document not found")
    fields = {"documents.$.status": data.status, "documents.$.reason": data.reason.strip() or None,
              "documents.$.reviewedBy": staff.get("sub"), "documents.$.reviewedAt": now_iso()}
    if data.expiresAt:
        fields["documents.$.expiresAt"] = data.expiresAt[:10]
    await db.drivers.update_one({"id": driver_id, "documents.fileId": file_id}, {"$set": fields})
    d = await db.drivers.find_one({"id": driver_id})
    label = next((r["label"] for r in verification.checklist(d) if r["doc"] and r["doc"]["fileId"] == file_id), "Document")
    if data.status == "rejected":
        await notify(driver_id, f"{label} rejected", f"Reason: {data.reason.strip()}. Please upload a new copy from Account → Documents.", "account", url="/(driver)/account")
    elif data.status == "approved":
        s = verification.summary(d)
        await notify(driver_id, f"{label} approved ✓", ("All documents approved — final verification is with the StreamVans team." if s["allApproved"]
                                                       else f"{s['approved']} of {s['requiredTotal']} required documents approved."), "account", url="/(driver)/account")
    return {"ok": True, "verification": verification.summary(d), "checklist": verification.checklist(d)}


async def _flag_driver_assignments(driver_id: str, reason: str, by: str) -> Dict[str, int]:
    """Suspension: new work is blocked by status; EXISTING assignments are flagged for dispatch review."""
    flag = {"dispatchReview": {"reason": reason, "at": now_iso(), "by": by}}
    j = await db.jobs.update_many({"assignedDriverId": driver_id, "status": {"$in": ["accepted", "en_route", "loading", "delivered"]}}, {"$set": flag})
    r = await db.courier_rounds.update_many({"driverId": driver_id, "dispatchStage": {"$in": ["driver_accepted", "dispatched"]}}, {"$set": flag})
    return {"jobs": j.modified_count, "rounds": r.modified_count}


@api_router.patch("/admin/drivers/{driver_id}/status")
async def admin_set_driver_status(driver_id: str, data: DriverStatusInput, staff: dict = Depends(require_staff)):
    if data.status not in verification.DRIVER_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status")
    d = await db.drivers.find_one({"id": driver_id})
    if not d:
        raise HTTPException(status_code=404, detail="Driver not found")
    note = data.note.strip()
    if data.status in ("rejected", "suspended") and not note:
        raise HTTPException(status_code=400, detail=f"A reason is required to mark a driver {data.status}.")
    update: Dict[str, Any] = {"status": data.status, "adminNote": note, "statusUpdatedAt": now_iso(), "statusUpdatedBy": staff.get("sub")}
    if data.status == "verified":
        blocker = verification.can_verify(d)
        if blocker and not data.override:
            raise HTTPException(status_code=400, detail=blocker + ". Approve the documents first, or record a manual exception with a reason.")
        if blocker and not note:
            raise HTTPException(status_code=400, detail="A reason is required for a manual verification exception.")
        update["verifiedAt"] = now_iso()
        update["verifiedBy"] = staff.get("sub")
        update["verificationException"] = {"by": staff.get("sub"), "at": now_iso(), "reason": note, "missing": verification.summary(d)["blockers"]} if blocker else None
    history = {"status": data.status, "by": staff.get("sub"), "at": now_iso(), "reason": note or None}
    await db.drivers.update_one({"id": driver_id}, {"$set": update, "$push": {"statusHistory": history}})
    flagged = {}
    if data.status == "suspended":
        flagged = await _flag_driver_assignments(driver_id, f"Driver suspended: {note}", staff.get("sub"))
        await db.drivers.update_one({"id": driver_id}, {"$set": {"online": False}})
    if data.status == "verified":
        await notify(driver_id, "You're verified! ✅", "Your driver account is approved — you can now bid on jobs and receive routes.", "account", url="/(driver)")
    elif data.status in ("rejected", "suspended"):
        await notify(driver_id, "Account update", f"Your driver account is now {data.status}. Reason: {note}", "account", url="/(driver)/account")
    return {"ok": True, "status": data.status, "flaggedAssignments": flagged}


@api_router.get("/admin/jobs")
async def admin_list_jobs(staff: dict = Depends(require_staff), includeArchived: bool = False):
    q = dict(staff_scope(staff))
    if not includeArchived:
        q["archived"] = {"$ne": True}
    jobs = await db.jobs.find(q, {"_id": 0, "customerToken": 0}).sort("createdAt", -1).to_list(1000)
    for j in jobs:
        j["expired"] = _is_expired(j)
        j["hasPod"] = bool(j.get("pod"))
        j["holdLabel"] = HOLD_LABELS.get(j.get("holdReason")) if j.get("payoutStatus") == "held" and j.get("status") == "completed" else None
    return jobs


@api_router.get("/admin/jobs/{job_id}/bids")
async def admin_job_bids(job_id: str, _: dict = Depends(require_staff)):
    return await _bids_for_job(job_id)


@api_router.get("/admin/jobs/{job_id}")
async def admin_job_detail(job_id: str, _: dict = Depends(require_staff)):
    """One job with everything staff need to act: money split, payout state, POD, bids, driver and the audit trail."""
    job = await db.jobs.find_one({"id": job_id}, {"_id": 0, "customerToken": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    driver = await db.drivers.find_one({"id": job.get("assignedDriverId")}) if job.get("assignedDriverId") else None
    hold = job.get("holdReason") if job.get("payoutStatus") == "held" and job.get("status") == "completed" else None
    return {**job, "expired": _is_expired(job), "hasPod": bool(job.get("pod")),
            "holdLabel": HOLD_LABELS.get(hold) if hold else None,
            "driver": ({**driver_card(driver), "phone": driver.get("phone"), "email": driver.get("email"),
                        "payoutsEnabled": bool(driver.get("payoutsEnabled"))} if driver else None),
            "bids": await _bids_for_job(job_id),
            "canDelete": job.get("paymentStatus") != "paid" and job.get("status") in ("open", "cancelled"),
            "canArchive": job.get("status") in ("completed", "cancelled") and job.get("payoutStatus") not in ("held", "awaiting_approval", "due") and job.get("refundStatus") != "due"}


class AdminAssignInput(BaseModel):
    driverId: str


@api_router.post("/admin/jobs/{job_id}/complete")
async def admin_complete_job(job_id: str, background_tasks: BackgroundTasks, staff: dict = Depends(require_staff)):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") == "completed":
        raise HTTPException(status_code=400, detail="Job is already completed.")
    if job.get("status") == "cancelled":
        raise HTTPException(status_code=400, detail="A cancelled job can't be completed.")
    payout = await _mark_job_completed(job, f"staff:{staff.get('sub')}", background_tasks)
    return {"ok": True, "status": "completed", "payoutStatus": payout.get("payoutStatus")}


class AdminReasonInput(BaseModel):
    reason: str


@api_router.post("/admin/jobs/{job_id}/cancel")
async def admin_cancel_job(job_id: str, data: AdminReasonInput, background_tasks: BackgroundTasks, staff: dict = Depends(require_staff)):
    """Authorised cancellation with a recorded reason. Paid jobs → refund due; funds are never paid out."""
    if not data.reason.strip():
        raise HTTPException(status_code=400, detail="A reason is required.")
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail=f"A {job['status']} job can't be cancelled.")
    update = {"status": "cancelled", "cancelledAt": now_iso(), "cancelReason": data.reason.strip(), "cancelledBy": staff.get("sub")}
    if job.get("paymentStatus") == "paid":
        update["refundStatus"] = "due"
        update["payoutStatus"] = "cancelled"
    await db.jobs.update_one({"id": job_id}, {"$set": update, "$push": {"audit": {"action": "cancelled", "by": staff.get("sub"), "at": update["cancelledAt"], "reason": update["cancelReason"]}}})
    await db.bids.update_many({"jobId": job_id, "status": "submitted"}, {"$set": {"status": "declined"}})
    background_tasks.add_task(delete_job_calendar, job_id)
    await notify(job.get("customerEmail"), "Job cancelled", f"Your {job.get('jobType', 'job')} was cancelled by StreamVans: {data.reason.strip()}", "status", job_id,
                 url=f"/(customer)/job/{job_id}?token={job.get('customerToken', '')}")
    if job.get("assignedDriverId"):
        await notify(job["assignedDriverId"], "Job cancelled", f"{job.get('jobType', 'Job')} was cancelled by StreamVans: {data.reason.strip()}", "status", job_id, url="/(driver)/my-jobs")
    return {"ok": True, "status": "cancelled", "refund": update.get("refundStatus") == "due"}


@api_router.post("/admin/jobs/{job_id}/archive")
async def admin_archive_job(job_id: str, data: AdminReasonInput, staff: dict = Depends(require_staff)):
    """Hide a finished job from day-to-day lists. Nothing is deleted — reference, messages, POD and money history stay."""
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") not in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail="Only completed or cancelled jobs can be archived.")
    if job.get("payoutStatus") in ("held", "awaiting_approval", "due") or job.get("refundStatus") == "due":
        raise HTTPException(status_code=400, detail="Settle the payout / refund before archiving this job.")
    await db.jobs.update_one({"id": job_id}, {"$set": {"archived": True, "archivedAt": now_iso(), "archivedBy": staff.get("sub"), "archiveReason": data.reason.strip()},
                                              "$push": {"audit": {"action": "archived", "by": staff.get("sub"), "at": now_iso(), "reason": data.reason.strip()}}})
    return {"ok": True, "archived": True}


@api_router.post("/admin/jobs/{job_id}/assign")
async def admin_assign_job(job_id: str, data: AdminAssignInput, background_tasks: BackgroundTasks, _: dict = Depends(require_staff)):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("status") in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail="Can't assign a completed or cancelled job.")
    driver = await db.drivers.find_one({"id": data.driverId})
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    update = {"assignedDriverId": data.driverId, "assignedAt": now_iso()}
    if job.get("status") == "open":
        update["status"] = "accepted"
    await db.jobs.update_one({"id": job_id}, {"$set": update})
    job.update(update)
    background_tasks.add_task(sync_job_calendar, job_id)
    return {"ok": True, "assignedTo": driver.get("name")}


@api_router.delete("/admin/jobs/{job_id}")
async def admin_delete_job(job_id: str, _: dict = Depends(require_staff)):
    """Hard delete is only for jobs that never had money or work attached (open/cancelled, unpaid). Otherwise archive."""
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("paymentStatus") == "paid" or job.get("status") not in ("open", "cancelled"):
        raise HTTPException(status_code=400, detail="Paid, active or completed jobs can't be deleted — use Archive so the booking reference, messages and financial history are preserved.")
    await delete_job_calendar(job_id)
    await db.jobs.delete_one({"id": job_id})
    await db.bids.delete_many({"jobId": job_id})
    return {"ok": True}


PAYOUT_STATES = ["held", "awaiting_approval", "due", "paid"]


@api_router.get("/admin/payouts")
async def admin_payouts(staff: dict = Depends(require_staff)):
    """Escrow ledger per job: held (in progress / blocked), awaiting_approval, due (approved, manual), paid."""
    jobs = await db.jobs.find(
        {"payoutStatus": {"$in": PAYOUT_STATES}, **staff_scope(staff)}, {"_id": 0}
    ).sort("paidAt", -1).to_list(1000)
    out = []
    for j in jobs:
        d = await db.drivers.find_one({"id": j.get("assignedDriverId")})
        hold = j.get("holdReason") if j.get("payoutStatus") == "held" and j.get("status") == "completed" else None
        out.append({
            "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
            "payoutStatus": j.get("payoutStatus"), "amount": j.get("acceptedAmount"),
            "acceptedAmount": j.get("acceptedAmount"),
            "commission": j.get("commission"), "driverEarnings": j.get("driverEarnings"),
            "paidAt": j.get("paidAt"), "completedAt": j.get("completedAt"),
            "payoutPaidAt": j.get("payoutPaidAt"), "payoutMethod": j.get("payoutMethod"),
            "holdReason": hold, "holdLabel": HOLD_LABELS.get(hold) if hold else None,
            "hasPod": bool(j.get("pod")), "payoutApproval": j.get("payoutApproval"),
            "driver": driver_card(d) if d else {"name": "—"},
            "driverPhone": d.get("phone") if d else None, "driverEmail": d.get("email") if d else None,
            "driverPayoutsEnabled": bool(d and d.get("payoutsEnabled")),
        })
    return out


@api_router.patch("/admin/jobs/{job_id}/payout")
async def admin_mark_payout(job_id: str, _: dict = Depends(require_staff)):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("payoutStatus") != "due":
        raise HTTPException(status_code=400, detail="Payout can only be released for completed jobs awaiting payout.")
    driver = await db.drivers.find_one({"id": job.get("assignedDriverId")})
    earnings = round(float(job.get("driverEarnings") or 0), 2)
    update = {"payoutStatus": "paid", "escrowStatus": "released", "payoutPaidAt": now_iso(), "payoutMethod": "manual"}
    if driver and driver.get("stripeAccountId") and driver.get("payoutsEnabled") and earnings > 0:
        try:
            update["transferId"] = create_transfer(driver["stripeAccountId"], earnings, job["id"],
                                                    source_transaction=job.get("chargeId"))
            update["payoutMethod"] = "stripe_connect"
        except Exception as e:  # noqa: BLE001
            logger.error("Admin payout transfer failed for job %s: %s", job_id, e)
    await db.jobs.update_one({"id": job_id}, {"$set": update})
    await notify(job.get("assignedDriverId"), "Payout released 💸",
                 f"£{earnings:g} for {job.get('jobType', 'your job')} has been released.",
                 "payout", job_id, url="/(driver)/earnings")
    return {"ok": True, "payoutStatus": "paid", "method": update["payoutMethod"]}


@api_router.get("/admin/refunds")
async def admin_refunds(staff: dict = Depends(require_staff)):
    """Paid jobs that were cancelled and need a manual refund to the customer."""
    jobs = await db.jobs.find(
        {"refundStatus": {"$in": ["due", "refunded"]}, **staff_scope(staff)}, {"_id": 0}
    ).sort("cancelledAt", -1).to_list(1000)
    return [{
        "id": j["id"], "jobType": j.get("jobType"), "acceptedAmount": j.get("acceptedAmount"),
        "refundStatus": j.get("refundStatus"), "customerName": j.get("customerName"),
        "customerEmail": j.get("customerEmail"), "customerPhone": j.get("customerPhone"),
        "cancelledAt": j.get("cancelledAt"), "refundedAt": j.get("refundedAt"),
    } for j in jobs]


@api_router.patch("/admin/jobs/{job_id}/refund")
async def admin_mark_refund(job_id: str, _: dict = Depends(require_staff)):
    job = await db.jobs.find_one({"id": job_id})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.get("refundStatus") != "due":
        raise HTTPException(status_code=400, detail="No refund is due for this job.")
    update = {"refundStatus": "refunded", "refundedAt": now_iso(), "refundMethod": "manual"}
    txn = await db.payment_transactions.find_one({"kind": "job", "jobId": job_id, "payment_status": "paid"})
    if txn:
        try:
            pi = txn.get("paymentIntentId") or get_session_payment_intent(txn["session_id"])
            if pi:
                update["refundId"] = refund_payment_intent(pi)
                update["refundMethod"] = "stripe"
        except Exception as e:  # noqa: BLE001
            logger.error("Stripe refund failed for job %s: %s", job_id, e)
    await db.jobs.update_one({"id": job_id}, {"$set": update})
    return {"ok": True, "refundStatus": "refunded", "method": update["refundMethod"]}



@api_router.get("/admin/disputes")
async def admin_disputes(staff: dict = Depends(require_staff)):
    jobs = await db.jobs.find(
        {"dispute": {"$exists": True}, **staff_scope(staff)}, {"_id": 0}
    ).sort("createdAt", -1).to_list(1000)
    out = []
    for j in jobs:
        d = await db.drivers.find_one({"id": j.get("assignedDriverId")})
        out.append({
            "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
            "acceptedAmount": j.get("acceptedAmount"), "dispute": j.get("dispute"),
            "customerName": j.get("customerName"), "customerEmail": j.get("customerEmail"),
            "customerPhone": j.get("customerPhone"),
            "driver": driver_card(d) if d else None,
            "driverPhone": d.get("phone") if d else None,
        })
    return out


@api_router.patch("/admin/jobs/{job_id}/dispute")
async def admin_resolve_dispute(job_id: str, data: DisputeResolveInput, staff: dict = Depends(require_staff)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or not job.get("dispute"):
        raise HTTPException(status_code=404, detail="No dispute on this job.")
    update = {"dispute.status": "resolved", "dispute.resolution": data.resolution,
              "dispute.resolvedAt": now_iso(), "dispute.resolvedBy": staff.get("sub")}
    # A completed job whose payout was blocked ONLY by this dispute moves on to approval.
    if job.get("status") == "completed" and job.get("payoutStatus") == "held" and job.get("holdReason") == "dispute_open":
        after = {**job, "dispute": {**job["dispute"], "status": "resolved"}}
        update.update(completion_payout_fields(after))
    await db.jobs.update_one({"id": job_id}, {"$set": update})
    return {"ok": True, "status": "resolved", "payoutStatus": update.get("payoutStatus", job.get("payoutStatus"))}


@api_router.patch("/admin/drivers/{driver_id}/featured")
async def admin_set_featured(driver_id: str, data: FeaturedInput, _: dict = Depends(require_staff)):
    res = await db.drivers.update_one({"id": driver_id}, {"$set": {"featured": data.featured}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Driver not found")
    return {"ok": True, "featured": data.featured}


@api_router.get("/admin/reporting")
async def admin_reporting(staff: dict = Depends(require_staff), period: str = "all"):
    """Payments & earnings, calculated from the underlying job/booking records.
    period: week | month | all — applies to money measures (by paidAt) and bookings (by createdAt)."""
    scope = staff_scope(staff)
    jobs = await db.jobs.find({**scope, "archived": {"$ne": True}}, {"_id": 0}).to_list(5000)
    now = datetime.now(timezone.utc)
    since = None
    if period == "week":
        since = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "month":
        since = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    since_iso = since.isoformat() if since else None

    def in_period(ts: Optional[str]) -> bool:
        return not since_iso or (ts or "") >= since_iso

    paid = [j for j in jobs if j.get("paymentStatus") == "paid" and in_period(j.get("paidAt"))]
    completed = [j for j in jobs if j.get("status") == "completed"]
    gmv = sum(float(j.get("acceptedAmount") or 0) for j in paid)
    commission = sum(float(j.get("commission") or 0) for j in paid)
    driver_earnings = sum(float(j.get("driverEarnings") or 0) for j in paid)

    def payout_sum(*states: str) -> float:
        return round(sum(float(j.get("driverEarnings") or 0) for j in jobs if j.get("payoutStatus") in states), 2)

    held_jobs = [j for j in jobs if j.get("payoutStatus") == "held" and j.get("status") == "completed"]
    refunds_due = sum(float(j.get("acceptedAmount") or 0) for j in jobs if j.get("refundStatus") == "due")
    refunds_done = sum(float(j.get("acceptedAmount") or 0) for j in jobs if j.get("refundStatus") == "refunded" and in_period(j.get("refundedAt")))
    open_disputes = len([j for j in jobs if (j.get("dispute") or {}).get("status") == "open"])
    drivers = await db.drivers.find(scope, {"_id": 0, "status": 1, "featured": 1}).to_list(2000)
    bq: Dict[str, Any] = dict(scope)
    if since_iso:
        bq["createdAt"] = {"$gte": since_iso}
    bookings = await db.bookings.find(bq, {"_id": 0, "total": 1, "amountPaid": 1, "paymentStatus": 1, "status": 1, "category": 1}).to_list(5000)
    direct_paid = [b for b in bookings if b.get("paymentStatus") in ("paid", "deposit_paid")]
    direct_revenue = sum(float(b.get("amountPaid") or b.get("total") or 0) for b in direct_paid)
    return {
        "period": period, "periodLabel": {"week": "This week", "month": "This month"}.get(period, "All time"),
        "periodSince": since_iso,
        "totalJobs": len(jobs),
        "openJobs": len([j for j in jobs if j.get("status") == "open"]),
        "activeJobs": len([j for j in jobs if j.get("status") in ("accepted", "en_route", "loading", "delivered")]),
        "completedJobs": len(completed),
        "cancelledJobs": len([j for j in jobs if j.get("status") == "cancelled"]),
        # --- money, each a separate measure ---
        "customerPayments": round(gmv, 2),          # gross marketplace payment volume (escrow in)
        "gmv": round(gmv, 2),
        "commission": round(commission, 2),          # 5% marketplace commission
        "directRevenue": round(direct_revenue, 2),   # StreamVans-operated bookings (direct) paid/deposits
        "driverEarnings": round(driver_earnings, 2),
        "payoutsAwaitingApproval": payout_sum("awaiting_approval"),
        "payoutsHeld": round(sum(float(j.get("driverEarnings") or 0) for j in held_jobs), 2),
        "payoutsDue": payout_sum("due"),
        "payoutsCompleted": round(sum(float(j.get("driverEarnings") or 0) for j in jobs if j.get("payoutStatus") == "paid" and in_period(j.get("payoutPaidAt"))), 2),
        "refundsDue": round(refunds_due, 2),
        "refundsCompleted": round(refunds_done, 2),
        "heldReasons": [{"id": j["id"], "jobType": j.get("jobType"), "reason": j.get("holdReason"), "label": HOLD_LABELS.get(j.get("holdReason"), j.get("holdReason"))} for j in held_jobs],
        "openDisputes": open_disputes,
        "totalDrivers": len(drivers),
        "verifiedDrivers": len([d for d in drivers if d.get("status") == "verified"]),
        "pendingDrivers": len([d for d in drivers if d.get("status") == "pending"]),
        "featuredDrivers": len([d for d in drivers if d.get("featured")]),
        "totalBookings": len(bookings),
        "discontinuedBookingsPending": len([b for b in bookings if services.is_discontinued_category(b.get("category")) and b.get("status") not in ("Cancelled", "Completed")]),
    }


@api_router.get("/admin/stripe-status")
async def admin_stripe_status(staff=Depends(require_staff)):
    """Live-readiness panel: shows which Stripe mode the backend runs in and
    validates the key — the safe preflight before switching to live payments."""
    import stripe as _stripe
    key = os.environ.get("STRIPE_SECRET_KEY") or STRIPE_API_KEY
    out: Dict[str, Any] = {"mode": "live" if key.startswith("sk_live") else "test",
                           "keyValid": False, "chargesEnabled": False,
                           "payoutsEnabled": False, "accountName": None}
    try:
        acct = await asyncio.to_thread(_stripe.Account.retrieve)
        profile = acct.get("business_profile") or {}
        out.update({
            "keyValid": True,
            "chargesEnabled": bool(acct.get("charges_enabled")),
            "payoutsEnabled": bool(acct.get("payouts_enabled")),
            "accountName": profile.get("name") or acct.get("email") or acct.get("id"),
        })
    except Exception as e:  # noqa: BLE001
        out["error"] = str(e)[:180]
    return out


@api_router.get("/admin/website-sync")
async def admin_website_sync_status(staff=Depends(require_staff)):
    """Is the app's pricing/services in sync with the live website? (auto-syncs every few minutes)"""
    out = website_sync.status()
    out["unreadPriceAlerts"] = await db.alerts.count_documents({"kind": "price_change", "read": False})
    return out


@api_router.post("/admin/website-sync/run")
async def admin_website_sync_run(staff=Depends(require_staff)):
    """Force an immediate pull of the website's packages, prices, vehicles and time slots."""
    return await website_sync.run_sync(db)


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


@api_router.get("/admin/alert-settings")
async def admin_alert_settings(staff=Depends(require_staff)):
    prefs = await get_alert_prefs()
    prefs["phoneNormalised"] = messaging.normalise_phone(prefs.get("phone"))
    prefs["twilioConfigured"] = messaging.configured()
    return prefs


@api_router.put("/admin/alert-settings")
async def admin_alert_settings_save(data: AlertPrefsInput, staff=Depends(require_staff)):
    if data.channel not in ("auto", "sms", "whatsapp"):
        raise HTTPException(status_code=400, detail="channel must be auto, sms or whatsapp")
    phone = data.phone.strip()
    if phone and not messaging.normalise_phone(phone):
        raise HTTPException(status_code=400, detail="Enter a valid UK/international mobile number, e.g. 07555 707685 or +447555707685")
    await db.settings.update_one({"key": ALERT_PREFS_KEY}, {"$set": {"phone": phone, "channel": data.channel, "smsEnabled": data.smsEnabled,
                                                                      "pushEnabled": data.pushEnabled, "updatedAt": now_iso(), "updatedBy": staff.get("sub")}}, upsert=True)
    return await admin_alert_settings(staff)


@api_router.post("/admin/alert-settings/test")
async def admin_alert_settings_test(staff=Depends(require_staff)):
    """Send a sample price-change alert through the configured channels so staff can confirm delivery."""
    sample = {"id": f"TEST-{uuid.uuid4().hex[:6].upper()}", "title": "Website pricing changed (test)",
              "body": "Removals · Small Van: £45 → £49/hr; Half Day slot added", "items": ["Removals · Small Van: £45 → £49/hr", "Time slot added: Half Day (up to 4 hours)"]}
    res = await price_change_fanout(sample)
    msg = res.get("message")
    if msg and msg["status"] in ("skipped", "failed"):
        raise HTTPException(status_code=400, detail=msg.get("error") or "Message could not be sent")
    return res


@api_router.get("/drivers/{driver_id}/reviews")
async def driver_reviews(driver_id: str, limit: int = 10):
    """Public, privacy-safe recent reviews for a driver (shown next to their bids)."""
    d = await db.drivers.find_one({"id": driver_id}, {"_id": 0, "name": 1, "rating": 1, "reviewCount": 1, "completedJobs": 1})
    if not d:
        raise HTTPException(status_code=404, detail="Driver not found")
    jobs = await db.jobs.find(
        {"assignedDriverId": driver_id, "reviewed": True, "rating": {"$gte": 1}},
        {"_id": 0, "rating": 1, "review": 1, "reviewedAt": 1, "jobType": 1, "customerName": 1, "pickupArea": 1, "deliveryArea": 1},
    ).sort("reviewedAt", -1).to_list(200)
    dist = {str(n): 0 for n in range(1, 6)}
    for j in jobs:
        dist[str(int(j["rating"]))] = dist.get(str(int(j["rating"])), 0) + 1
    recent = [{
        "rating": int(j["rating"]), "review": j.get("review") or "", "date": (j.get("reviewedAt") or "")[:10],
        "jobType": j.get("jobType"), "route": f"{j.get('pickupArea') or ''} → {j.get('deliveryArea') or ''}".strip(" →"),
        "customer": ((j.get("customerName") or "Customer").split(" ")[0] + " " + ((j.get("customerName") or " ").split(" ")[-1][:1] + ".")).strip(),
    } for j in jobs[:max(1, min(limit, 50))]]
    avg = round(sum(j["rating"] for j in jobs) / len(jobs), 1) if jobs else round(float(d.get("rating") or 0), 1)
    return {"driverId": driver_id, "name": d.get("name"), "rating": avg, "reviewCount": len(jobs) or int(d.get("reviewCount") or 0),
            "completedJobs": int(d.get("completedJobs") or 0), "distribution": dist, "reviews": recent}


@api_router.get("/admin/jobs/{job_id}/reactivation-check")
async def admin_reactivation_check(job_id: str, staff=Depends(require_staff)):
    """Pre-reactivation review (spec §5): customer authorisation, date, payment, assignments, refund obligations."""
    job = await db.jobs.find_one({"id": job_id, **staff_scope(staff)}, {"_id": 0})
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    today = datetime.now(timezone.utc).date().isoformat()
    expired = _is_expired(job)
    eligible_status = job.get("status") in ("cancelled", "paused", "withdrawn") or expired
    blockers = []
    if not eligible_status:
        blockers.append("Only expired, cancelled, paused or withdrawn jobs can be reactivated.")
    if job.get("assignedDriverId") and job.get("status") not in ("cancelled",):
        blockers.append("A driver is still assigned — unassign first.")
    if job.get("refundStatus") == "due":
        blockers.append("A refund is still due to the customer — process it in Finance first.")
    if (job.get("dispute") or {}).get("status") == "open":
        blockers.append("An open dispute must be resolved first.")
    warnings = []
    if (job.get("date") or "") < today:
        warnings.append(f"Scheduled date {job.get('date')} has passed — a new date is required.")
    if job.get("paymentStatus") == "paid":
        warnings.append("Customer paid previously; payment will be reset to pending and the accepted bid cleared.")
    if not job.get("customerEmail"):
        warnings.append("No customer email on file — confirm authorisation by phone.")
    return {"jobId": job_id, "status": job.get("status"), "expired": expired, "eligible": not blockers, "blockers": blockers, "warnings": warnings,
            "date": job.get("date"), "customerName": job.get("customerName"), "customerEmail": job.get("customerEmail"),
            "acceptedAmount": job.get("acceptedAmount"), "budget": job.get("budget"), "paymentStatus": job.get("paymentStatus"),
            "assignedDriverId": job.get("assignedDriverId"), "reactivations": job.get("reactivations", []), "today": today}


class ReactivateInput(BaseModel):
    date: str = ""
    note: str = ""
    customerAuthorised: bool = False


@api_router.post("/admin/jobs/{job_id}/reactivate")
async def admin_reactivate_job(job_id: str, data: ReactivateInput, staff=Depends(require_staff)):
    check = await admin_reactivation_check(job_id, staff)
    if not check["eligible"]:
        raise HTTPException(status_code=400, detail=" ".join(check["blockers"]))
    if not data.customerAuthorised:
        raise HTTPException(status_code=400, detail="Confirm the customer has authorised reactivation.")
    job = await db.jobs.find_one({"id": job_id})
    new_date = (data.date or "").strip() or job.get("date") or ""
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", new_date) or new_date < check["today"]:
        raise HTTPException(status_code=400, detail="Give a new job date (YYYY-MM-DD) that is today or later.")
    entry = {"at": now_iso(), "by": staff.get("sub"), "fromStatus": job.get("status"), "fromDate": job.get("date"), "toDate": new_date, "note": data.note.strip()}
    update = {"status": "open", "date": new_date, "reactivatedAt": entry["at"], "reactivated": True,
              "assignedDriverId": None, "acceptedBidId": None, "acceptedAmount": None, "paymentStatus": "pending",
              "payoutStatus": None, "refundStatus": None, "cancelledAt": None}
    await db.jobs.update_one({"id": job_id}, {"$set": update, "$push": {"reactivations": entry}})
    # Withdrawn/declined bids stay in history; drivers must bid afresh (prevents stale duplicate acceptance).
    await db.bids.update_many({"jobId": job_id, "status": "submitted"}, {"$set": {"status": "declined", "declinedReason": "job reactivated"}})
    await db.jobs.update_one({"id": job_id}, {"$set": {"bidCount": 0}})
    job = await db.jobs.find_one({"id": job_id}, {"_id": 0})
    # Notify eligible (verified, online) drivers — same scope rule as the jobs feed.
    scope = {} if job.get("demo") else dict(NOT_DEMO)
    drivers = await db.drivers.find({**scope, "status": "verified", "online": {"$ne": False}}, {"_id": 0, "id": 1}).to_list(1000)
    driver_docs = await db.drivers.find({"id": {"$in": [d["id"] for d in drivers]}}, {"_id": 0, "id": 1, "phone": 1}).to_list(1000)
    for d in driver_docs:
        try:
            await notify(d["id"], "Job Reactivated: Available Now",
                         "A StreamVans delivery job has been reactivated and is now available. Review the collection location, delivery area, scheduled time and payment details in your app.",
                         "job", job_id, url=f"/(driver)/job/{job_id}")
        except Exception as e:  # noqa: BLE001
            logger.warning("reactivation notify failed: %s", e)
        messaging.fire(messaging.send_message(d.get("phone"), messaging.t_driver("job_reactivated", {"jobType": job.get("jobType"), "date": new_date}), "driver_job_reactivated", "auto", {"id": job_id, "type": "job"}, audience="driver"))
    if job.get("customerEmail"):
        await notify(job["customerEmail"], "Your job is live again", f"{job.get('jobType')} on {new_date} is open for driver bids again.", "job", job_id,
                     url=f"/(customer)/job/{job_id}?token={job.get('customerToken')}")
    messaging.fire(messaging.send_message(job.get("customerPhone"), messaging.t_job("reactivated", job), "job_reactivated_customer", "auto", {"id": job_id, "type": "job"}))
    return {"ok": True, "job": job, "notifiedDrivers": len(drivers)}


# ---------------- Driver shifts (check-in / check-out) ----------------
@api_router.get("/drivers/shift")
async def driver_shift(driver=Depends(get_current_driver)):
    today = datetime.now(timezone.utc).date().isoformat()
    s = await db.shifts.find_one({"driverId": driver["id"], "date": today}, {"_id": 0})
    return {"date": today, "shift": s, "onShift": bool(s and not s.get("checkedOutAt"))}


@api_router.post("/drivers/shift/check-in")
async def driver_check_in(driver=Depends(get_current_driver)):
    if driver.get("status") != "verified":
        raise HTTPException(status_code=403, detail="Only verified drivers can check in.")
    today = datetime.now(timezone.utc).date().isoformat()
    existing = await db.shifts.find_one({"driverId": driver["id"], "date": today})
    if existing and not existing.get("checkedOutAt"):
        return {"ok": True, "shift": clean(existing), "onShift": True}
    doc = {"id": f"SHF-{uuid.uuid4().hex[:8].upper()}", "driverId": driver["id"], "driverName": driver.get("name"), "date": today,
           "checkedInAt": now_iso(), "checkedOutAt": None, "demo": bool(driver.get("demo") or is_demo_email(driver.get("email")))}
    await db.shifts.update_one({"driverId": driver["id"], "date": today}, {"$set": doc}, upsert=True)
    await db.drivers.update_one({"id": driver["id"]}, {"$set": {"online": True}})
    return {"ok": True, "shift": doc, "onShift": True}


@api_router.post("/drivers/shift/check-out")
async def driver_check_out(driver=Depends(get_current_driver)):
    today = datetime.now(timezone.utc).date().isoformat()
    s = await db.shifts.find_one({"driverId": driver["id"], "date": today})
    if not s or s.get("checkedOutAt"):
        raise HTTPException(status_code=400, detail="You're not checked in.")
    out = now_iso()
    mins = int((datetime.fromisoformat(out) - datetime.fromisoformat(s["checkedInAt"])).total_seconds() // 60)
    await db.shifts.update_one({"id": s["id"]}, {"$set": {"checkedOutAt": out, "minutes": mins}})
    return {"ok": True, "shift": clean(await db.shifts.find_one({"id": s["id"]})), "onShift": False}


@api_router.get("/admin/shifts")
async def admin_shifts(date: str = "", staff=Depends(require_staff)):
    """Who's working today, who's available, and routes with no driver (dispatch coverage)."""
    scope = staff_scope(staff)
    date = date or datetime.now(timezone.utc).date().isoformat()
    shifts = await db.shifts.find({**scope, "date": date}, {"_id": 0}).sort("checkedInAt", 1).to_list(500)
    drivers = await db.drivers.find({**scope, "status": "verified"}, {"_id": 0, "id": 1, "name": 1, "online": 1, "available": 1, "vehicleType": 1}).sort("name", 1).to_list(500)
    on = {s["driverId"] for s in shifts if not s.get("checkedOutAt")}
    done = {s["driverId"] for s in shifts if s.get("checkedOutAt")}
    for d in drivers:
        d["shift"] = "on" if d["id"] in on else "finished" if d["id"] in done else "absent"
        d["routes"] = await db.courier_rounds.count_documents({"driverId": d["id"], "deliveryDate": date})
    uncovered = await db.courier_rounds.count_documents({**scope, "deliveryDate": date, "dispatchStage": "awaiting_driver"})
    return {"date": date, "shifts": shifts, "drivers": drivers, "working": len(on), "finished": len(done),
            "absent": len([d for d in drivers if d["shift"] == "absent"]), "uncoveredRoutes": uncovered}


@api_router.get("/admin/alerts")
async def admin_alerts(staff=Depends(require_staff)):
    """Alerts tab: persisted alerts (price changes, incidents) + live operational attention items."""
    scope = staff_scope(staff)
    today = courier.today_iso()
    stored = await db.alerts.find({}, {"_id": 0}).sort("at", -1).to_list(100)
    pending_drivers = await db.drivers.find({**scope, "status": "pending"}, {"_id": 0, "id": 1, "name": 1, "createdAt": 1, "email": 1}).sort("createdAt", -1).to_list(50)
    open_disputes = await db.jobs.find({**scope, "dispute.status": "open"}, {"_id": 0, "id": 1, "jobType": 1, "customerName": 1, "dispute": 1}).to_list(50)
    payouts_due = await db.jobs.count_documents({**scope, "payoutStatus": "due"})
    refunds_due = await db.jobs.count_documents({**scope, "refundStatus": "due"})
    exceptions = await db.courier_parcels.find({**scope, "$or": [{"status": {"$in": ["failed", "damaged", "missing"]}}, {"unexpected": True, "status": {"$nin": ["delivered"]}}]},
                                               {"_id": 0, "id": 1, "barcode": 1, "status": 1, "recipient": 1, "postcode": 1, "statusAt": 1, "failReason": 1, "unexpected": 1}).sort("statusAt", -1).to_list(100)
    open_rounds = await db.courier_rounds.find({**scope, "dispatchStage": {"$in": ["awaiting_driver", "driver_accepted", "dispatched"]}}, {"_id": 0, "id": 1, "partnerRouteId": 1, "areaCode": 1, "deliveryDate": 1, "dispatchStage": 1, "driverName": 1}).to_list(300)
    late_rounds = [r for r in open_rounds if (r.get("deliveryDate") or "9999") < today]
    uncovered = [r for r in open_rounds if r["dispatchStage"] == "awaiting_driver" and r.get("deliveryDate") == today]
    incidents = await db.courier_incidents.find({"status": "open"}, {"_id": 0}).sort("at", -1).to_list(50)
    enquiries = await db.quote_requests.count_documents({**scope, "status": {"$in": ["new", "open", None]}}) if "quote_requests" in await db.list_collection_names() else 0
    # v3: discontinued-service bookings still outstanding, verified badges without approved documents,
    # assignments flagged for dispatch review (driver suspended), payouts awaiting approval / held.
    disc = await db.bookings.find({**scope, "category": {"$in": sorted(services.DISCONTINUED_CATEGORIES)}, "status": {"$nin": ["Cancelled", "Completed"]}, "date": {"$gte": today}},
                                  {"_id": 0, "id": 1, "package": 1, "date": 1, "customerName": 1, "status": 1, "category": 1}).sort("date", 1).to_list(100)
    verified = await db.drivers.find({**scope, "status": "verified"}, {"_id": 0, "id": 1, "name": 1, "documents": 1, "verificationException": 1, "status": 1}).to_list(500)
    badge_issues = [{"id": d["id"], "name": d.get("name"), "missing": verification.summary(d)["blockers"]} for d in verified if not verification.summary(d)["badgeConsistent"]]
    review_jobs = await db.jobs.find({**scope, "dispatchReview": {"$exists": True}, "status": {"$in": ["accepted", "en_route", "loading", "delivered"]}},
                                     {"_id": 0, "id": 1, "jobType": 1, "date": 1, "dispatchReview": 1}).to_list(50)
    review_rounds = await db.courier_rounds.find({**scope, "dispatchReview": {"$exists": True}, "dispatchStage": {"$in": ["driver_accepted", "dispatched"]}},
                                                 {"_id": 0, "id": 1, "partnerRouteId": 1, "deliveryDate": 1, "dispatchReview": 1}).to_list(50)
    payouts_awaiting = await db.jobs.count_documents({**scope, "payoutStatus": "awaiting_approval"})
    payouts_held = await db.jobs.count_documents({**scope, "payoutStatus": "held", "status": "completed"})
    unread = len([a for a in stored if not a.get("read")])
    total = (unread + len(pending_drivers) + len(open_disputes) + len(exceptions) + len(late_rounds) + len(uncovered) + len(incidents)
             + len(disc) + len(badge_issues) + len(review_jobs) + len(review_rounds) + payouts_awaiting + payouts_held)
    return {"today": today, "unreadStored": unread, "total": total, "stored": stored,
            "pendingDrivers": pending_drivers, "openDisputes": open_disputes, "payoutsDue": payouts_due, "refundsDue": refunds_due,
            "payoutsAwaitingApproval": payouts_awaiting, "payoutsHeld": payouts_held,
            "parcelExceptions": exceptions, "lateRounds": late_rounds, "uncoveredRounds": uncovered, "incidents": incidents,
            "pendingEnquiries": enquiries,
            "discontinuedBookings": disc, "verificationIssues": badge_issues,
            "dispatchReviewJobs": review_jobs, "dispatchReviewRounds": review_rounds,
            "websiteSync": {"status": website_sync.state.get("status"), "lastSyncAt": website_sync.state.get("lastSyncAt"),
                            "lastChangedAt": website_sync.state.get("lastChangedAt"), "lastChanges": website_sync.state.get("lastChanges", [])}}


@api_router.post("/admin/alerts/{alert_id}/read")
async def admin_alert_read(alert_id: str, staff=Depends(require_staff)):
    if alert_id == "all":
        await db.alerts.update_many({"read": False}, {"$set": {"read": True, "readBy": staff.get("sub"), "readAt": now_iso()}})
    else:
        res = await db.alerts.update_one({"id": alert_id}, {"$set": {"read": True, "readBy": staff.get("sub"), "readAt": now_iso()}})
        if not res.matched_count:
            raise HTTPException(status_code=404, detail="Alert not found")
    return {"ok": True}


# ---------------- Twilio messaging: admin log, test send, status webhook ----------------
@api_router.get("/admin/messages")
async def admin_messages(status: str = "", channel: str = "", kind: str = "", q: str = "", limit: int = 100, staff=Depends(require_staff)):
    query: Dict[str, Any] = {}
    if status:
        query["status"] = {"$in": status.split(",")}
    if channel:
        query["channel"] = channel
    if kind:
        query["kind"] = {"$in": kind.split(",")}
    if q.strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"to": rx}, {"toRaw": rx}, {"body": rx}, {"ref.id": rx}, {"ref.barcode": rx}]
    docs = await db.sms_messages.find(query, {"_id": 0}).sort("at", -1).to_list(max(1, min(limit, 300)))
    return {"items": docs, "summary": await messaging.status_summary(), "kinds": messaging.KINDS}


class TestMessageInput(BaseModel):
    to: str
    body: str = "Test message from the StreamVans app."
    channel: str = "auto"


@api_router.post("/admin/messages/test")
async def admin_message_test(data: TestMessageInput, staff=Depends(require_staff)):
    if data.channel not in ("auto", "sms", "whatsapp"):
        raise HTTPException(status_code=400, detail="channel must be auto, sms or whatsapp")
    rec = await messaging.send_message(data.to, data.body, "test", data.channel, {"by": staff.get("sub")}, audience="staff")
    if rec["status"] == "skipped":
        raise HTTPException(status_code=400, detail=rec.get("error") or "Message skipped")
    return rec


@api_router.post("/admin/messages/{message_id}/resend")
async def admin_message_resend(message_id: str, staff=Depends(require_staff)):
    m = await db.sms_messages.find_one({"id": message_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Message not found")
    return await messaging.send_message(m.get("toRaw") or m.get("to"), m["body"], m["kind"], "sms" if m.get("channel") == "whatsapp" else "auto",
                                        {**(m.get("ref") or {}), "resendOf": message_id, "by": staff.get("sub")}, audience=m.get("audience", "customer"))


@api_router.post("/webhooks/twilio/status")
async def twilio_status_webhook(request: Request):
    """Twilio delivery status callback (form-encoded). Validates X-Twilio-Signature when possible."""
    form = await request.form()
    data = {k: str(v) for k, v in form.items()}
    try:
        from twilio.request_validator import RequestValidator
        validator = RequestValidator(os.environ.get("TWILIO_AUTH_TOKEN", ""))
        url = f"{PUBLIC_BASE_URL}/api/webhooks/twilio/status"
        sig = request.headers.get("X-Twilio-Signature", "")
        if os.environ.get("TWILIO_AUTH_TOKEN") and not validator.validate(url, data, sig):
            logger.warning("Twilio status callback signature mismatch for %s", data.get("MessageSid"))
            return Response(status_code=403)
    except Exception as e:  # noqa: BLE001
        logger.warning("Twilio signature check skipped: %s", e)
    sid = data.get("MessageSid") or data.get("SmsSid")
    if sid:
        upd = {"status": data.get("MessageStatus") or data.get("SmsStatus"), "statusAt": now_iso()}
        if data.get("ErrorCode"):
            upd["error"] = f"{data.get('ErrorCode')} {data.get('ErrorMessage') or ''}".strip()
        await db.sms_messages.update_one({"sid": sid}, {"$set": upd})
    return Response(status_code=204)


app.include_router(api_router)
app.include_router(push_router)
import courier  # noqa: E402
courier.bind(db=db, require_staff=require_staff, get_current_driver=get_current_driver, notify=notify,
             store_bytes=_store_bytes, decode_data_url=_decode_data_url, get_object=get_object,
             staff_scope=staff_scope, public_base_url=PUBLIC_BASE_URL, send_email=send_plain_email,
             send_message=messaging.send_message, parcel_text=messaging.t_parcel, driver_text=messaging.t_driver)
messaging.bind(db, PUBLIC_BASE_URL)
app.include_router(courier.router)
import depot_staff  # noqa: E402
depot_staff.bind(db=db, require_staff=require_staff, staff_scope=staff_scope)
app.include_router(depot_staff.router)
app.include_router(depot_staff.admin_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


# ================= SEED (dev/demo data) =================
async def seed():
    """Idempotent demo data for local/dev testing of the mobile + web app."""
    try:
        if await db.customers.find_one({"email": "customer@streamvans.com"}):
            return
        logger.info("Seeding StreamVans demo data...")
        await db.customers.insert_one({
            "id": "CUS-DEMO0001", "name": "James Carter", "email": "customer@streamvans.com",
            "phone": "07700900002", "address": "12 Oak Lane, Dundee",
            "password_hash": hash_password("Customer123!"), "createdAt": now_iso(),
        })
        drv_verified = {
            "id": "DRV-DEMO0001", "name": "Mike Driver", "email": "driver@streamvans.com",
            "phone": "07700900003", "password_hash": hash_password("Driver123!"),
            "vehicleType": "Luton Van", "vehicleReg": "SV12 ABC", "vehicleMakeModel": "Ford Transit Luton",
            "businessName": "Mike's Removals", "coverageArea": "Dundee, Edinburgh, Glasgow",
            "yearsExperience": "8", "servicesOffered": "Removals, Logistics", "about": "Experienced mover.",
            "status": "verified", "documents": [], "rating": 4.8, "reviewCount": 12,
            "completedJobs": 24, "totalEarnings": 5400.0, "featured": True, "createdAt": now_iso(),
        }
        drv_pending = {
            "id": "DRV-DEMO0002", "name": "Tom Newman", "email": "tom@streamvans.com",
            "phone": "07700900009", "password_hash": hash_password("Driver123!"),
            "vehicleType": "Transit Van", "vehicleReg": "SV34 XYZ", "vehicleMakeModel": "Mercedes Sprinter",
            "coverageArea": "Perth, Dundee", "yearsExperience": "2", "servicesOffered": "Deliveries",
            "status": "pending", "documents": [], "rating": 0, "reviewCount": 0,
            "completedJobs": 0, "totalEarnings": 0.0, "featured": False, "createdAt": now_iso(),
        }
        await db.drivers.insert_many([drv_verified, drv_pending])
        future = (datetime.now(timezone.utc) + timedelta(days=5)).date().isoformat()
        jobs = [
            {"id": "JOB-DEMO0001", "jobType": "House Removal", "pickupArea": "DD1", "deliveryArea": "EH1",
             "pickupFull": "12 Oak Lane, Dundee DD1 2AB", "deliveryFull": "48 Elm Road, Edinburgh EH1 4DY",
             "date": future, "timePreference": "Morning", "itemDescription": "2-bed flat: sofa, fridge, boxes",
             "accessNotes": "2nd floor, no lift", "budget": "\u00a3250", "customerName": "James Carter",
             "customerEmail": "customer@streamvans.com", "customerPhone": "07700900002",
             "photos": [], "status": "open", "customerToken": "demotoken0001", "siteOrigin": PUBLIC_BASE_URL,
             "bidCount": 0, "paymentStatus": "unpaid", "assignedDriverId": None, "acceptedBidId": None,
             "createdAt": now_iso()},
            {"id": "JOB-DEMO0002", "jobType": "Single Item Delivery", "pickupArea": "DD2", "deliveryArea": "PH1",
             "pickupFull": "IKEA Dundee DD2 4TF", "deliveryFull": "9 Birch Ave, Perth PH1 3AA",
             "date": future, "timePreference": "Afternoon", "itemDescription": "Wardrobe (flat pack)",
             "accessNotes": "", "budget": "\u00a390", "customerName": "James Carter",
             "customerEmail": "customer@streamvans.com", "customerPhone": "07700900002",
             "photos": [], "status": "open", "customerToken": "demotoken0002", "siteOrigin": PUBLIC_BASE_URL,
             "bidCount": 0, "paymentStatus": "unpaid", "assignedDriverId": None, "acceptedBidId": None,
             "createdAt": now_iso()},
        ]
        await db.jobs.insert_many(jobs)
        logger.info("Seed complete.")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Seed skipped: {e}")


async def seed_review_account():
    """Idempotent Apple App Review account (review@streamvans.com / Review123!).

    One login works across all three portals — Customer, Driver (pre-verified,
    can bid) and Staff/Admin — and is pre-loaded with sample data so the
    reviewer never sees empty screens.
    """
    try:
        if await db.customers.find_one({"email": REVIEW_EMAIL}):
            return
        logger.info("Seeding Apple App Review account...")
        now = now_iso()
        pwd = hash_password(REVIEW_PASSWORD)
        await db.customers.insert_one({
            "id": "CUS-REVIEW001", "name": "Apple Review", "email": REVIEW_EMAIL,
            "phone": "07700900100", "address": "1 Review Street, Dundee DD1 1AA",
            "savedAddresses": [
                {"id": "ADR-REVIEW01", "label": "Home", "address": "1 Review Street, Dundee DD1 1AA"},
                {"id": "ADR-REVIEW02", "label": "Office", "address": "22 Castle Terrace, Edinburgh EH1 2EL"},
            ],
            "password_hash": pwd, "createdAt": now,
        })
        await db.drivers.update_one(
            {"email": REVIEW_EMAIL},
            {"$setOnInsert": {
                "id": "DRV-REVIEW001", "name": "Apple Review", "email": REVIEW_EMAIL,
                "phone": "07700900100", "password_hash": pwd,
                "vehicleType": "Luton Van", "vehicleReg": "RV26 IEW", "vehicleMakeModel": "Ford Transit Luton",
                "businessName": "Review Removals", "coverageArea": "Dundee, Edinburgh, Glasgow",
                "yearsExperience": "5", "servicesOffered": "Removals, Logistics",
                "about": "Dedicated App Store review account (driver side).",
                "status": "verified", "documents": [], "rating": 4.9, "reviewCount": 6,
                "completedJobs": 7, "totalEarnings": 1240.0, "featured": False, "createdAt": now,
            }},
            upsert=True,
        )

        # -- Confirmed website-style booking (populates customer "My Bookings") --
        pkg = find_package("Removals", "rem-2man")
        q = compute_quote(pkg, {"hours": 3})
        await db.bookings.insert_one({
            "id": "SV-REVIEW-0001", "createdAt": now, "customerName": "Apple Review",
            "email": REVIEW_EMAIL, "phone": "07700900100", "createdBy": "customer",
            "category": "Removals", "packageId": "rem-2man", "package": pkg["name"],
            "resource": pkg["resource"],
            "date": (datetime.now(timezone.utc) + timedelta(days=7)).date().isoformat(),
            "slot": TIME_SLOTS[0], "pickup": "1 Review Street, Dundee DD1 1AA",
            "dropoff": "22 Castle Terrace, Edinburgh EH1 2EL", "notes": "Sample booking for app review",
            "breakdown": q["breakdown"], "subtotal": q["subtotal"], "vat": q["vat"], "total": q["total"],
            "paymentChoice": "Pay on the day", "paymentStatus": "unpaid", "status": "Confirmed",
        })

        in_4_days = (datetime.now(timezone.utc) + timedelta(days=4)).date().isoformat()
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
        last_week = (datetime.now(timezone.utc) - timedelta(days=7)).date().isoformat()
        base = {"photos": [], "siteOrigin": PUBLIC_BASE_URL, "customerName": "Apple Review",
                "customerEmail": REVIEW_EMAIL, "customerPhone": "07700900100", "createdAt": now}

        # -- 1) Open marketplace job posted by the review customer, with a live bid to accept --
        job_open = {
            **base, "id": "JOB-REVIEW001", "jobType": "House Removal", "pickupArea": "DD1",
            "deliveryArea": "EH1", "pickupFull": "1 Review Street, Dundee DD1 1AA",
            "deliveryFull": "22 Castle Terrace, Edinburgh EH1 2EL", "date": in_4_days,
            "timePreference": "Morning", "itemDescription": "1-bed flat: bed, sofa, 10 boxes",
            "accessNotes": "Ground floor both ends", "budget": "\u00a3230", "status": "open",
            "customerToken": "reviewtoken0001", "bidCount": 0, "paymentStatus": "unpaid",
            "assignedDriverId": None, "acceptedBidId": None,
        }
        mike = await db.drivers.find_one({"email": "driver@streamvans.com"})
        if mike:
            await db.bids.insert_one({
                "id": "BID-REVIEW001", "jobId": "JOB-REVIEW001", "driverId": mike["id"],
                "driverName": mike.get("name"), "amount": 220.0,
                "message": "Happy to help \u2014 tail-lift Luton, blankets and straps included.",
                "etaText": "Arrive 9am", "status": "submitted", "createdAt": now,
            })
            job_open["bidCount"] = 1

        # -- 2) Paid escrow job assigned to the review driver (live status flow: en_route -> delivered) --
        job_active = {
            **base, "id": "JOB-REVIEW002", "jobType": "Single Item Delivery", "pickupArea": "DD2",
            "deliveryArea": "DD1", "pickupFull": "Unit 4, Kings Cross Rd, Dundee DD2 3PT",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": tomorrow,
            "timePreference": "Afternoon", "itemDescription": "3-seater sofa",
            "accessNotes": "", "budget": "\u00a3150", "status": "accepted",
            "customerToken": "reviewtoken0002", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "held", "payoutStatus": "held", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW002", "acceptedAmount": 150.0,
            "commission": round(150.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(150.0 * (1 - COMMISSION_RATE), 2), "paidAt": now,
        }
        await db.bids.insert_one({
            "id": "BID-REVIEW002", "jobId": "JOB-REVIEW002", "driverId": "DRV-REVIEW001",
            "driverName": "Apple Review", "amount": 150.0, "message": "Can collect tomorrow afternoon.",
            "etaText": "2pm pickup", "status": "accepted", "createdAt": now,
        })

        # -- 3) Completed job in the review driver's history --
        job_done = {
            **base, "id": "JOB-REVIEW003", "jobType": "Furniture Delivery", "pickupArea": "PH1",
            "deliveryArea": "DD1", "pickupFull": "5 Mill Street, Perth PH1 5HZ",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": last_week,
            "timePreference": "Morning", "itemDescription": "Dining table + 4 chairs",
            "accessNotes": "", "budget": "\u00a390", "status": "completed",
            "customerToken": "reviewtoken0003", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "held", "payoutStatus": "due", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW003", "acceptedAmount": 90.0,
            "commission": round(90.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(90.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": now, "completedAt": now,
        }
        await db.bids.insert_one({
            "id": "BID-REVIEW003", "jobId": "JOB-REVIEW003", "driverId": "DRV-REVIEW001",
            "driverName": "Apple Review", "amount": 90.0, "message": "Done many Perth-Dundee runs.",
            "etaText": "Morning slot", "status": "accepted", "createdAt": now,
        })
        # -- Rated history jobs (drive the driver stats/rating trend demo) --
        month_ago = (datetime.now(timezone.utc) - timedelta(days=32)).isoformat()
        two_months = (datetime.now(timezone.utc) - timedelta(days=61)).isoformat()
        job_hist1 = {
            **base, "id": "JOB-REVIEW004", "jobType": "Flat Removal", "pickupArea": "DD4",
            "deliveryArea": "DD1", "pickupFull": "8 Pitkerro Rd, Dundee DD4 8ES",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": month_ago[:10],
            "timePreference": "Morning", "itemDescription": "Studio flat contents",
            "accessNotes": "", "budget": "\u00a3120", "status": "completed",
            "customerToken": "reviewtoken0004", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "released", "payoutStatus": "paid", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW005", "acceptedAmount": 120.0,
            "commission": round(120.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(120.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": month_ago, "completedAt": month_ago,
            "reviewed": True, "rating": 5, "review": "Brilliant — quick and careful.", "reviewedAt": month_ago,
        }
        job_hist2 = {
            **base, "id": "JOB-REVIEW005", "jobType": "Appliance Delivery", "pickupArea": "DD2",
            "deliveryArea": "PH2", "pickupFull": "Unit 2, Camperdown Rd, Dundee DD2 3AA",
            "deliveryFull": "14 South St, Perth PH2 8PG", "date": two_months[:10],
            "timePreference": "Afternoon", "itemDescription": "Washing machine + dryer",
            "accessNotes": "", "budget": "\u00a380", "status": "completed",
            "customerToken": "reviewtoken0005", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "released", "payoutStatus": "paid", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW006", "acceptedAmount": 80.0,
            "commission": round(80.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(80.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": two_months, "completedAt": two_months,
            "reviewed": True, "rating": 4, "review": "Good service, slightly late.", "reviewedAt": two_months,
        }
        await db.bids.insert_many([
            {"id": "BID-REVIEW005", "jobId": "JOB-REVIEW004", "driverId": "DRV-REVIEW001",
             "driverName": "Apple Review", "amount": 120.0, "message": "Can do the morning slot.",
             "etaText": "9am", "status": "accepted", "createdAt": month_ago},
            {"id": "BID-REVIEW006", "jobId": "JOB-REVIEW005", "driverId": "DRV-REVIEW001",
             "driverName": "Apple Review", "amount": 80.0, "message": "Two-man lift available.",
             "etaText": "Afternoon", "status": "accepted", "createdAt": two_months},
        ])
        await db.jobs.insert_many([job_open, job_active, job_done, job_hist1, job_hist2])

        # -- 4) Review driver has a pending bid on an open demo job (populates "My Bids") --
        demo = await db.jobs.find_one({"id": "JOB-DEMO0001", "status": "open"})
        if demo and not await db.bids.find_one({"jobId": "JOB-DEMO0001", "driverId": "DRV-REVIEW001"}):
            await db.bids.insert_one({
                "id": "BID-REVIEW004", "jobId": "JOB-DEMO0001", "driverId": "DRV-REVIEW001",
                "driverName": "Apple Review", "amount": 240.0,
                "message": "Luton with tail lift, 2-man crew available.",
                "etaText": "Flexible on time", "status": "submitted", "createdAt": now,
            })
            await db.jobs.update_one({"id": "JOB-DEMO0001"}, {"$inc": {"bidCount": 1}})
        logger.info("App Review account seeded.")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Review-account seed skipped: {e}")


# ================= DAY-BEFORE BOOKING REMINDERS =================
async def _send_day_before_reminders():
    """Email customers whose confirmed booking / booked job is tomorrow.
    Idempotent: each record is atomically claimed via reminderSent."""
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
    async for b in db.bookings.find({"date": tomorrow, "reminderSent": {"$ne": True},
                                     "status": {"$nin": ["Cancelled", "Completed"]}}):
        claimed = await db.bookings.update_one(
            {"id": b["id"], "reminderSent": {"$ne": True}},
            {"$set": {"reminderSent": True, "reminderSentAt": now_iso()}})
        if claimed.modified_count != 1:
            continue
        try:
            if b.get("email"):
                await asyncio.to_thread(send_booking_reminder, clean(b))
            logger.info("Booking reminder sent: %s", b["id"])
        except Exception as e:  # noqa: BLE001
            logger.warning("booking reminder failed %s: %s", b["id"], e)
        await messaging.send_message(b.get("phone"), messaging.t_booking("reminder", b), "booking_reminder", "auto", {"id": b["id"], "type": "booking"})
    async for j in db.jobs.find({"date": tomorrow, "reminderSent": {"$ne": True},
                                 "status": {"$in": ["accepted", "en_route"]}}):
        claimed = await db.jobs.update_one(
            {"id": j["id"], "reminderSent": {"$ne": True}},
            {"$set": {"reminderSent": True, "reminderSentAt": now_iso()}})
        if claimed.modified_count != 1:
            continue
        try:
            if j.get("customerEmail"):
                await asyncio.to_thread(send_job_reminder, clean(j), _manage_url(j))
            logger.info("Job reminder sent: %s", j["id"])
        except Exception as e:  # noqa: BLE001
            logger.warning("job reminder failed %s: %s", j["id"], e)
        await messaging.send_message(j.get("customerPhone"), messaging.t_job("reminder", j), "job_reminder", "auto", {"id": j["id"], "type": "job"})


async def _tag_demo_rows():
    """Idempotent: mark seeded demo + Apple-review rows demo=True so real users never see them."""
    rx = {"$regex": DEMO_ID_RE.pattern}
    emails = {"$in": sorted(DEMO_EMAILS)}
    demo_driver_ids = [d["id"] for d in await db.drivers.find({"id": rx}, {"_id": 0, "id": 1}).to_list(50)]
    await db.customers.update_many({"id": rx, "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.drivers.update_many({"id": rx, "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.jobs.update_many({"$or": [{"id": rx}, {"customerEmail": emails}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.bids.update_many({"$or": [{"id": rx}, {"driverId": {"$in": demo_driver_ids}}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.bookings.update_many({"$or": [{"id": rx}, {"email": emails}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    # Keep the sample open jobs bookable: roll expired demo dates forward so the review driver feed never looks empty.
    today = datetime.now(timezone.utc).date()
    await db.jobs.update_many({"demo": True, "status": "open", "date": {"$lt": today.isoformat()}},
                              {"$set": {"date": (today + timedelta(days=7)).isoformat()}})


async def _reminder_loop():
    while True:
        try:
            await _send_day_before_reminders()
        except Exception as e:  # noqa: BLE001
            logger.warning("reminder loop error: %s", e)
        await asyncio.sleep(3600)  # hourly


async def _backfill_verification():
    """Legacy data honesty: demo/review drivers seeded as 'verified' with no documents get an explicit
    recorded exception (so the badge is consistent); real verified drivers without approved documents
    stay verified but surface in Alerts → 'Verification issues' for staff to review."""
    async for d in db.drivers.find({"status": "verified"}, {"id": 1, "documents": 1, "verificationException": 1, "demo": 1, "email": 1}):
        if d.get("verificationException"):
            continue
        if verification.summary(d)["allApproved"]:
            continue
        if d.get("demo") or (d.get("email") or "").lower() in DEMO_EMAILS:
            await db.drivers.update_one({"id": d["id"]}, {"$set": {"verificationException": {
                "by": "system", "at": now_iso(), "reason": "Demonstration / App Review account — not a real verification",
                "missing": verification.summary(d)["blockers"]}}})


@app.on_event("startup")
async def on_startup():
    try:
        import stripe as _stripe
        _stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or STRIPE_API_KEY
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:  # noqa: BLE001
        logger.error(f"Storage init failed: {e}")
    try:
        await db.drivers.create_index("email", unique=True)
        await db.customers.create_index("email", unique=True)
        await db.files.create_index("id")
        await db.jobs.create_index("status")
        await seed()
        await seed_review_account()
        await _tag_demo_rows()
        await _backfill_verification()
        await courier.seed_demo()
        await depot_staff.seed_demo()
        asyncio.create_task(_reminder_loop())
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Index creation skipped: {e}")
    # Keep services/prices/time slots identical to the live website.
    try:
        await website_sync.load_cached(db)
        await website_sync.load_cached_content(db)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Website config cache load skipped: {e}")
    asyncio.create_task(website_sync.sync_loop(db))


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
