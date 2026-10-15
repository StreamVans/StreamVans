"""StreamVans — Parcel Receiving Staff (restricted depot role).

Warehouse staff scan incoming parcels and record their receipt at ONE assigned depot. They see only
what receiving needs (reference, partner, batch, postcode, sorting bay, receiving status) — no money,
drivers, customers, bids or other depots. Every receipt records parcel, staff member, depot and time.

Server-side enforcement: a `depot_staff` JWT is accepted ONLY by `require_depot_staff` (this module).
`require_staff` / `get_current_driver` / `get_current_customer` in server.py each check for their own
exact role, so this token is rejected everywhere else. Accounts are created by admins only.

Mounted by server.py via bind(...) so it can share the DB, admin auth and the courier helpers.
"""
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field

import courier
from auth import JWT_ALGO, JWT_SECRET, hash_password, verify_password

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/depot")          # receiving-staff endpoints
admin_router = APIRouter(prefix="/api/admin")    # account management + receiving log (admins only)
security = HTTPBearer(auto_error=False)
_d: Dict[str, Any] = {}

ROLE = "depot_staff"
TOKEN_HOURS = 12
DEFAULT_TZ = "Europe/London"
EXCEPTION_TYPES = {"damaged": "Damaged parcel", "unreadable_label": "Unreadable label", "discrepancy": "Receiving discrepancy"}
RESULT_LABEL = {"received": "Received", "already_received": "Already received", "unknown": "Unknown barcode",
                "other_depot": "Different depot", "not_receivable": "Not receivable", "queued": "Queued offline",
                "sorted": "Sorted", "received_sorted": "Received & sorted", "already_sorted": "Already sorted", "not_sortable": "Not sortable",
                "exception": "Exception"}
PAST_RECEIVING = ("sorted", "allocated", "out_for_delivery", "delivered", "failed", "returned_to_depot", "returned_to_partner", "damaged", "missing")
DEMO_EMAIL = "depot@streamvans.com"
DEMO_PASSWORD = "Depot123!"
DEMO_BATCH = "BT-REVIEW002"


def bind(**deps):
    _d.update(deps)


