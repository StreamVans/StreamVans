from fastapi import FastAPI, APIRouter, Depends, HTTPException, Header, status
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import random
from pathlib import Path
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone, timedelta
from enum import Enum

import jwt
from jwt import InvalidTokenError
from pwdlib import PasswordHash

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# ----------------------------------------------------------------------------
# Config / DB
# ----------------------------------------------------------------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

SECRET_KEY = os.environ.get('SECRET_KEY', 'streamvans-dev-secret-change-me')
ALGORITHM = 'HS256'
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

pwd_hash = PasswordHash.recommended()

app = FastAPI(title="StreamVans API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("streamvans")

# ----------------------------------------------------------------------------
# Business config (aligned with streamvans.com)
# ----------------------------------------------------------------------------
SERVICE_BASE = {
    "removals": 70, "single_item": 30, "logistics": 45,
    "vehicle_transport": 90, "van_hire": 50, "driving_school": 40,
}
VEHICLE_MULT = {
    "small_car": 1.0, "transit": 1.2, "luton": 1.5, "transporter": 1.6,
}
VAT_RATE = 0.20
DEPOSIT_RATE = 0.30
COMMISSION_RATE = 0.05

DOC_TYPES = [
    "licence", "insurance", "goods_in_transit",
    "public_liability", "mot", "v5", "vehicle_photo",
]

TIMELINE = ["pending", "quoted", "deposit_paid", "assigned", "en_route", "completed"]


class Role(str, Enum):
    customer = "customer"
    driver = "driver"
    staff = "staff"


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def make_reference() -> str:
    d = datetime.now(timezone.utc).strftime("%Y%m%d")
    return f"SV-{d}-{random.randint(100, 999)}"


def estimate_distance(pickup: str, dropoff: str) -> float:
    s = f"{pickup}{dropoff}".upper().replace(" ", "")
    if not s:
        return 12.0
    base = sum(ord(c) for c in s)
    return round(5 + (base % 95) + (base % 7) * 0.1, 1)


def compute_quote(service: str, distance: float, helpers: int, item_count: int, vehicle: str) -> Dict[str, Any]:
    base = SERVICE_BASE.get(service, 45)
    dist_cost = round(distance * 1.2, 2)
    helper_cost = helpers * 20
    item_cost = item_count * 2
    mult = VEHICLE_MULT.get(vehicle, 1.0)
    subtotal = round((base + dist_cost + helper_cost + item_cost) * mult, 2)
    vat = round(subtotal * VAT_RATE, 2)
    total = round(subtotal + vat, 2)
    deposit = round(total * DEPOSIT_RATE, 2)
    return {
        "distance_km": distance,
        "subtotal": subtotal,
        "vat": vat,
        "total": total,
        "quote_amount": total,
        "deposit_amount": deposit,
        "balance_due": round(total - deposit, 2),
        "commission": round(total * COMMISSION_RATE, 2),
        "breakdown": {
            "base": base, "distance_cost": dist_cost,
            "helpers_cost": helper_cost, "items_cost": item_cost,
            "vehicle_multiplier": mult,
        },
    }


def create_access_token(user_id: str, role: str) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": user_id, "role": role, "exp": exp}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


async def get_current_user(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    cred_err = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not validate credentials")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise cred_err
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise cred_err
    except InvalidTokenError:
        raise cred_err
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not user:
        raise cred_err
    return user


def require_roles(*roles: str):
    async def checker(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        return user
    return checker


def public_booking(b: Dict[str, Any], viewer_role: str = "customer") -> Dict[str, Any]:
    """Hide cross-party contact details until deposit is paid & booking confirmed."""
    b = dict(b)
    if viewer_role != "staff" and not b.get("deposit_paid"):
        b["driver_phone"] = None
        b["driver_email"] = None
        if viewer_role == "driver":
            b["customer_phone"] = None
            b["customer_email"] = None
            b["customer_name"] = (b.get("customer_name") or "Customer").split(" ")[0]
    return b


# ----------------------------------------------------------------------------
# Models
# ----------------------------------------------------------------------------
class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    role: Role = Role.customer
    phone: Optional[str] = None
    address: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class QuoteIn(BaseModel):
    service: str
    pickup_postcode: str = ""
    dropoff_postcode: str = ""
    helpers: int = 0
    item_count: int = 1
    vehicle_type: str = "transit"


class BookingIn(BaseModel):
    service: str
    pickup: str
    pickup_postcode: str = ""
    dropoff: str
    dropoff_postcode: str = ""
    date: str
    time_slot: str
    items: str = ""
    item_count: int = 1
    helpers: int = 0
    vehicle_type: str = "transit"
    photos: List[str] = []


class JobPostIn(BookingIn):
    budget: float = 0


class BidIn(BaseModel):
    amount: float
    message: str = ""


class DocumentIn(BaseModel):
    type: str
    image: str
    note: Optional[str] = None


class AvailabilityIn(BaseModel):
    days: List[str] = []
    times: List[str] = []
    areas: List[str] = []
    vehicle_type: Optional[str] = None


class DvlaIn(BaseModel):
    dvla_code: str


class ReviewIn(BaseModel):
    rating: int
    comment: str = ""


class CompleteIn(BaseModel):
    before_photos: List[str] = []
    after_photos: List[str] = []
    signature_name: str = ""


class VerifyIn(BaseModel):
    decision: str
    documents: Optional[Dict[str, str]] = None
    note: Optional[str] = None


class AssignIn(BaseModel):
    driver_id: str


class SupportIn(BaseModel):
    channel: str = "whatsapp"
    content: str
    booking_id: Optional[str] = None


# ----------------------------------------------------------------------------
# Auth
# ----------------------------------------------------------------------------
@api.post("/auth/register")
async def register(payload: RegisterIn):
    if payload.role == Role.staff:
        raise HTTPException(400, "Staff accounts are created internally")
    existing = await db.users.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(409, "Email already registered")
    uid = new_id()
    doc = {
        "id": uid, "name": payload.name, "email": payload.email.lower(),
        "password_hash": pwd_hash.hash(payload.password), "role": payload.role.value,
        "phone": payload.phone, "address": payload.address, "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    doc.pop("_id", None)
    if payload.role == Role.driver:
        await db.driver_profiles.insert_one({
            "id": uid, "user_id": uid, "name": payload.name,
            "email": payload.email.lower(), "phone": payload.phone, "status": "pending",
            "documents": {dt: None for dt in DOC_TYPES}, "dvla_code": None,
            "availability": {"days": [], "times": [], "areas": []},
            "vehicle_type": None, "rating": 0, "completed_jobs": 0,
            "total_earnings": 0.0, "created_at": now_iso(),
        })
    token = create_access_token(uid, payload.role.value)
    user = {k: v for k, v in doc.items() if k != "password_hash"}
    return {"access_token": token, "user": user}


@api.post("/auth/login")
async def login(payload: LoginIn):
    user = await db.users.find_one({"email": payload.email.lower()})
    if not user:
        pwd_hash.verify(payload.password, pwd_hash.hash("dummy-password"))
        raise HTTPException(401, "Incorrect email or password")
    if not pwd_hash.verify(payload.password, user["password_hash"]):
        raise HTTPException(401, "Incorrect email or password")
    token = create_access_token(user["id"], user["role"])
    safe = {k: v for k, v in user.items() if k not in ("password_hash", "_id")}
    return {"access_token": token, "user": safe}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


# ----------------------------------------------------------------------------
# Quote
# ----------------------------------------------------------------------------
@api.post("/quote")
async def quote(payload: QuoteIn):
    distance = estimate_distance(payload.pickup_postcode, payload.dropoff_postcode)
    return compute_quote(payload.service, distance, payload.helpers, payload.item_count, payload.vehicle_type)


# ----------------------------------------------------------------------------
# Messaging / calendar (mocked into admin)
# ----------------------------------------------------------------------------
async def _log_message(channel, content, name, customer_id=None, booking_id=None, direction="outbound"):
    await db.support_messages.insert_one({
        "id": new_id(), "channel": channel, "content": content, "name": name,
        "customer_id": customer_id, "booking_id": booking_id,
        "direction": direction, "read": False, "created_at": now_iso(),
    })


async def _create_calendar_event(booking):
    title = f"{booking['reference']} — {booking['service'].replace('_', ' ').title()} — {booking.get('vehicle_type', '')}"
    await db.calendar_events.insert_one({
        "id": new_id(), "booking_id": booking["id"], "reference": booking["reference"],
        "title": title, "start": f"{booking['date']} {booking['time_slot']}", "end": booking["date"],
        "location": booking["pickup"],
        "description": (
            f"Customer: {booking['customer_name']} ({booking.get('customer_phone', '')}). "
            f"Pickup: {booking['pickup']}. Dropoff: {booking['dropoff']}. "
            f"Items: {booking.get('items', '')}. Deposit paid: £{booking.get('deposit_amount', 0)}. "
            f"Driver: {booking.get('driver_name', 'unassigned')}."
        ),
        "attendees": [booking.get("customer_email"), "info@streamvans.com"],
        "status": booking["status"], "calendar": "info@streamvans.com", "created_at": now_iso(),
    })


# ----------------------------------------------------------------------------
# Customer bookings & marketplace
# ----------------------------------------------------------------------------
def _new_booking_doc(user, payload: BookingIn, kind: str, budget=None):
    distance = estimate_distance(payload.pickup_postcode, payload.dropoff_postcode)
    q = compute_quote(payload.service, distance, payload.helpers, payload.item_count, payload.vehicle_type)
    return {
        "id": new_id(), "type": kind, "reference": make_reference(),
        "customer_id": user["id"], "customer_name": user["name"],
        "customer_phone": user.get("phone"), "customer_email": user["email"],
        **payload.dict(),
        "distance_km": q["distance_km"], "subtotal": q["subtotal"], "vat": q["vat"],
        "total": q["total"], "quote_amount": q["quote_amount"],
        "deposit_amount": q["deposit_amount"], "balance_due": q["balance_due"],
        "commission": q["commission"], "budget": budget,
        "deposit_paid": False, "status": ("open" if kind == "marketplace" else "quoted"),
        "driver_id": None, "driver_name": None, "driver_phone": None, "driver_email": None,
        "before_photos": [], "after_photos": [], "signature_name": None, "pod_at": None,
        "created_at": now_iso(), "updated_at": now_iso(),
    }


@api.post("/bookings")
async def create_booking(payload: BookingIn, user=Depends(require_roles("customer"))):
    doc = _new_booking_doc(user, payload, "direct")
    await db.bookings.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.post("/jobs")
async def post_job(payload: JobPostIn, user=Depends(require_roles("customer"))):
    data = payload.dict()
    budget = data.pop("budget", 0)
    doc = _new_booking_doc(user, BookingIn(**data), "marketplace", budget=budget)
    await db.bookings.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/bookings")
async def list_bookings(user=Depends(get_current_user)):
    if user["role"] == "customer":
        q = {"customer_id": user["id"]}
    elif user["role"] == "driver":
        q = {"driver_id": user["id"]}
    else:
        q = {}
    rows = await db.bookings.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [public_booking(r, user["role"]) for r in rows]


@api.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, user=Depends(get_current_user)):
    b = await db.bookings.find_one({"id": booking_id}, {"_id": 0})
    if not b:
        raise HTTPException(404, "Not found")
    if user["role"] == "customer" and b["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    return public_booking(b, user["role"])


@api.post("/bookings/{booking_id}/deposit")
async def pay_deposit(booking_id: str, user=Depends(require_roles("customer"))):
    b = await db.bookings.find_one({"id": booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    if b["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    new_status = "assigned" if b.get("driver_id") else "deposit_paid"
    await db.bookings.update_one({"id": booking_id}, {"$set": {
        "deposit_paid": True, "status": new_status, "updated_at": now_iso()}})
    await db.payments.insert_one({
        "id": new_id(), "booking_id": booking_id, "reference": b["reference"],
        "customer_name": b["customer_name"], "type": "deposit",
        "amount": b["deposit_amount"], "status": "paid", "created_at": now_iso()})
    b["status"] = new_status
    b["deposit_paid"] = True
    await _create_calendar_event(b)
    await _log_message("email", f"Deposit of £{b['deposit_amount']} received for {b['reference']}. Your booking is confirmed.",
                       b["customer_name"], b["customer_id"], booking_id)
    await _log_message("sms", f"StreamVans: Booking {b['reference']} confirmed. Deposit £{b['deposit_amount']} received.",
                       b["customer_name"], b["customer_id"], booking_id)
    return {"ok": True, "status": new_status, "deposit_amount": b["deposit_amount"]}


@api.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str, user=Depends(get_current_user)):
    b = await db.bookings.find_one({"id": booking_id})
    if not b:
        raise HTTPException(404, "Not found")
    if user["role"] == "customer" and b["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "cancelled", "updated_at": now_iso()}})
    return {"ok": True}


@api.post("/bookings/{booking_id}/review")
async def review(booking_id: str, payload: ReviewIn, user=Depends(require_roles("customer"))):
    b = await db.bookings.find_one({"id": booking_id})
    if not b or b["customer_id"] != user["id"]:
        raise HTTPException(404, "Not found")
    await db.reviews.insert_one({
        "id": new_id(), "booking_id": booking_id, "customer_id": user["id"],
        "customer_name": user["name"], "driver_id": b.get("driver_id"),
        "rating": payload.rating, "comment": payload.comment, "created_at": now_iso()})
    if b.get("driver_id"):
        revs = await db.reviews.find({"driver_id": b["driver_id"]}).to_list(1000)
        avg = round(sum(r["rating"] for r in revs) / len(revs), 1)
        await db.driver_profiles.update_one({"user_id": b["driver_id"]}, {"$set": {"rating": avg}})
    return {"ok": True}


@api.get("/bookings/{booking_id}/bids")
async def list_bids(booking_id: str, user=Depends(get_current_user)):
    rows = await db.bids.find({"job_id": booking_id}, {"_id": 0}).sort("amount", 1).to_list(200)
    return rows


@api.post("/bids/{bid_id}/accept")
async def accept_bid(bid_id: str, user=Depends(require_roles("customer"))):
    bid = await db.bids.find_one({"id": bid_id})
    if not bid:
        raise HTTPException(404, "Bid not found")
    b = await db.bookings.find_one({"id": bid["job_id"]})
    if not b or b["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    driver = await db.users.find_one({"id": bid["driver_id"]}, {"_id": 0})
    deposit = round(bid["amount"] * DEPOSIT_RATE, 2)
    await db.bookings.update_one({"id": b["id"]}, {"$set": {
        "driver_id": bid["driver_id"], "driver_name": bid["driver_name"],
        "driver_phone": driver.get("phone") if driver else None,
        "driver_email": driver.get("email") if driver else None,
        "quote_amount": bid["amount"], "total": bid["amount"], "deposit_amount": deposit,
        "balance_due": round(bid["amount"] - deposit, 2),
        "commission": round(bid["amount"] * COMMISSION_RATE, 2),
        "deposit_paid": True, "status": "assigned", "updated_at": now_iso()}})
    await db.bids.update_one({"id": bid_id}, {"$set": {"status": "accepted"}})
    await db.bids.update_many({"job_id": b["id"], "id": {"$ne": bid_id}}, {"$set": {"status": "rejected"}})
    await db.payments.insert_one({
        "id": new_id(), "booking_id": b["id"], "reference": b["reference"],
        "customer_name": b["customer_name"], "type": "deposit", "amount": deposit,
        "status": "paid", "created_at": now_iso()})
    b.update({"driver_name": bid["driver_name"], "deposit_amount": deposit, "status": "assigned", "deposit_paid": True})
    await _create_calendar_event(b)
    return {"ok": True}


@api.post("/support/message")
async def customer_message(payload: SupportIn, user=Depends(require_roles("customer"))):
    await _log_message(payload.channel, payload.content, user["name"], user["id"], payload.booking_id, "inbound")
    return {"ok": True}


# ----------------------------------------------------------------------------
# Driver
# ----------------------------------------------------------------------------
@api.get("/driver/profile")
async def driver_profile(user=Depends(require_roles("driver"))):
    p = await db.driver_profiles.find_one({"user_id": user["id"]}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Profile not found")
    return p


@api.post("/driver/documents")
async def upload_document(payload: DocumentIn, user=Depends(require_roles("driver"))):
    if payload.type not in DOC_TYPES:
        raise HTTPException(400, "Invalid document type")
    await db.driver_profiles.update_one({"user_id": user["id"]}, {"$set": {
        f"documents.{payload.type}": {
            "status": "pending", "image": payload.image,
            "note": payload.note, "updated_at": now_iso()}}})
    return {"ok": True}


@api.put("/driver/availability")
async def set_availability(payload: AvailabilityIn, user=Depends(require_roles("driver"))):
    upd = {"availability": {"days": payload.days, "times": payload.times, "areas": payload.areas}}
    if payload.vehicle_type:
        upd["vehicle_type"] = payload.vehicle_type
    await db.driver_profiles.update_one({"user_id": user["id"]}, {"$set": upd})
    return {"ok": True}


@api.put("/driver/dvla")
async def set_dvla(payload: DvlaIn, user=Depends(require_roles("driver"))):
    await db.driver_profiles.update_one({"user_id": user["id"]}, {"$set": {"dvla_code": payload.dvla_code}})
    return {"ok": True}


@api.get("/driver/jobs")
async def driver_jobs(user=Depends(require_roles("driver"))):
    p = await db.driver_profiles.find_one({"user_id": user["id"]})
    approved = bool(p and p.get("status") == "approved")
    rows = await db.bookings.find({
        "$or": [
            {"type": "marketplace", "status": "open"},
            {"type": "direct", "status": "deposit_paid", "driver_id": None},
        ]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    my_bids = await db.bids.find({"driver_id": user["id"]}).to_list(500)
    bidded = {b["job_id"] for b in my_bids}
    out = []
    for r in rows:
        r = public_booking(r, "driver")
        r["already_bid"] = r["id"] in bidded
        out.append(r)
    return {"approved": approved, "jobs": out}


@api.post("/jobs/{job_id}/bid")
async def place_bid(job_id: str, payload: BidIn, user=Depends(require_roles("driver"))):
    p = await db.driver_profiles.find_one({"user_id": user["id"]})
    if not p or p.get("status") != "approved":
        raise HTTPException(403, "Driver not approved yet")
    b = await db.bookings.find_one({"id": job_id})
    if not b or b.get("status") != "open":
        raise HTTPException(400, "Job not open for bids")
    if await db.bids.find_one({"job_id": job_id, "driver_id": user["id"]}):
        raise HTTPException(409, "You already bid on this job")
    await db.bids.insert_one({
        "id": new_id(), "job_id": job_id, "driver_id": user["id"], "driver_name": user["name"],
        "driver_rating": p.get("rating", 0), "amount": payload.amount, "message": payload.message,
        "status": "pending", "created_at": now_iso()})
    return {"ok": True}


@api.post("/bookings/{booking_id}/accept")
async def driver_accept(booking_id: str, user=Depends(require_roles("driver"))):
    p = await db.driver_profiles.find_one({"user_id": user["id"]})
    if not p or p.get("status") != "approved":
        raise HTTPException(403, "Driver not approved yet")
    b = await db.bookings.find_one({"id": booking_id})
    if not b or b.get("driver_id"):
        raise HTTPException(400, "Job not available")
    await db.bookings.update_one({"id": booking_id}, {"$set": {
        "driver_id": user["id"], "driver_name": user["name"],
        "driver_phone": user.get("phone"), "driver_email": user["email"],
        "status": "assigned", "updated_at": now_iso()}})
    return {"ok": True}


@api.post("/bookings/{booking_id}/start")
async def driver_start(booking_id: str, user=Depends(require_roles("driver"))):
    b = await db.bookings.find_one({"id": booking_id})
    if not b or b.get("driver_id") != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": "en_route", "updated_at": now_iso()}})
    return {"ok": True}


@api.post("/bookings/{booking_id}/complete")
async def driver_complete(booking_id: str, payload: CompleteIn, user=Depends(require_roles("driver"))):
    b = await db.bookings.find_one({"id": booking_id})
    if not b or b.get("driver_id") != user["id"]:
        raise HTTPException(403, "Forbidden")
    await db.bookings.update_one({"id": booking_id}, {"$set": {
        "status": "completed", "before_photos": payload.before_photos,
        "after_photos": payload.after_photos, "signature_name": payload.signature_name,
        "pod_at": now_iso(), "updated_at": now_iso()}})
    payout = round(b["quote_amount"] * (1 - COMMISSION_RATE), 2)
    await db.payments.insert_one({
        "id": new_id(), "booking_id": booking_id, "reference": b["reference"],
        "customer_name": b["customer_name"], "type": "payout", "amount": payout,
        "status": "pending", "created_at": now_iso()})
    await db.driver_profiles.update_one({"user_id": user["id"]}, {"$inc": {"completed_jobs": 1, "total_earnings": payout}})
    return {"ok": True, "payout": payout}


@api.get("/driver/earnings")
async def driver_earnings(user=Depends(require_roles("driver"))):
    completed = await db.bookings.find({"driver_id": user["id"], "status": "completed"}, {"_id": 0}).to_list(500)
    gross = round(sum(c["quote_amount"] for c in completed), 2)
    commission = round(gross * COMMISSION_RATE, 2)
    payouts = await db.payments.find({"type": "payout", "booking_id": {"$in": [c["id"] for c in completed]}}).to_list(500)
    payout_due = round(sum(p["amount"] for p in payouts if p["status"] == "pending"), 2)
    return {
        "completed_jobs": len(completed), "gross_pay": gross, "commission": commission,
        "net": round(gross - commission, 2), "payout_due": payout_due, "recent": completed[:10]}


# ----------------------------------------------------------------------------
# Staff / Admin
# ----------------------------------------------------------------------------
@api.get("/admin/dashboard")
async def admin_dashboard(user=Depends(require_roles("staff"))):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    all_b = await db.bookings.find({}, {"_id": 0}).to_list(1000)
    payments = await db.payments.find({"status": "paid"}, {"_id": 0}).to_list(2000)
    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    return {
        "today_jobs": len([b for b in all_b if b.get("date") == today]),
        "pending_quotes": len([b for b in all_b if b["status"] in ("quoted", "open")]),
        "unpaid_deposits": len([b for b in all_b if not b.get("deposit_paid") and b["status"] != "cancelled"]),
        "active_jobs": len([b for b in all_b if b["status"] in ("assigned", "en_route")]),
        "revenue_week": round(sum(p["amount"] for p in payments if p["created_at"] >= week_ago and p["type"] in ("deposit", "balance")), 2),
        "pending_drivers": await db.driver_profiles.count_documents({"status": "pending"}),
        "approved_drivers": await db.driver_profiles.count_documents({"status": "approved"}),
        "total_bookings": len(all_b),
        "urgent": [b for b in all_b if b["status"] in ("open", "deposit_paid") and not b.get("driver_id")][:6],
    }


@api.get("/admin/bookings")
async def admin_bookings(user=Depends(require_roles("staff"))):
    return await db.bookings.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)


@api.post("/admin/bookings/{booking_id}/assign")
async def admin_assign(booking_id: str, payload: AssignIn, user=Depends(require_roles("staff"))):
    driver = await db.users.find_one({"id": payload.driver_id})
    if not driver:
        raise HTTPException(404, "Driver not found")
    b = await db.bookings.find_one({"id": booking_id})
    if not b:
        raise HTTPException(404, "Booking not found")
    new_status = "assigned" if b.get("deposit_paid") else b["status"]
    await db.bookings.update_one({"id": booking_id}, {"$set": {
        "driver_id": driver["id"], "driver_name": driver["name"],
        "driver_phone": driver.get("phone"), "driver_email": driver["email"],
        "status": new_status, "updated_at": now_iso()}})
    return {"ok": True}


@api.post("/admin/bookings/{booking_id}/status")
async def admin_set_status(booking_id: str, body: Dict[str, str], user=Depends(require_roles("staff"))):
    status_val = body.get("status")
    allowed = {"pending", "quoted", "open", "deposit_paid", "assigned", "en_route", "completed", "cancelled"}
    if status_val not in allowed:
        raise HTTPException(400, "Invalid status")
    await db.bookings.update_one({"id": booking_id}, {"$set": {"status": status_val, "updated_at": now_iso()}})
    return {"ok": True}


@api.get("/admin/drivers")
async def admin_drivers(user=Depends(require_roles("staff"))):
    return await db.driver_profiles.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/admin/drivers/{driver_id}/verify")
async def admin_verify(driver_id: str, payload: VerifyIn, user=Depends(require_roles("staff"))):
    profile = await db.driver_profiles.find_one({"user_id": driver_id})
    if not profile:
        raise HTTPException(404, "Driver not found")
    upd: Dict[str, Any] = {"status": payload.decision}
    if payload.documents:
        # Rebuild the whole documents map to avoid dotted-path conflicts when a
        # slot is still null (e.g. never uploaded).
        docs = dict(profile.get("documents") or {})
        for dt, st in payload.documents.items():
            existing = docs.get(dt)
            existing = dict(existing) if isinstance(existing, dict) else {"image": None, "note": None}
            existing["status"] = st
            existing["updated_at"] = now_iso()
            docs[dt] = existing
        upd["documents"] = docs
    await db.driver_profiles.update_one({"user_id": driver_id}, {"$set": upd})
    return {"ok": True}


@api.get("/admin/payments")
async def admin_payments(user=Depends(require_roles("staff"))):
    rows = await db.payments.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    summary = {
        "deposits": round(sum(r["amount"] for r in rows if r["type"] == "deposit" and r["status"] == "paid"), 2),
        "payouts_due": round(sum(r["amount"] for r in rows if r["type"] == "payout" and r["status"] == "pending"), 2),
        "payouts_paid": round(sum(r["amount"] for r in rows if r["type"] == "payout" and r["status"] == "paid"), 2),
    }
    return {"payments": rows, "summary": summary}


@api.post("/admin/payments/{payment_id}/payout")
async def mark_payout(payment_id: str, user=Depends(require_roles("staff"))):
    await db.payments.update_one({"id": payment_id}, {"$set": {"status": "paid"}})
    return {"ok": True}


@api.get("/admin/support")
async def admin_support(user=Depends(require_roles("staff"))):
    return await db.support_messages.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.post("/admin/support/reply")
async def admin_reply(payload: SupportIn, user=Depends(require_roles("staff"))):
    await _log_message(payload.channel, payload.content, user["name"], booking_id=payload.booking_id, direction="outbound")
    return {"ok": True}


@api.get("/admin/calendar")
async def admin_calendar(user=Depends(require_roles("staff"))):
    return await db.calendar_events.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api.get("/admin/reports")
async def admin_reports(user=Depends(require_roles("staff"))):
    bookings = await db.bookings.find({}, {"_id": 0}).to_list(1000)
    completed = [b for b in bookings if b["status"] == "completed"]
    cancelled = [b for b in bookings if b["status"] == "cancelled"]
    per_vehicle: Dict[str, int] = {}
    for b in completed:
        v = b.get("vehicle_type", "unknown")
        per_vehicle[v] = per_vehicle.get(v, 0) + 1
    drivers = await db.driver_profiles.find({}, {"_id": 0}).to_list(500)
    driver_perf = sorted(
        [{"name": d["name"], "completed_jobs": d.get("completed_jobs", 0),
          "rating": d.get("rating", 0), "earnings": round(d.get("total_earnings", 0), 2)} for d in drivers],
        key=lambda x: x["completed_jobs"], reverse=True)
    return {
        "revenue_total": round(sum(b["quote_amount"] for b in completed), 2),
        "completed": len(completed), "cancelled": len(cancelled),
        "jobs_per_vehicle": per_vehicle, "driver_performance": driver_perf}


# ----------------------------------------------------------------------------
# Seed
# ----------------------------------------------------------------------------
async def seed():
    if await db.users.find_one({"email": "admin@streamvans.com"}):
        return
    logger.info("Seeding StreamVans demo data...")
    passwords = {
        "admin@streamvans.com": "Admin123!", "customer@streamvans.com": "Customer123!",
        "driver@streamvans.com": "Driver123!", "tom@streamvans.com": "Driver123!"}

    def mk_user(name, email, role, phone, address=None):
        return {"id": new_id(), "name": name, "email": email,
                "password_hash": pwd_hash.hash(passwords[email]), "role": role,
                "phone": phone, "address": address, "created_at": now_iso()}

    admin = mk_user("Sarah Admin", "admin@streamvans.com", "staff", "01382699500")
    customer = mk_user("James Carter", "customer@streamvans.com", "customer", "+447700900002", "12 Oak Lane, Dundee")
    driver = mk_user("Mike Driver", "driver@streamvans.com", "driver", "+447700900003")
    tom = mk_user("Tom Newman", "tom@streamvans.com", "driver", "+447700900009")
    await db.users.insert_many([admin, customer, driver, tom])

    await db.driver_profiles.insert_one({
        "id": driver["id"], "user_id": driver["id"], "name": driver["name"], "email": driver["email"],
        "phone": driver["phone"], "status": "approved",
        "documents": {dt: {"status": "approved", "image": None, "note": None, "updated_at": now_iso()} for dt in DOC_TYPES},
        "dvla_code": "Ab3 9xY zK7",
        "availability": {"days": ["Mon", "Tue", "Wed", "Thu", "Fri"], "times": ["AM", "PM"], "areas": ["Dundee", "Edinburgh", "Glasgow"]},
        "vehicle_type": "luton", "rating": 4.8, "completed_jobs": 0, "total_earnings": 0.0, "created_at": now_iso()})
    await db.driver_profiles.insert_one({
        "id": tom["id"], "user_id": tom["id"], "name": tom["name"], "email": tom["email"],
        "phone": tom["phone"], "status": "pending",
        "documents": {dt: ({"status": "pending", "image": None, "note": None, "updated_at": now_iso()} if dt in ("licence", "insurance") else None) for dt in DOC_TYPES},
        "dvla_code": "Pq1 2rS tU4",
        "availability": {"days": ["Sat", "Sun"], "times": ["AM"], "areas": ["Perth"]},
        "vehicle_type": "transit", "rating": 0, "completed_jobs": 0, "total_earnings": 0.0, "created_at": now_iso()})

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    def mk_booking(kind, service, pickup, pp, dropoff, dp, time_slot, items, item_count, helpers, vehicle, status, deposit_paid=False, budget=None):
        dist = estimate_distance(pp, dp)
        q = compute_quote(service, dist, helpers, item_count, vehicle)
        return {"id": new_id(), "type": kind, "reference": make_reference(),
                "customer_id": customer["id"], "customer_name": customer["name"],
                "customer_phone": customer["phone"], "customer_email": customer["email"],
                "service": service, "pickup": pickup, "pickup_postcode": pp, "dropoff": dropoff,
                "dropoff_postcode": dp, "date": today, "time_slot": time_slot, "items": items,
                "item_count": item_count, "helpers": helpers, "vehicle_type": vehicle, "photos": [],
                "distance_km": q["distance_km"], "subtotal": q["subtotal"], "vat": q["vat"], "total": q["total"],
                "quote_amount": q["quote_amount"], "deposit_amount": q["deposit_amount"],
                "balance_due": q["balance_due"], "commission": q["commission"], "budget": budget,
                "deposit_paid": deposit_paid, "status": status,
                "driver_id": None, "driver_name": None, "driver_phone": None, "driver_email": None,
                "before_photos": [], "after_photos": [], "signature_name": None, "pod_at": None,
                "created_at": now_iso(), "updated_at": now_iso()}

    b1 = mk_booking("direct", "removals", "12 Oak Lane, Dundee", "DD1 2AB", "48 Elm Road, Edinburgh", "EH1 4DY",
                    "10:00", "2-bed flat: sofa, fridge, boxes", 20, 2, "luton", "quoted")
    b2 = mk_booking("marketplace", "vehicle_transport", "Liverpool Docks", "L3 1AB", "London Bridge", "SE1 9GF",
                    "14:00", "BMW 3 Series, non-runner", 1, 0, "transporter", "open", budget=300)
    b3 = mk_booking("direct", "single_item", "IKEA Dundee", "DD2 4TF", "9 Birch Ave, Perth", "PH1 3AA",
                    "16:00", "Wardrobe (flat pack)", 1, 1, "transit", "deposit_paid", deposit_paid=True)
    await db.bookings.insert_many([b1, b2, b3])

    await db.support_messages.insert_many([
        {"id": new_id(), "channel": "whatsapp", "content": "Hello StreamVans, can I get an urgent quote for a piano move from Dundee to Perth?",
         "name": customer["name"], "customer_id": customer["id"], "booking_id": None, "direction": "inbound", "read": False, "created_at": now_iso()},
        {"id": new_id(), "channel": "email", "content": f"Deposit received for {b3['reference']}. Thank you!",
         "name": customer["name"], "customer_id": customer["id"], "booking_id": b3["id"], "direction": "outbound", "read": True, "created_at": now_iso()}])
    logger.info("Seed complete.")


@app.on_event("startup")
async def on_startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("id")
        await db.bookings.create_index("id")
        await seed()
    except Exception as e:
        logger.error(f"Startup error: {e}")


@api.get("/")
async def root():
    return {"message": "StreamVans API", "status": "ok"}


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