def db():
    return _d["db"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def clean(doc: Optional[dict]) -> Optional[dict]:
    if not doc:
        return doc
    doc = dict(doc)
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc


# ---------------- Models ----------------
class LoginInput(BaseModel):
    email: EmailStr
    password: str


class ExceptionInput(BaseModel):
    type: str
    note: str = ""
    photo: Optional[str] = None              # data URL from the camera / system Photo Picker (optional evidence)


class ReceiveInput(BaseModel):
    barcode: str
    clientRef: Optional[str] = None          # offline-queue idempotency key
    exception: Optional[ExceptionInput] = None
    action: str = "receive"                  # receive | sort (sort receives first when needed)


class SyncInput(BaseModel):
    scans: List[ReceiveInput] = []


class ReportInput(BaseModel):
    barcode: str = ""
    type: str
    note: str = ""
    photo: Optional[str] = None


class StaffCreateInput(BaseModel):
    name: str = Field(min_length=2)
    email: EmailStr
    password: str = Field(min_length=8)
    depotId: str


class StaffPatchInput(BaseModel):
    name: Optional[str] = None
    depotId: Optional[str] = None
    status: Optional[str] = None             # active | disabled
    password: Optional[str] = Field(default=None, min_length=8)


class VoidInput(BaseModel):
    reason: str = Field(min_length=3)


# ---------------- Auth ----------------
def create_token(staff: dict) -> str:
    payload = {"sub": staff["id"], "role": ROLE, "depotId": staff.get("depotId"),
               "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def require_depot_staff(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    """Exact-role check + live account status (deactivation takes effect immediately, not at token expiry)."""
    if not creds:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    if payload.get("role") != ROLE:
        raise HTTPException(status_code=403, detail="Forbidden")
    staff = await db().depot_staff.find_one({"id": payload.get("sub"), "role": ROLE})
    if not staff or staff.get("status") != "active":
        raise HTTPException(status_code=401, detail="This account has been disabled. Ask your manager.")
    return clean(staff)


def admin_dep(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    return _d["require_staff"](creds)


# ---------------- Helpers ----------------
async def _depot(depot_id: str) -> dict:
    d = await db().courier_depots.find_one({"id": depot_id}, {"_id": 0})
    return d or {"id": depot_id, "name": "Depot"}


def local_date(depot: dict, at: Optional[datetime] = None) -> str:
    """Depot-local calendar date (daily totals follow the depot, not UTC)."""
    try:
        tz = ZoneInfo(depot.get("timezone") or DEFAULT_TZ)
    except Exception:  # noqa: BLE001
        tz = ZoneInfo(DEFAULT_TZ)
    return (at or datetime.now(timezone.utc)).astimezone(tz).date().isoformat()


def _scope(staff: dict) -> dict:
    """Demo rows are only visible to the seeded demo accounts."""
    return {} if staff.get("demo") else {"demo": {"$ne": True}}


async def _bay_for(p: dict) -> dict:
    """Sorting bay = the delivery area (Courier settings) covering the parcel's outward postcode."""
    zone = await courier._zone_for(p.get("areaCode") or "")
    if zone:
        return {"id": zone.get("id"), "name": zone.get("name") or p.get("areaCode") or "", "postcodes": zone.get("postcodes") or []}
    return {"id": None, "name": p.get("areaCode") or "No area", "postcodes": []}


async def _sorting_bay(p: dict) -> str:
    return p.get("sortingBay") or (await _bay_for(p))["name"]


def _depot_filter(depot_id: str) -> dict:
    """Parcels at this depot (legacy rows without depotId belong to the default depot)."""
    if depot_id == courier.DEFAULT_DEPOT["id"]:
        return {"$or": [{"depotId": depot_id}, {"depotId": {"$in": [None, ""]}}, {"depotId": {"$exists": False}}]}
    return {"depotId": depot_id}


async def parcel_view(p: dict, receipt: Optional[dict] = None) -> dict:
    """Only what receiving/sorting needs — never recipient, phone, email, money, driver or POD."""
    b = await db().courier_batches.find_one({"id": p.get("batchId")}, {"_id": 0, "reference": 1, "deliveryDate": 1})
    return {
        "id": p["id"], "barcode": p["barcode"], "partnerName": p.get("partnerName"),
        "batchReference": (b or {}).get("reference"), "deliveryDate": p.get("deliveryDate") or (b or {}).get("deliveryDate"),
        "postcode": p.get("postcode") or "", "areaCode": p.get("areaCode") or "", "sortingBay": await _sorting_bay(p),
        "status": p.get("status"), "statusLabel": courier.label(p.get("status", "")),
        "receivedAt": (receipt or {}).get("at") or p.get("receivedAt"),
        "receivedBy": (receipt or {}).get("staffName") or ("Depot team" if p.get("receivedAt") else None),
        "sortedAt": p.get("sortedAt"),
        "exception": (receipt or {}).get("exception"),
    }


def receipt_view(r: dict, me: Optional[str] = None) -> dict:
    r = clean(r)
    r["byMe"] = bool(me) and r.get("staffId") == me
    r["resultLabel"] = RESULT_LABEL.get(r.get("result", ""), r.get("result"))
    r["exceptionLabel"] = EXCEPTION_TYPES.get((r.get("exception") or {}).get("type", ""), None)
    return r


async def _find_parcel(code: str, staff: dict) -> Optional[dict]:
    """Newest parcel with this barcode the account may see; prefers one at the staff member's own depot."""
    docs = await db().courier_parcels.find({"barcode": code, **_scope(staff)}).sort([("deliveryDate", -1), ("createdAt", -1)]).to_list(20)
    if not docs:
        return None
    mine = [p for p in docs if (p.get("depotId") or courier.DEFAULT_DEPOT["id"]) == staff["depotId"]]
    pool = mine or docs
    return next((p for p in pool if p.get("status") == "expected"), pool[0])


async def _open_receipt(parcel_id: str) -> Optional[dict]:
    return await db().courier_receipts.find_one({"parcelId": parcel_id, "status": "received"})


async def _record(staff: dict, depot: dict, result: str, barcode: str, parcel: Optional[dict] = None,
                  exception: Optional[dict] = None, client_ref: Optional[str] = None, status: str = "exception") -> dict:
    at = datetime.now(timezone.utc)
    doc = {"id": courier.gen("RCP"), "result": result, "status": status, "barcode": barcode,
           "parcelId": (parcel or {}).get("id"), "batchId": (parcel or {}).get("batchId"), "partnerName": (parcel or {}).get("partnerName"),
           "postcode": (parcel or {}).get("postcode"), "sortingBay": await _sorting_bay(parcel) if parcel else None,
           "depotId": depot["id"], "depotName": depot.get("name"), "staffId": staff["id"], "staffName": staff["name"],
           "at": at.isoformat(), "localDate": local_date(depot, at), "exception": exception, "clientRef": client_ref,
           "corrections": [], "demo": bool(staff.get("demo"))}
    await db().courier_receipts.insert_one(doc)
    return clean(doc)


async def _exception(type_: str, note: str, photo: Optional[str], barcode: str) -> dict:
    """Validated exception payload; the optional photo is stored in object storage (staff-only file) and kept as an id."""
    if type_ not in EXCEPTION_TYPES:
        raise HTTPException(400, "Invalid exception type")
    exc = {"type": type_, "note": (note or "").strip(), "label": EXCEPTION_TYPES[type_]}
    if photo:
        exc["photoId"] = await courier._store_data_url(photo, f"receiving-{barcode or 'no-barcode'}", "receiving-photo", "receiving.jpg")
    return exc


async def _incident(staff: dict, parcel: dict, exc: dict):
    """Surface a receiving exception to admins (Alerts → incidents) WITHOUT changing the parcel's stage."""
    inc = {"id": courier.gen("INC"), "parcelId": parcel["id"], "barcode": parcel["barcode"], "batchId": parcel.get("batchId"),
           "roundId": parcel.get("roundId"), "type": "damaged" if exc["type"] == "damaged" else "other",
           "note": f"[Receiving · {EXCEPTION_TYPES.get(exc['type'], exc['type'])}] {exc.get('note') or ''}".strip(),
           "photo": exc.get("photoId"), "by": f"depot:{staff['name']}", "at": now_iso(), "previousStatus": parcel.get("status"), "status": "open",
           "source": "receiving", "staffId": staff["id"], "depotId": staff["depotId"]}
    await db().courier_incidents.insert_one(inc)
    await courier._event("incident", f"{parcel['barcode']}: receiving exception — {EXCEPTION_TYPES.get(exc['type'], exc['type'])}", f"depot:{staff['name']}", parcel)


async def _receive(staff: dict, data: ReceiveInput) -> dict:
    code = data.barcode.strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    depot = await _depot(staff["depotId"])
    exc = await _exception(data.exception.type, data.exception.note, data.exception.photo, code) if data.exception else None

    # Offline replay: the same client scan must never create a second receipt.
    if data.clientRef:
        dup = await db().courier_receipts.find_one({"clientRef": data.clientRef, "depotId": depot["id"]})
        if dup:
            p = await db().courier_parcels.find_one({"id": dup.get("parcelId")}) if dup.get("parcelId") else None
            return {"result": "already_received" if dup.get("status") == "received" else dup["result"], "duplicate": True,
                    "message": "Already synced.", "receipt": receipt_view(dup, staff["id"]),
                    "parcel": await parcel_view(p, dup) if p else None, "originalAt": dup["at"], "originalBy": dup["staffName"]}

    p = await _find_parcel(code, staff)
    if not p:
        existing = await db().courier_receipts.find_one({"barcode": code, "depotId": depot["id"], "result": "unknown", "localDate": local_date(depot)})
        rec = existing or await _record(staff, depot, "unknown", code, exception=exc, client_ref=data.clientRef)
        return {"result": "unknown", "message": "Not on any manifest for your depot. Do not create a record — hand the parcel to a supervisor.",
                "receipt": receipt_view(rec, staff["id"]), "parcel": None}

    parcel_depot = p.get("depotId") or courier.DEFAULT_DEPOT["id"]
    if parcel_depot != depot["id"]:
        other = await _depot(parcel_depot)
        existing = await db().courier_receipts.find_one({"barcode": code, "depotId": depot["id"], "result": "other_depot", "localDate": local_date(depot)})
        rec = existing or await _record(staff, depot, "other_depot", code, exception=exc, client_ref=data.clientRef)
        # Keep the other depot's details out of the response — only the fact that it isn't ours.
        return {"result": "other_depot", "message": f"This parcel is expected at {other.get('name', 'another depot')}, not {depot.get('name')}. Set it aside for transfer.",
                "receipt": receipt_view(rec, staff["id"]), "parcel": None, "otherDepotName": other.get("name")}

    if p.get("status") != "expected":
        rec = await _open_receipt(p["id"])
        if rec or p.get("receivedAt") or p.get("status") in ("received", "sorted", "allocated"):
            at = (rec or {}).get("at") or p.get("receivedAt") or p.get("statusAt")
            return {"result": "already_received", "message": f"Already received {_fmt_time(at, depot)}" + (f" by {rec['staffName']}" if rec else ""),
                    "originalAt": at, "originalBy": (rec or {}).get("staffName") or "Depot team",
                    "receipt": receipt_view(rec, staff["id"]) if rec else None, "parcel": await parcel_view(p, rec)}
        return {"result": "not_receivable", "message": f"Parcel is {courier.label(p['status']).lower()} — receiving doesn't apply. Hand it to a supervisor.",
                "receipt": None, "parcel": await parcel_view(p)}

    # ---- Record the receipt: parcel → received (receiving stage ONLY; never delivery/jobs/payouts) ----
    by = f"depot:{staff['name']}"
    rec = await _record(staff, depot, "received", code, parcel=p, exception=exc, client_ref=data.clientRef, status="received")
    p = await courier._set_status(p, "received", by, f"received at {depot.get('name')}", {"receivedAt": rec["at"], "receivedBy": staff["id"], "receiptId": rec["id"]})
    await db().courier_batches.update_one({"id": p.get("batchId"), "stage": "created"}, {"$set": {"stage": "receiving"}})
    if exc:
        await _incident(staff, p, exc)
    return {"result": "received", "message": f"Received at {depot.get('name')}", "receipt": receipt_view(rec, staff["id"]), "parcel": await parcel_view(p, rec)}


def _fmt_time(iso: Optional[str], depot: dict) -> str:
    if not iso:
        return ""
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return dt.astimezone(ZoneInfo(depot.get("timezone") or DEFAULT_TZ)).strftime("at %H:%M")
    except Exception:  # noqa: BLE001
        return ""


async def _day(staff: dict, depot: dict, date: str) -> dict:
    rows = await db().courier_receipts.find({"depotId": depot["id"], "localDate": date}, {"_id": 0}).sort("at", -1).to_list(2000)
    received = [r for r in rows if r.get("status") == "received"]
    sorted_rows = [r for r in rows if r.get("status") == "sorted"]
    return {"date": date, "depot": {"id": depot["id"], "name": depot.get("name")},
            "receivedByMe": sum(1 for r in received if r.get("staffId") == staff["id"]),
            "depotTotal": len(received),
            "sortedByMe": sum(1 for r in sorted_rows if r.get("staffId") == staff["id"]),
            "sortedTotal": len(sorted_rows),
            "exceptions": sum(1 for r in rows if r.get("exception") or r.get("result") in ("unknown", "other_depot")),
            "items": [receipt_view(r, staff["id"]) for r in rows]}


async def _sort(staff: dict, data: ReceiveInput) -> dict:
    """Sort scan: place a parcel in its bay. An 'expected' parcel is received first in the same scan."""
    code = data.barcode.strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    depot = await _depot(staff["depotId"])
    if data.clientRef:
        dup = await db().courier_receipts.find_one({"clientRef": data.clientRef, "depotId": depot["id"], "status": "sorted"})
        if dup:
            p = await db().courier_parcels.find_one({"id": dup.get("parcelId")})
            return {"result": "already_sorted", "duplicate": True, "message": "Already synced.", "receipt": receipt_view(dup, staff["id"]),
                    "bay": {"id": (p or {}).get("bayId"), "name": dup.get("sortingBay")}, "parcel": await parcel_view(p, None) if p else None}

    p = await _find_parcel(code, staff)
    if not p or (p.get("depotId") or courier.DEFAULT_DEPOT["id"]) != depot["id"]:
        # Same exception handling (and audit row) as a receive scan — never creates a parcel.
        return await _receive(staff, ReceiveInput(barcode=code, clientRef=data.clientRef))

    received_now = False
    if p.get("status") == "expected":
        r = await _receive(staff, ReceiveInput(barcode=code, clientRef=f"{data.clientRef}:rcv" if data.clientRef else None))
        if r["result"] != "received":
            return r
        received_now = True
        p = await db().courier_parcels.find_one({"id": p["id"]})

    if p.get("status") == "received":
        bay = await _bay_for(p)
        rec = await _record(staff, depot, "received_sorted" if received_now else "sorted", code, parcel=p, client_ref=data.clientRef, status="sorted")
        await db().courier_receipts.update_one({"id": rec["id"]}, {"$set": {"sortingBay": bay["name"], "bayId": bay["id"]}})
        rec["sortingBay"], rec["bayId"] = bay["name"], bay["id"]
        p = await courier._set_status(p, "sorted", f"depot:{staff['name']}", f"bay {bay['name']}",
                                      {"sortedAt": rec["at"], "sortedBy": staff["id"], "sortingBay": bay["name"], "bayId": bay["id"]})
        await db().courier_batches.update_one({"id": p.get("batchId"), "stage": {"$in": ["created", "receiving"]}}, {"$set": {"stage": "sorting"}})
        return {"result": "received_sorted" if received_now else "sorted", "message": f"Sort into {bay['name']}", "bay": bay,
                "receipt": receipt_view(rec, staff["id"]), "parcel": await parcel_view(p, None)}

    if p.get("status") == "sorted":
        bay = {"id": p.get("bayId"), "name": await _sorting_bay(p)}
        who = await db().depot_staff.find_one({"id": p.get("sortedBy")}, {"_id": 0, "name": 1}) if p.get("sortedBy") else None
        return {"result": "already_sorted", "message": f"Already sorted into {bay['name']} {_fmt_time(p.get('sortedAt'), depot)}".strip(),
                "originalAt": p.get("sortedAt"), "originalBy": (who or {}).get("name") or "Depot team", "bay": bay, "parcel": await parcel_view(p, None)}

    return {"result": "not_sortable", "message": f"Parcel is {courier.label(p['status']).lower()} — it has already left the sorting stage.",
            "bay": None, "parcel": await parcel_view(p, None)}


async def _bays(staff: dict, depot: dict) -> dict:
    """Live bay board: parcels physically at this depot awaiting sort (received) or sorted, grouped by bay."""
    areas = await db().courier_areas.find({"$or": [{"depotId": depot["id"]}, {"depotId": {"$in": [None, ""]}}]}, {"_id": 0}).to_list(200)
    bays: Dict[str, dict] = {a["id"]: {"id": a["id"], "name": a["name"], "postcodes": a.get("postcodes") or [], "awaiting": 0, "sorted": 0} for a in areas}
    other = {"id": None, "name": "No area / unsorted", "postcodes": [], "awaiting": 0, "sorted": 0}
    zone_cache: Dict[str, Optional[dict]] = {}
    async for p in db().courier_parcels.find({**_depot_filter(depot["id"]), "status": {"$in": ["received", "sorted"]}, **_scope(staff)}, {"_id": 0, "areaCode": 1, "status": 1, "bayId": 1}):
        key = p.get("bayId")
        if not key:
            ac = p.get("areaCode") or ""
            if ac not in zone_cache:
                zone_cache[ac] = await courier._zone_for(ac)
            key = (zone_cache[ac] or {}).get("id")
        target = bays.get(key) if key else None
        if target is None:
            target = other
        target["awaiting" if p["status"] == "received" else "sorted"] += 1
    out = sorted(bays.values(), key=lambda b: b["name"])
    if other["awaiting"] or other["sorted"]:
        out.append(other)
    day = await _day(staff, depot, local_date(depot))
    return {"depot": day["depot"], "date": day["date"], "bays": out, "sortedByMe": day["sortedByMe"], "sortedTotal": day["sortedTotal"],
            "awaitingTotal": sum(b["awaiting"] for b in out), "sortedInDepot": sum(b["sorted"] for b in out)}


async def _expected(staff: dict, depot: dict) -> dict:
    """Per-manifest progress for today (plus older manifests that still have parcels outstanding)."""
    today = local_date(depot)
    batches = await db().courier_batches.find({**_depot_filter(depot["id"]), "deliveryDate": {"$lte": today}, "stage": {"$ne": "completed"}, **_scope(staff)},
                                              {"_id": 0, "id": 1, "reference": 1, "partnerName": 1, "deliveryDate": 1, "manifestExpected": 1}).sort([("deliveryDate", -1), ("createdAt", -1)]).to_list(60)
    manifests = []
    for b in batches:
        counts: Dict[str, int] = {}
        async for row in db().courier_parcels.aggregate([{"$match": {"batchId": b["id"]}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
            counts[row["_id"]] = row["n"]
        total = sum(counts.values())
        remaining = counts.get("expected", 0)
        if b["deliveryDate"] != today and remaining == 0:
            continue
        if total == 0 and b["deliveryDate"] != today:
            continue
        manifests.append({"batchId": b["id"], "reference": b.get("reference"), "partnerName": b.get("partnerName"), "deliveryDate": b["deliveryDate"],
                          "expected": total, "received": total - remaining, "remaining": remaining, "awaitingSort": counts.get("received", 0),
                          "sorted": sum(n for s, n in counts.items() if s in PAST_RECEIVING),
                          "complete": total > 0 and remaining == 0, "overdue": b["deliveryDate"] < today and remaining > 0})
    return {"date": today, "depot": {"id": depot["id"], "name": depot.get("name")}, "manifests": manifests[:20],
            "totals": {"expected": sum(m["expected"] for m in manifests), "received": sum(m["received"] for m in manifests), "remaining": sum(m["remaining"] for m in manifests)}}


# ======================= RECEIVING STAFF =======================
@router.post("/login")
async def login(data: LoginInput):
    staff = await db().depot_staff.find_one({"email": data.email.lower().strip(), "role": ROLE})
    if not staff or not verify_password(data.password, staff.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if staff.get("status") != "active":
        raise HTTPException(status_code=401, detail="This account has been disabled. Ask your manager.")
    await db().depot_staff.update_one({"id": staff["id"]}, {"$set": {"lastLoginAt": now_iso()}})
    depot = await _depot(staff["depotId"])
    out = clean(staff)
    out["depotName"] = depot.get("name")
    return {"token": create_token(staff), "staff": out}


@router.get("/me")
async def me(staff=Depends(require_depot_staff)):
    depot = await _depot(staff["depotId"])
    return {**staff, "depotName": depot.get("name")}


@router.get("/home")
async def home(staff=Depends(require_depot_staff)):
    depot = await _depot(staff["depotId"])
    day = await _day(staff, depot, local_date(depot))
    expected = await _expected(staff, depot)
    return {"staff": {"id": staff["id"], "name": staff["name"], "email": staff["email"]},
            "depot": day["depot"], "date": day["date"], "receivedByMe": day["receivedByMe"], "depotTotal": day["depotTotal"],
            "sortedByMe": day["sortedByMe"], "sortedTotal": day["sortedTotal"],
            "exceptions": day["exceptions"], "recent": day["items"][:8], "expected": expected,
            "exceptionTypes": [{"id": k, "label": v} for k, v in EXCEPTION_TYPES.items()]}


@router.get("/bays")
async def bays(staff=Depends(require_depot_staff)):
    return await _bays(staff, await _depot(staff["depotId"]))


@router.get("/expected")
async def expected(staff=Depends(require_depot_staff)):
    return await _expected(staff, await _depot(staff["depotId"]))


@router.post("/sort")
async def sort_scan(data: ReceiveInput, staff=Depends(require_depot_staff)):
    return await _sort(staff, data)


@router.get("/lookup")
async def lookup(barcode: str, staff=Depends(require_depot_staff)):
    """Pre-receipt check: what is this parcel and can I receive it here? Never creates records."""
    code = barcode.strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    depot = await _depot(staff["depotId"])
    p = await _find_parcel(code, staff)
    if not p:
        return {"result": "unknown", "canReceive": False, "message": "Not on any manifest for your depot.", "parcel": None}
    if (p.get("depotId") or courier.DEFAULT_DEPOT["id"]) != depot["id"]:
        other = await _depot(p.get("depotId") or courier.DEFAULT_DEPOT["id"])
        return {"result": "other_depot", "canReceive": False, "message": f"Expected at {other.get('name', 'another depot')}, not {depot.get('name')}.", "parcel": None, "otherDepotName": other.get("name")}
    rec = await _open_receipt(p["id"])
    if p.get("status") == "expected":
        return {"result": "receivable", "canReceive": True, "message": f"Ready to receive at {depot.get('name')}", "parcel": await parcel_view(p)}
    if rec or p.get("receivedAt") or p.get("status") in ("received", "sorted", "allocated"):
        at = (rec or {}).get("at") or p.get("receivedAt") or p.get("statusAt")
        return {"result": "already_received", "canReceive": False, "originalAt": at, "originalBy": (rec or {}).get("staffName") or "Depot team",
                "message": f"Already received {_fmt_time(at, depot)}" + (f" by {rec['staffName']}" if rec else ""), "parcel": await parcel_view(p, rec)}
    return {"result": "not_receivable", "canReceive": False, "message": f"Parcel is {courier.label(p['status']).lower()} — receiving doesn't apply.", "parcel": await parcel_view(p)}


@router.post("/receive")
async def receive(data: ReceiveInput, staff=Depends(require_depot_staff)):
    return await _receive(staff, data)


@router.post("/receive/sync")
async def receive_sync(data: SyncInput, staff=Depends(require_depot_staff)):
    """Replay an offline queue. clientRef makes each scan idempotent; already-received parcels never double count."""
    results = []
    for s in data.scans[:200]:
        try:
            r = await (_sort(staff, s) if s.action == "sort" else _receive(staff, s))
            results.append({"barcode": s.barcode, "clientRef": s.clientRef, "action": s.action, **{k: r[k] for k in ("result", "message") if k in r}})
        except HTTPException as e:
            results.append({"barcode": s.barcode, "clientRef": s.clientRef, "action": s.action, "result": "error", "message": e.detail})
    return {"results": results, "synced": sum(1 for r in results if r["result"] != "error")}


@router.post("/exceptions")
async def report_exception(data: ReportInput, staff=Depends(require_depot_staff)):
    """Damaged / unreadable label / discrepancy — with or without a readable barcode (optional photo). Never changes the parcel's stage."""
    depot = await _depot(staff["depotId"])
    code = data.barcode.strip().upper()
    exc = await _exception(data.type, data.note, data.photo, code)
    p = await _find_parcel(code, staff) if code else None
    if p and (p.get("depotId") or courier.DEFAULT_DEPOT["id"]) != depot["id"]:
        p = None
    rec = await _record(staff, depot, "exception", code or "(no barcode)", parcel=p, exception=exc)
    if p:
        await _incident(staff, p, exc)
    return {"ok": True, "receipt": receipt_view(rec, staff["id"]), "parcel": await parcel_view(p, None) if p else None,
            "message": f"{EXCEPTION_TYPES[data.type]} reported to the depot supervisor."}


@router.get("/received")
async def received(date: str = "", staff=Depends(require_depot_staff)):
    depot = await _depot(staff["depotId"])
    if date and not re.match(r"^\d{4}-\d{2}-\d{2}$", date):
        raise HTTPException(400, "date must be YYYY-MM-DD")
    return await _day(staff, depot, date or local_date(depot))


# ======================= ADMIN (staff/admin role only) =======================
async def _staff_public(s: dict) -> dict:
    out = clean(s)
    out["depotName"] = (await _depot(s.get("depotId", ""))).get("name")
    return out


@admin_router.get("/depot-staff")
async def admin_list(admin=Depends(admin_dep)):
    scope = _d["staff_scope"](admin)
    docs = await db().depot_staff.find({"role": ROLE, **scope}).sort("createdAt", -1).to_list(500)
    depots = await db().courier_depots.find({}, {"_id": 0}).sort("name", 1).to_list(50)
    return {"staff": [await _staff_public(s) for s in docs], "depots": depots or [courier.DEFAULT_DEPOT]}


@admin_router.post("/depot-staff")
async def admin_create(data: StaffCreateInput, admin=Depends(admin_dep)):
    email = data.email.lower().strip()
    if not await db().courier_depots.find_one({"id": data.depotId}) and data.depotId != courier.DEFAULT_DEPOT["id"]:
        raise HTTPException(400, "Choose a depot from Courier settings.")
    if await db().depot_staff.find_one({"email": email}):
        raise HTTPException(409, "An account with that email already exists.")
    doc = {"id": courier.gen("DS"), "role": ROLE, "name": data.name.strip(), "email": email, "password_hash": hash_password(data.password),
           "depotId": data.depotId, "status": "active", "createdAt": now_iso(), "createdBy": admin.get("sub"),
           "audit": [{"action": "created", "by": admin.get("sub"), "at": now_iso()}], "demo": _d["staff_scope"](admin) == {}}
    await db().depot_staff.insert_one(doc)
    return await _staff_public(doc)


@admin_router.patch("/depot-staff/{staff_id}")
async def admin_patch(staff_id: str, data: StaffPatchInput, admin=Depends(admin_dep)):
    s = await db().depot_staff.find_one({"id": staff_id, "role": ROLE})
    if not s:
        raise HTTPException(404, "Account not found")
    upd: Dict[str, Any] = {}
    changes = []
    if data.name is not None and data.name.strip():
        upd["name"] = data.name.strip(); changes.append("name")
    if data.depotId is not None and data.depotId != s.get("depotId"):
        if not await db().courier_depots.find_one({"id": data.depotId}) and data.depotId != courier.DEFAULT_DEPOT["id"]:
            raise HTTPException(400, "Unknown depot")
        upd["depotId"] = data.depotId; changes.append(f"depot → {data.depotId}")
    if data.status is not None:
        if data.status not in ("active", "disabled"):
            raise HTTPException(400, "status must be active or disabled")
        upd["status"] = data.status; changes.append(f"status → {data.status}")
    if data.password:
        upd["password_hash"] = hash_password(data.password); changes.append("password reset")
    if upd:
        await db().depot_staff.update_one({"id": staff_id}, {"$set": upd, "$push": {"audit": {"action": "updated", "by": admin.get("sub"), "at": now_iso(), "changes": changes}}})
    return await _staff_public(await db().depot_staff.find_one({"id": staff_id}))


@admin_router.get("/receiving")
async def admin_receiving(date: str = "", depotId: str = "", admin=Depends(admin_dep)):
    """Receiving log across depots for one local date, with per-depot totals."""
    scope = _d["staff_scope"](admin)
    depots = await db().courier_depots.find({}, {"_id": 0}).sort("name", 1).to_list(50) or [courier.DEFAULT_DEPOT]
    date = date or local_date(depots[0])
    q: Dict[str, Any] = {"localDate": date, **scope}
    if depotId:
        q["depotId"] = depotId
    rows = await db().courier_receipts.find(q, {"_id": 0}).sort("at", -1).to_list(3000)
    summary = []
    for d in depots:
        mine = [r for r in rows if r.get("depotId") == d["id"]]
        summary.append({"depotId": d["id"], "depotName": d["name"], "received": sum(1 for r in mine if r.get("status") == "received"),
                        "sorted": sum(1 for r in mine if r.get("status") == "sorted"),
                        "voided": sum(1 for r in mine if r.get("status") == "voided"),
                        "exceptions": sum(1 for r in mine if r.get("exception") or r.get("result") in ("unknown", "other_depot")),
                        "staff": len({r.get("staffId") for r in mine if r.get("status") in ("received", "sorted")})})
    return {"date": date, "summary": summary, "items": [receipt_view(r) for r in rows]}


def _fmt_long_date(date: str) -> str:
    try:
        return datetime.strptime(date, "%Y-%m-%d").strftime("%a %d %b %Y")
    except ValueError:
        return date


def _hhmm(iso: Optional[str], depot: dict) -> str:
    return _fmt_time(iso, depot).replace("at ", "")


@admin_router.get("/receiving/report")
async def admin_receiving_report(date: str = "", depotId: str = "", admin=Depends(admin_dep)):
    """End-of-day receiving report (per depot → per staff member + manifests) with a ready-to-share plain-text version."""
    scope = _d["staff_scope"](admin)
    depots = await db().courier_depots.find({}, {"_id": 0}).sort("name", 1).to_list(50) or [courier.DEFAULT_DEPOT]
    if depotId:
        depots = [d for d in depots if d["id"] == depotId] or depots
    date = date or local_date(depots[0])
    rows = await db().courier_receipts.find({"localDate": date, **scope}, {"_id": 0}).sort("at", 1).to_list(5000)
    out_depots = []
    lines = ["StreamVans — Depot receiving report", _fmt_long_date(date), ""]
    for d in depots:
        mine = [r for r in rows if r.get("depotId") == d["id"]]
        received = [r for r in mine if r.get("status") == "received"]
        sorted_rows = [r for r in mine if r.get("status") == "sorted"]
        voided = [r for r in mine if r.get("status") == "voided"]
        exceptions = [r for r in mine if r.get("exception") or r.get("result") in ("unknown", "other_depot")]
        staff: Dict[str, dict] = {}
        for r in mine:
            s = staff.setdefault(r.get("staffId") or "?", {"staffId": r.get("staffId"), "staffName": r.get("staffName") or "Unknown", "received": 0, "sorted": 0, "exceptions": 0, "voided": 0, "firstAt": r["at"], "lastAt": r["at"]})
            s["firstAt"], s["lastAt"] = min(s["firstAt"], r["at"]), max(s["lastAt"], r["at"])
            if r.get("status") == "received":
                s["received"] += 1
            elif r.get("status") == "sorted":
                s["sorted"] += 1
            elif r.get("status") == "voided":
                s["voided"] += 1
            if r.get("exception") or r.get("result") in ("unknown", "other_depot"):
                s["exceptions"] += 1
        staff_rows = sorted(staff.values(), key=lambda s: (-s["received"], s["staffName"]))
        manifests = []
        batches = await db().courier_batches.find({**_depot_filter(d["id"]), "deliveryDate": date, **scope}, {"_id": 0, "id": 1, "reference": 1, "partnerName": 1}).to_list(100)
        for b in batches:
            counts: Dict[str, int] = {}
            async for row in db().courier_parcels.aggregate([{"$match": {"batchId": b["id"]}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
                counts[row["_id"]] = row["n"]
            total, remaining = sum(counts.values()), counts.get("expected", 0)
            manifests.append({"reference": b.get("reference"), "partnerName": b.get("partnerName"), "expected": total, "received": total - remaining, "remaining": remaining})
        out_depots.append({"depotId": d["id"], "depotName": d["name"], "received": len(received), "sorted": len(sorted_rows), "voided": len(voided),
                           "exceptions": len(exceptions), "staff": staff_rows, "manifests": manifests})
        lines += [d["name"].upper(), f"Received {len(received)} · Sorted {len(sorted_rows)} · Exceptions {len(exceptions)} · Voided {len(voided)}"]
        if staff_rows:
            lines.append("Staff:")
            lines += [f" • {s['staffName']} — {s['received']} received · {s['sorted']} sorted · {s['exceptions']} exception{'s' if s['exceptions'] != 1 else ''} ({_hhmm(s['firstAt'], d)}–{_hhmm(s['lastAt'], d)})" for s in staff_rows]
        else:
            lines.append("Staff: no receiving activity")
        if manifests:
            lines.append("Manifests:")
            lines += [f" • {m['reference']} ({m['partnerName']}) — {m['received']}/{m['expected']} received" + (f", {m['remaining']} still expected" if m['remaining'] else " ✓ complete") for m in manifests]
        lines.append("")
    lines.append(f"Generated {_hhmm(now_iso(), depots[0])} · StreamVans Ltd")
    return {"date": date, "depots": out_depots, "text": "\n".join(lines)}


@admin_router.post("/receiving/{receipt_id}/void")
async def admin_void(receipt_id: str, data: VoidInput, admin=Depends(admin_dep)):
    """Supervisor correction: void a confirmed receipt (audit kept). Only while the parcel hasn't moved past 'received'."""
    r = await db().courier_receipts.find_one({"id": receipt_id})
    if not r:
        raise HTTPException(404, "Receipt not found")
    if r.get("status") != "received":
        raise HTTPException(400, "Only confirmed receipts can be voided.")
    p = await db().courier_parcels.find_one({"id": r.get("parcelId")})
    if p and p.get("status") != "received":
        raise HTTPException(400, f"Parcel is already {courier.label(p['status']).lower()} — correct it from the parcel page instead.")
    correction = {"action": "void", "by": admin.get("sub"), "at": now_iso(), "reason": data.reason.strip(), "previousStatus": "received"}
    await db().courier_receipts.update_one({"id": receipt_id}, {"$set": {"status": "voided", "voidedAt": correction["at"], "voidedBy": admin.get("sub")}, "$push": {"corrections": correction}})
    if p:
        await courier._set_status(p, "expected", f"staff:{admin.get('sub')}", f"receipt voided: {data.reason.strip()}", {"receivedAt": None, "receivedBy": None, "receiptId": None})
    return receipt_view(await db().courier_receipts.find_one({"id": receipt_id}))


# ======================= SEED =======================
async def seed_demo():
    """Idempotent demo receiving account(s) + a small 'expected' batch so receiving can be demonstrated."""
    await db().depot_staff.create_index("email", unique=True)
    await db().courier_receipts.create_index([("depotId", 1), ("localDate", 1)])
    await db().courier_receipts.create_index("parcelId")
    depot_id = courier.DEFAULT_DEPOT["id"]
    for sid, name, email, pw in (("DS-REVIEW001", "Jamie Patel", DEMO_EMAIL, DEMO_PASSWORD), ("DS-REVIEW002", "Apple Review", "review@streamvans.com", "Review123!")):
        if not await db().depot_staff.find_one({"email": email}):
            await db().depot_staff.insert_one({"id": sid, "role": ROLE, "name": name, "email": email, "password_hash": hash_password(pw),
                                               "depotId": depot_id, "status": "active", "createdAt": now_iso(), "createdBy": "seed",
                                               "audit": [{"action": "created", "by": "seed", "at": now_iso()}], "demo": True})
    today = courier.today_iso()
    batch = await db().courier_batches.find_one({"id": DEMO_BATCH})
    if batch:
        # Keep the demo manifest on today's date and put untouched demo parcels back to 'expected' so the flow can be re-demoed.
        await db().courier_batches.update_one({"id": DEMO_BATCH}, {"$set": {"deliveryDate": today}})
        await db().courier_parcels.update_many({"batchId": DEMO_BATCH}, {"$set": {"deliveryDate": today}})
        await db().courier_parcels.update_many({"batchId": DEMO_BATCH, "status": {"$in": ["received", "sorted"]}, "roundId": None},
                                               {"$set": {"status": "expected", "receivedAt": None, "receivedBy": None, "receiptId": None,
                                                         "sortedAt": None, "sortedBy": None, "sortingBay": None, "bayId": None}})
        await db().courier_receipts.delete_many({"batchId": DEMO_BATCH, "demo": True})
        return
    partner = await db().courier_partners.find_one({"id": "PRT-REVIEW001"}) or {"id": "PRT-REVIEW001", "name": "Northline Parcels", "code": "NLP"}
    doc = {"id": DEMO_BATCH, "partnerId": partner["id"], "partnerName": partner["name"], "depotId": depot_id, "depotName": courier.DEFAULT_DEPOT["name"],
           "deliveryDate": today, "reference": "NLP-DEMO-02", "expectedParcels": 0, "stage": "receiving", "notes": "Sample inbound manifest for depot receiving",
           "createdAt": now_iso(), "createdBy": "seed", "demo": True}
    await db().courier_batches.insert_one(doc)
    rows = [("NLP200001", "Fiona Grant", "5 Union Street", "DD1 4BL"), ("NLP200002", "Omar Haddad", "19 Roseangle", "DD1 4LP"),
            ("NLP200003", "Lucy Barr", "88 Strathmartine Road", "DD3 7SB"), ("NLP200004", "Craig Doyle", "14 Queen Street, Broughty Ferry", "DD5 1AJ"),
            ("NLP200005", "Hannah Wood", "2 Clepington Road", "DD4 7EL")]
    await courier._import_parcels(doc, [dict(zip(["barcode", "recipient", "address", "postcode"], r)) for r in rows], "seed")
    logger.info("Depot receiving demo seeded (%s, %s)", DEMO_EMAIL, DEMO_BATCH)
