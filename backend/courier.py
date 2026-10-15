"""StreamVans — Courier / parcel operations (mirrors the live website's /api/courier module).

Flow:  partner manifest → batch → parcels (expected) → depot scan (received) → sort scan (sorted)
       → build routes (allocated) → driver starts round (out_for_delivery) → deliver (POD) | fail
       → return scan (returned_to_depot) → returned_to_partner.

Mounted by server.py via bind(...) so it can share the DB, auth dependencies, storage and notify().
"""
import csv
import io
import logging
import re
import uuid
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/courier")
security = HTTPBearer(auto_error=False)
_d: Dict[str, Any] = {}   # injected by bind(): db, require_staff, get_current_driver, notify, store_bytes, ...


def bind(**deps):
    _d.update(deps)


def db():
    return _d["db"]


def staff_dep(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    return _d["require_staff"](creds)


async def driver_dep(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    return await _d["get_current_driver"](creds)


# ---------------- Vocabulary (same ids as the website) ----------------
PARCEL_STATUS = {
    "expected": "Expected", "received": "Received at depot", "sorted": "Sorted", "allocated": "Allocated to route",
    "out_for_delivery": "Out for delivery", "delivered": "Delivered", "failed": "Delivery attempted",
    "returned_to_depot": "Back at depot", "returned_to_partner": "Returned to partner",
    "damaged": "Damaged", "missing": "Missing",
}
TERMINAL = {"delivered", "failed", "returned_to_depot", "returned_to_partner", "damaged", "missing"}
POD_TYPES = {"photo": "Photo at door", "signature": "Signature", "handed": "Handed to recipient",
             "neighbour": "Left with neighbour", "safe_place": "Safe place"}
FAIL_REASONS = {"no_answer": "No answer", "no_access": "No access / locked gate", "wrong_address": "Address not found",
                "refused": "Refused by recipient", "damaged": "Parcel damaged", "not_safe": "No safe place", "other": "Other"}
BATCH_STAGES = [("created", "Manifest created"), ("receiving", "Receiving at depot"), ("sorting", "Sorting"),
                ("routed", "Routes built"), ("dispatched", "Out for delivery"), ("completed", "Completed")]
ROUND_STAGES = {"awaiting_driver": "Awaiting driver", "driver_accepted": "Assigned — not started",
                "dispatched": "In progress", "completed": "Completed", "returns_pending": "Completed — returns to bring back"}
SCAN_MODES = {"receive": "Receive at depot", "sort": "Sort", "load": "Load on van", "return": "Return to depot"}
DEFAULT_DEPOT = {"id": "DEP-DUNDEE", "name": "Dundee Hub"}
_OUTWARD = re.compile(r"\b([A-Z]{1,2}\d[A-Z\d]?)\s*\d[A-Z]{2}\b", re.IGNORECASE)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def today_iso() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def gen(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def clean(doc: Optional[dict]) -> Optional[dict]:
    if not doc:
        return doc
    doc = dict(doc)
    doc.pop("_id", None)
    return doc


def area_code(postcode: str) -> str:
    m = _OUTWARD.search((postcode or "").strip().upper())
    if m:
        return m.group(1).upper()
    first = (postcode or "").strip().upper().split(" ")[0]
    return first[:4] if first else "ZZ"


def label(status: str) -> str:
    return PARCEL_STATUS.get(status, status.replace("_", " ").title())


def parcel_public(p: dict) -> dict:
    p = clean(p) or {}
    p["statusLabel"] = label(p.get("status", ""))
    p.pop("trackingToken", None)
    return p


# ---------------- Models ----------------
class PartnerInput(BaseModel):
    name: str
    code: str = ""
    contactEmail: str = ""
    accountRef: str = ""
    rateNote: str = ""


class PartnerPatch(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    contactEmail: Optional[str] = None
    accountRef: Optional[str] = None
    rateNote: Optional[str] = None


class DepotInput(BaseModel):
    name: str
    address: str = ""
    postcode: str = ""


class AreaInput(BaseModel):
    name: str
    postcodes: List[str] = []       # outward prefixes, e.g. ["DD1", "DD2"] or ["DD"] for all of Dundee
    depotId: str = ""


class BatchInput(BaseModel):
    partnerId: str = ""
    partnerName: str = ""
    depotId: str = ""
    deliveryDate: str
    reference: str = ""
    expectedParcels: int = 0
    notes: str = ""


class StageInput(BaseModel):
    stage: str


class ParcelInput(BaseModel):
    barcode: str
    recipient: str = ""
    address: str = ""
    postcode: str = ""
    phone: str = ""
    email: str = ""
    notes: str = ""


class ParcelPatch(BaseModel):
    recipient: Optional[str] = None
    address: Optional[str] = None
    postcode: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    notes: Optional[str] = None


class IncidentInput(BaseModel):
    type: str = "damaged"            # damaged | missing | other
    note: str = ""
    photo: Optional[str] = None


class DriverScanInput(BaseModel):
    barcode: str


class ImportInput(BaseModel):
    csvText: str = ""
    parcels: List[ParcelInput] = []


class ScanInput(BaseModel):
    barcode: str
    mode: str = "receive"


class BuildRoutesInput(BaseModel):
    maxParcelsPerRound: int = 40


class RoundInput(BaseModel):
    batchId: str
    areaCode: str = ""
    zoneName: str = ""
    partnerRouteId: str = ""


class RoundPatch(BaseModel):
    driverId: Optional[str] = None
    areaCode: Optional[str] = None
    zoneName: Optional[str] = None
    partnerRouteId: Optional[str] = None
    deliveryDate: Optional[str] = None
    reason: str = ""                 # audit note for (re)assignments


class RoundParcelsInput(BaseModel):
    parcelIds: List[str] = []
    barcodes: List[str] = []


class StatusInput(BaseModel):
    status: str
    note: str = ""


class DeliverInput(BaseModel):
    podType: str = "photo"
    signedBy: str = ""
    note: str = ""
    lat: Optional[float] = None
    lng: Optional[float] = None
    photos: List[str] = []            # data URLs
    signaturePaths: List[str] = []    # SVG path strings drawn on the device
    barcodeVerified: bool = False


class FailInput(BaseModel):
    reason: str = "no_answer"
    note: str = ""
    lat: Optional[float] = None
    lng: Optional[float] = None
    photo: Optional[str] = None


# ---------------- Internals ----------------
async def _event(kind: str, text: str, by: str, parcel: Optional[dict] = None, batch_id: str = "", round_id: str = ""):
    await db().courier_events.insert_one({
        "id": gen("EVT"), "at": now_iso(), "kind": kind, "text": text, "by": by,
        "parcelId": (parcel or {}).get("id"), "barcode": (parcel or {}).get("barcode"),
        "batchId": batch_id or (parcel or {}).get("batchId"), "roundId": round_id or (parcel or {}).get("roundId"),
    })


RECIPIENT_EVENTS = {
    "out_for_delivery": ("Your parcel is out for delivery today", "Your {partner} parcel {barcode} is on the van and will be delivered today."),
    "delivered": ("Your parcel has been delivered", "Your {partner} parcel {barcode} was delivered ({note})."),
    "failed": ("We tried to deliver your parcel", "We attempted to deliver your {partner} parcel {barcode} but couldn't ({note}). We'll try again or it will return to the depot."),
}


def _notify_recipient(parcel: dict, status: str, note: str = ""):
    """Best-effort delivery update to the recipient (email when the manifest has one). Never raises."""
    tpl = RECIPIENT_EVENTS.get(status)
    email = (parcel.get("email") or "").strip()
    send = _d.get("send_email")
    if not tpl or not email or not send:
        return
    title, body = tpl
    body = body.format(partner=parcel.get("partnerName") or "StreamVans", barcode=parcel.get("barcode"), note=note or label(status))
    base = _d.get("public_base_url", "").rstrip("/")
    link = f"{base}/track/{parcel.get('trackingToken')}" if base else ""
    html = (f"<div style='font-family:Inter,Arial,sans-serif;max-width:560px'><h2 style='color:#12213A'>{title}</h2>"
            f"<p style='font-size:15px;color:#333'>{body}</p>"
            + (f"<p><a href='{link}' style='background:#075AA5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none'>Track your parcel</a></p>" if link else "")
            + "<p style='font-size:12px;color:#777'>StreamVans Ltd · 01382 699 500 · info@streamvans.com</p></div>")
    try:
        send(email, f"{title} — {parcel.get('barcode')}", html)
    except Exception as e:  # noqa: BLE001
        logger.warning("recipient email skipped: %s", e)


def _notify_recipient_phone(parcel: dict, status: str, note: str = ""):
    """SMS / WhatsApp to the recipient phone on the manifest (best effort, fire-and-forget)."""
    send, text = _d.get("send_message"), _d.get("parcel_text")
    if not send or not text or not parcel.get("phone") or status not in ("out_for_delivery", "delivered", "failed"):
        return
    body = text(status, parcel, note)
    if body:
        import asyncio
        try:
            asyncio.get_running_loop().create_task(send(parcel.get("phone"), body, f"parcel_{status}", "auto",
                                                        {"id": parcel.get("id"), "barcode": parcel.get("barcode"), "type": "parcel"}))
        except RuntimeError:
            pass


async def _set_status(parcel: dict, status: str, by: str, note: str = "", extra: Optional[dict] = None) -> dict:
    hist = {"status": status, "label": label(status), "at": now_iso(), "by": by, "note": note}
    update = {"$set": {"status": status, "statusAt": hist["at"], **(extra or {})}, "$push": {"statusHistory": hist}}
    await db().courier_parcels.update_one({"id": parcel["id"]}, update)
    parcel = await db().courier_parcels.find_one({"id": parcel["id"]})
    await _event("status", f"{parcel['barcode']} → {label(status)}" + (f" ({note})" if note else ""), by, parcel)
    _notify_recipient(parcel, status, note)
    _notify_recipient_phone(parcel, status, note)
    return parcel


async def _batch_counts(batch_id: str) -> dict:
    counts = {k: 0 for k in PARCEL_STATUS}
    async for row in db().courier_parcels.aggregate([{"$match": {"batchId": batch_id}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        counts[row["_id"]] = row["n"]
    counts["total"] = sum(counts.values())
    counts["unexpected"] = await db().courier_parcels.count_documents({"batchId": batch_id, "unexpected": True})
    return counts


async def _batch_view(b: dict) -> dict:
    b = clean(b)
    b["counts"] = await _batch_counts(b["id"])
    b["stageLabel"] = dict(BATCH_STAGES).get(b.get("stage"), b.get("stage"))
    b["roundCount"] = await db().courier_rounds.count_documents({"batchId": b["id"]})
    return b


def _stops(parcels: List[dict]) -> List[dict]:
    """Group a round's parcels into delivery stops (same address + postcode)."""
    groups: Dict[str, dict] = {}
    for p in sorted(parcels, key=lambda x: (x.get("stopSeq") or 9999, x.get("barcode") or "")):
        key = f"{(p.get('address') or '').strip().lower()}|{(p.get('postcode') or '').strip().upper()}"
        g = groups.setdefault(key, {"recipient": p.get("recipient"), "address": p.get("address"), "postcode": p.get("postcode"),
                                    "phone": p.get("phone"), "eta": p.get("eta"), "parcels": []})
        g["parcels"].append(parcel_public(p))
    stops = []
    for i, g in enumerate(groups.values(), start=1):
        g["seq"] = i
        g["done"] = all(x["status"] in TERMINAL for x in g["parcels"])
        stops.append(g)
    return stops


async def _round_view(r: dict, include_pod: bool = False) -> dict:
    r = clean(r)
    parcels = await db().courier_parcels.find({"roundId": r["id"]}).to_list(1000)
    if not include_pod:
        for p in parcels:
            p.pop("pod", None)
    delivered = sum(1 for p in parcels if p["status"] == "delivered")
    failed = sum(1 for p in parcels if p["status"] in ("failed", "returned_to_depot", "returned_to_partner", "damaged", "missing"))
    r["stops"] = _stops(parcels)
    r["parcelCount"] = len(parcels)
    r["stopCount"] = len(r["stops"])
    r["loadedCount"] = sum(1 for p in parcels if p.get("loadedAt"))
    r["progress"] = {"total": len(parcels), "delivered": delivered, "failed": failed,
                     "pending": max(len(parcels) - delivered - failed, 0)}
    r["stageLabel"] = ROUND_STAGES.get(r.get("dispatchStage"), r.get("dispatchStage"))
    # Late = still open after its delivery date (dispatch board flags it).
    r["late"] = r.get("dispatchStage") in ("awaiting_driver", "driver_accepted", "dispatched") and (r.get("deliveryDate") or "9999") < today_iso()
    if r.get("driverId"):
        d = await db().drivers.find_one({"id": r["driverId"]}, {"_id": 0, "name": 1, "phone": 1, "vehicleType": 1})
        r["driver"] = d
    return r


async def _zone_for(area_code: str) -> Optional[dict]:
    """Delivery area (from Courier Settings) whose postcode prefixes cover this outward code."""
    code = (area_code or "").upper()
    best, best_len = None, 0
    async for a in db().courier_areas.find({}, {"_id": 0}):
        for pc in a.get("postcodes") or []:
            pc = pc.upper().strip()
            if pc and code.startswith(pc) and len(pc) > best_len:
                best, best_len = a, len(pc)
    return best


async def _checklist(scope: Optional[dict] = None) -> dict:
    partners = await db().courier_partners.count_documents(scope or {})
    depots = await db().courier_depots.count_documents({})
    areas = await db().courier_areas.count_documents({})
    return {"partners": partners, "depots": depots, "areas": areas, "ready": partners > 0 and depots > 0 and areas > 0,
            "message": None if (partners and depots and areas) else
            "Set up at least one partner and your delivery areas (and a depot) in Courier Settings before creating batches."}


def _parse_csv(text: str) -> List[dict]:
    """Tolerant manifest parser: maps common partner column names onto our fields."""
    aliases = {
        "barcode": ["barcode", "tracking", "trackingnumber", "trackingref", "tracking_ref", "ref", "reference", "parcelid", "parcel_id", "label", "consignment"],
        "recipient": ["recipient", "name", "consignee", "customer", "customername", "addressee", "to"],
        "address": ["address", "address1", "addressline1", "street", "deliveryaddress", "delivery_address", "addr"],
        "postcode": ["postcode", "postalcode", "zip", "post_code", "pc"],
        "phone": ["phone", "mobile", "tel", "telephone", "contact"],
        "email": ["email", "emailaddress", "recipientemail", "mail"],
        "notes": ["notes", "note", "instructions", "deliveryinstructions", "comments", "safeplace"],
    }
    text = text.lstrip("\ufeff")
    sample = text[:2000]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    reader = csv.reader(io.StringIO(text), dialect)
    rows = [r for r in reader if any((c or "").strip() for c in r)]
    if not rows:
        return []
    header = [re.sub(r"[^a-z0-9]", "", h.lower()) for h in rows[0]]
    col: Dict[str, int] = {}
    for field, names in aliases.items():
        for i, h in enumerate(header):
            if h in names and field not in col:
                col[field] = i
    if "barcode" not in col:
        # No recognisable header → assume barcode,recipient,address,postcode,phone,notes positional with no header row.
        col = {f: i for i, f in enumerate(["barcode", "recipient", "address", "postcode", "phone", "notes"])}
        data_rows = rows
    else:
        data_rows = rows[1:]
    out = []
    for r in data_rows:
        get = lambda f: (r[col[f]].strip() if f in col and col[f] < len(r) else "")  # noqa: E731
        if not get("barcode"):
            continue
        out.append({f: get(f) for f in aliases})
    return out


async def _import_parcels(batch: dict, items: List[dict], by: str) -> dict:
    existing = {p["barcode"].upper() async for p in db().courier_parcels.find({"batchId": batch["id"]}, {"barcode": 1})}
    docs, skipped = [], 0
    for it in items:
        code = (it.get("barcode") or "").strip().upper()
        if not code or code in existing:
            skipped += 1
            continue
        existing.add(code)
        docs.append({
            "id": gen("PCL"), "batchId": batch["id"], "partnerId": batch.get("partnerId"), "partnerName": batch.get("partnerName"),
            "depotId": batch.get("depotId"), "barcode": code, "recipient": it.get("recipient", ""), "address": it.get("address", ""),
            "postcode": (it.get("postcode") or "").upper(), "areaCode": area_code(it.get("postcode") or ""),
            "phone": it.get("phone", ""), "email": (it.get("email") or "").strip().lower(), "notes": it.get("notes", ""),
            "status": "expected", "statusAt": now_iso(),
            "statusHistory": [{"status": "expected", "label": label("expected"), "at": now_iso(), "by": by, "note": "manifest"}],
            "attempts": 0, "roundId": None, "stopSeq": None, "trackingToken": uuid.uuid4().hex,
            "deliveryDate": batch.get("deliveryDate"), "createdAt": now_iso(), "demo": bool(batch.get("demo")),
        })
    if docs:
        await db().courier_parcels.insert_many(docs)
        await db().courier_batches.update_one({"id": batch["id"]}, {"$inc": {"expectedParcels": len(docs)}})
        await _event("import", f"{len(docs)} parcel(s) imported into {batch.get('reference') or batch['id']}", by, batch_id=batch["id"])
    return {"imported": len(docs), "skipped": skipped, "total": await db().courier_parcels.count_documents({"batchId": batch["id"]})}


def _scope(staff: dict) -> dict:
    return _d["staff_scope"](staff)


async def _get_batch(batch_id: str) -> dict:
    b = await db().courier_batches.find_one({"id": batch_id})
    if not b:
        raise HTTPException(404, "Batch not found")
    return b


async def _get_round(round_id: str) -> dict:
    r = await db().courier_rounds.find_one({"id": round_id})
    if not r:
        raise HTTPException(404, "Round not found")
    return r


async def _get_parcel(parcel_id: str) -> dict:
    p = await db().courier_parcels.find_one({"id": parcel_id})
    if not p:
        raise HTTPException(404, "Parcel not found")
    return p


# ======================= ADMIN =======================
@router.get("/meta")
async def meta(staff=Depends(staff_dep)):
    partners = await db().courier_partners.find(_scope(staff), {"_id": 0}).sort("name", 1).to_list(200)
    depots = await db().courier_depots.find({}, {"_id": 0}).sort("name", 1).to_list(50)
    return {"partners": partners, "depots": depots or [DEFAULT_DEPOT],
            "parcelStatuses": [{"id": k, "label": v} for k, v in PARCEL_STATUS.items()],
            "batchStages": [{"id": k, "label": v} for k, v in BATCH_STAGES],
            "roundStages": [{"id": k, "label": v} for k, v in ROUND_STAGES.items()],
            "podTypes": POD_TYPES, "failReasons": FAIL_REASONS, "scanModes": SCAN_MODES, "checklist": await _checklist(_scope(staff))}


# ---- Courier Settings: partners · depots · delivery areas (+ setup checklist) ----
@router.get("/settings")
async def settings(staff=Depends(staff_dep)):
    return {"partners": await db().courier_partners.find(_scope(staff), {"_id": 0}).sort("name", 1).to_list(200),
            "depots": await db().courier_depots.find({}, {"_id": 0}).sort("name", 1).to_list(50),
            "areas": await db().courier_areas.find({}, {"_id": 0}).sort("name", 1).to_list(200),
            "checklist": await _checklist(_scope(staff))}


@router.get("/partners")
async def list_partners(staff=Depends(staff_dep)):
    return await db().courier_partners.find(_scope(staff), {"_id": 0}).sort("name", 1).to_list(200)


@router.post("/partners")
async def create_partner(data: PartnerInput, staff=Depends(staff_dep)):
    if not data.name.strip():
        raise HTTPException(400, "Partner name is required")
    doc = {"id": gen("PRT"), "name": data.name.strip(), "code": (data.code or data.name[:3]).upper().strip(),
           "contactEmail": data.contactEmail.strip(), "accountRef": data.accountRef.strip(), "rateNote": data.rateNote.strip(),
           "createdAt": now_iso(), "demo": _scope(staff) == {}}
    await db().courier_partners.insert_one(doc)
    await _event("settings", f"Partner {doc['name']} added", staff.get("sub", "staff"))
    return clean(doc)


@router.patch("/partners/{partner_id}")
async def patch_partner(partner_id: str, data: PartnerPatch, staff=Depends(staff_dep)):
    upd = {k: v.strip() for k, v in data.model_dump().items() if v is not None}
    if "code" in upd:
        upd["code"] = upd["code"].upper()
    if not await db().courier_partners.find_one({"id": partner_id}):
        raise HTTPException(404, "Partner not found")
    if upd:
        await db().courier_partners.update_one({"id": partner_id}, {"$set": upd})
        if "name" in upd:
            await db().courier_batches.update_many({"partnerId": partner_id}, {"$set": {"partnerName": upd["name"]}})
    return clean(await db().courier_partners.find_one({"id": partner_id}))


@router.delete("/partners/{partner_id}")
async def delete_partner(partner_id: str, staff=Depends(staff_dep)):
    if await db().courier_batches.count_documents({"partnerId": partner_id}):
        raise HTTPException(400, "This partner has batches — it can't be removed.")
    res = await db().courier_partners.delete_one({"id": partner_id})
    if not res.deleted_count:
        raise HTTPException(404, "Partner not found")
    return {"ok": True}


@router.post("/depots")
async def create_depot(data: DepotInput, staff=Depends(staff_dep)):
    if not data.name.strip():
        raise HTTPException(400, "Depot name is required")
    doc = {"id": gen("DEP"), "name": data.name.strip(), "address": data.address.strip(), "postcode": data.postcode.strip().upper(), "createdAt": now_iso()}
    await db().courier_depots.insert_one(doc)
    await _event("settings", f"Depot {doc['name']} added", staff.get("sub", "staff"))
    return clean(doc)


@router.patch("/depots/{depot_id}")
async def patch_depot(depot_id: str, data: DepotInput, staff=Depends(staff_dep)):
    if not await db().courier_depots.find_one({"id": depot_id}):
        raise HTTPException(404, "Depot not found")
    await db().courier_depots.update_one({"id": depot_id}, {"$set": {"name": data.name.strip(), "address": data.address.strip(), "postcode": data.postcode.strip().upper()}})
    await db().courier_batches.update_many({"depotId": depot_id}, {"$set": {"depotName": data.name.strip()}})
    return clean(await db().courier_depots.find_one({"id": depot_id}))


@router.delete("/depots/{depot_id}")
async def delete_depot(depot_id: str, staff=Depends(staff_dep)):
    if await db().courier_batches.count_documents({"depotId": depot_id, "stage": {"$ne": "completed"}}):
        raise HTTPException(400, "This depot has open batches — it can't be removed.")
    res = await db().courier_depots.delete_one({"id": depot_id})
    if not res.deleted_count:
        raise HTTPException(404, "Depot not found")
    await db().courier_areas.update_many({"depotId": depot_id}, {"$set": {"depotId": ""}})
    return {"ok": True}


def _norm_postcodes(items: List[str]) -> List[str]:
    out = []
    for raw in items:
        for pc in re.split(r"[,\s;]+", (raw or "").upper()):
            pc = pc.strip()
            if pc and pc not in out:
                out.append(pc)
    return out


@router.post("/areas")
async def create_area(data: AreaInput, staff=Depends(staff_dep)):
    pcs = _norm_postcodes(data.postcodes)
    if not data.name.strip() or not pcs:
        raise HTTPException(400, "Give the area a name and at least one postcode prefix (e.g. DD1 or DD).")
    doc = {"id": gen("AREA"), "name": data.name.strip(), "postcodes": pcs, "depotId": data.depotId, "createdAt": now_iso()}
    await db().courier_areas.insert_one(doc)
    await _event("settings", f"Delivery area {doc['name']} ({', '.join(pcs[:5])}) added", staff.get("sub", "staff"))
    return clean(doc)


@router.patch("/areas/{area_id}")
async def patch_area(area_id: str, data: AreaInput, staff=Depends(staff_dep)):
    if not await db().courier_areas.find_one({"id": area_id}):
        raise HTTPException(404, "Area not found")
    pcs = _norm_postcodes(data.postcodes)
    if not data.name.strip() or not pcs:
        raise HTTPException(400, "Give the area a name and at least one postcode prefix.")
    await db().courier_areas.update_one({"id": area_id}, {"$set": {"name": data.name.strip(), "postcodes": pcs, "depotId": data.depotId}})
    return clean(await db().courier_areas.find_one({"id": area_id}))


@router.delete("/areas/{area_id}")
async def delete_area(area_id: str, staff=Depends(staff_dep)):
    res = await db().courier_areas.delete_one({"id": area_id})
    if not res.deleted_count:
        raise HTTPException(404, "Area not found")
    return {"ok": True}


@router.get("/dashboard")
async def dashboard(date: str = "", staff=Depends(staff_dep)):
    date = date or today_iso()
    scope = _scope(staff)
    batches = await db().courier_batches.find({"deliveryDate": date, **scope}, {"_id": 0, "id": 1}).to_list(500)
    ids = [b["id"] for b in batches]
    counts = {k: 0 for k in PARCEL_STATUS}
    async for row in db().courier_parcels.aggregate([{"$match": {"batchId": {"$in": ids}}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        counts[row["_id"]] = row["n"]
    rounds = {k: 0 for k in ROUND_STAGES}
    async for row in db().courier_rounds.aggregate([{"$match": {"batchId": {"$in": ids}}}, {"$group": {"_id": "$dispatchStage", "n": {"$sum": 1}}}]):
        rounds[row["_id"]] = row["n"]
    total = sum(counts.values())
    done = counts["delivered"]
    exceptions = await db().courier_parcels.count_documents({**scope, "$or": [{"status": {"$in": ["failed", "damaged", "missing"]}}, {"unexpected": True}]})
    returns = await db().courier_parcels.count_documents({**scope, "status": "returned_to_depot"})
    return {"date": date, "batches": len(ids), "parcels": counts, "total": total,
            "successRate": round(100 * done / total) if total else 0, "rounds": rounds,
            "exceptions": exceptions, "returns": returns}


@router.get("/batches")
async def list_batches(date: str = "", partnerId: str = "", staff=Depends(staff_dep)):
    q = dict(_scope(staff))
    if date:
        q["deliveryDate"] = date
    if partnerId:
        q["partnerId"] = partnerId
    docs = await db().courier_batches.find(q).sort([("deliveryDate", -1), ("createdAt", -1)]).to_list(300)
    return [await _batch_view(b) for b in docs]


@router.post("/batches")
async def create_batch(data: BatchInput, staff=Depends(staff_dep)):
    check = await _checklist(_scope(staff))
    if not check["ready"]:
        raise HTTPException(400, check["message"])
    partner = await db().courier_partners.find_one({"id": data.partnerId}) if data.partnerId else None
    if not partner and data.partnerName.strip():
        partner = await db().courier_partners.find_one({"name": {"$regex": f"^{re.escape(data.partnerName.strip())}$", "$options": "i"}})
    if not partner:
        raise HTTPException(400, "Choose one of your logistics partners (add it in Courier Settings first).")
    depot = await db().courier_depots.find_one({"id": data.depotId}) if data.depotId else await db().courier_depots.find_one({}, sort=[("createdAt", 1)])
    if not depot:
        raise HTTPException(400, "Add a depot in Courier Settings first.")
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", data.deliveryDate or ""):
        raise HTTPException(400, "Delivery date must be YYYY-MM-DD")
    name = partner["name"]
    doc = {"id": gen("BT"), "partnerId": partner["id"], "partnerName": name,
           "depotId": depot["id"], "depotName": depot["name"], "deliveryDate": data.deliveryDate,
           "reference": data.reference.strip() or f"{(partner.get('code') or name[:3]).upper()}-{data.deliveryDate.replace('-', '')}",
           "expectedParcels": 0, "manifestExpected": max(0, int(data.expectedParcels or 0)), "stage": "created", "notes": data.notes, "createdAt": now_iso(),
           "createdBy": staff.get("sub"), "demo": _scope(staff) == {}}
    await db().courier_batches.insert_one(doc)
    await _event("batch", f"Batch {doc['reference']} created for {data.deliveryDate}", staff.get("sub", "staff"), batch_id=doc["id"])
    return await _batch_view(doc)


@router.get("/batches/{batch_id}")
async def get_batch(batch_id: str, staff=Depends(staff_dep)):
    b = await _batch_view(await _get_batch(batch_id))
    rounds = await db().courier_rounds.find({"batchId": batch_id}).sort("areaCode", 1).to_list(200)
    b["rounds"] = [await _round_view(r) for r in rounds]
    for r in b["rounds"]:
        r.pop("stops", None)
    return b


@router.post("/batches/{batch_id}/stage")
async def set_batch_stage(batch_id: str, data: StageInput, staff=Depends(staff_dep)):
    if data.stage not in dict(BATCH_STAGES):
        raise HTTPException(400, "Invalid stage")
    await _get_batch(batch_id)
    await db().courier_batches.update_one({"id": batch_id}, {"$set": {"stage": data.stage, "stageAt": now_iso()}})
    return await _batch_view(await _get_batch(batch_id))


@router.post("/batches/{batch_id}/parcels")
async def add_parcel(batch_id: str, data: ParcelInput, staff=Depends(staff_dep)):
    b = await _get_batch(batch_id)
    res = await _import_parcels(b, [data.model_dump()], staff.get("sub", "staff"))
    if not res["imported"]:
        raise HTTPException(400, "That barcode is already in this batch.")
    p = await db().courier_parcels.find_one({"batchId": batch_id, "barcode": data.barcode.strip().upper()})
    return parcel_public(p)


@router.post("/batches/{batch_id}/parcels/import")
async def import_parcels(batch_id: str, data: ImportInput, staff=Depends(staff_dep)):
    b = await _get_batch(batch_id)
    items = [p.model_dump() for p in data.parcels] if data.parcels else _parse_csv(data.csvText)
    if not items:
        raise HTTPException(400, "No parcels found. Expected columns: barcode, recipient, address, postcode, phone, notes.")
    res = await _import_parcels(b, items, staff.get("sub", "staff"))
    if b.get("stage") == "created":
        await db().courier_batches.update_one({"id": batch_id}, {"$set": {"stage": "receiving"}})
    return res


@router.post("/import/manifest")
async def import_manifest(batchId: str = Query(...), file: UploadFile = File(...), staff=Depends(staff_dep)):
    """Website-compatible multipart CSV upload."""
    b = await _get_batch(batchId)
    text = (await file.read()).decode("utf-8", errors="ignore")
    items = _parse_csv(text)
    if not items:
        raise HTTPException(400, "No parcels found in the CSV.")
    return await _import_parcels(b, items, staff.get("sub", "staff"))


@router.get("/batches/{batch_id}/parcels")
async def list_batch_parcels(batch_id: str, status: str = "", q: str = "", staff=Depends(staff_dep)):
    query: Dict[str, Any] = {"batchId": batch_id}
    if status:
        query["status"] = {"$in": status.split(",")}
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"barcode": rx}, {"recipient": rx}, {"postcode": rx}, {"address": rx}]
    docs = await db().courier_parcels.find(query, {"pod": 0}).sort([("areaCode", 1), ("barcode", 1)]).to_list(2000)
    return [parcel_public(p) for p in docs]


@router.get("/batches/{batch_id}/parcels/summary")
async def batch_parcels_summary(batch_id: str, staff=Depends(staff_dep)):
    await _get_batch(batch_id)
    return await _batch_counts(batch_id)


@router.post("/batches/{batch_id}/parcels/scan")
async def scan_parcel(batch_id: str, data: ScanInput, staff=Depends(staff_dep)):
    """Depot scanning. Result ids match the website: received | duplicate | unexpected | sorted | loaded | returned | error."""
    b = await _get_batch(batch_id)
    code = data.barcode.strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    mode = data.mode if data.mode in SCAN_MODES else "receive"
    by = staff.get("sub", "staff")
    p = await db().courier_parcels.find_one({"batchId": batch_id, "barcode": code})
    if mode == "receive":
        if not p:
            await _import_parcels(b, [{"barcode": code}], by)
            p = await db().courier_parcels.find_one({"batchId": batch_id, "barcode": code})
            await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"unexpected": True}})
            p = await _set_status(p, "received", by, "not on manifest", {"receivedAt": now_iso()})
            return {"result": "unexpected", "message": "Not on manifest — added to the batch.", "parcel": parcel_public(p)}
        if p["status"] != "expected":
            return {"result": "duplicate", "message": f"Already scanned ({label(p['status'])}).", "parcel": parcel_public(p)}
        p = await _set_status(p, "received", by, "", {"receivedAt": now_iso()})
        if b.get("stage") in ("created",):
            await db().courier_batches.update_one({"id": batch_id}, {"$set": {"stage": "receiving"}})
        return {"result": "received", "message": "Received.", "parcel": parcel_public(p)}
    if not p:
        return {"result": "error", "message": "Not in this batch. Scan it in Receive mode first.", "parcel": None}
    if mode == "sort":
        if p["status"] not in ("received", "sorted"):
            return {"result": "error", "message": f"Can't sort a parcel that is {label(p['status']).lower()}.", "parcel": parcel_public(p)}
        if p["status"] == "sorted":
            return {"result": "duplicate", "message": "Already sorted.", "parcel": parcel_public(p)}
        p = await _set_status(p, "sorted", by, f"area {p.get('areaCode')}")
        if b.get("stage") in ("created", "receiving"):
            await db().courier_batches.update_one({"id": batch_id}, {"$set": {"stage": "sorting"}})
        return {"result": "sorted", "message": f"Sorted → {p.get('areaCode')}", "parcel": parcel_public(p)}
    if mode == "load":
        if p["status"] != "allocated":
            return {"result": "error", "message": "Parcel isn't allocated to a route yet.", "parcel": parcel_public(p)}
        await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"loadedAt": now_iso()}})
        await _event("load", f"{code} loaded for route {p.get('roundId')}", by, p)
        return {"result": "loaded", "message": "Loaded on van.", "parcel": parcel_public(p)}
    # return
    if p["status"] not in ("failed", "out_for_delivery", "allocated", "damaged"):
        return {"result": "error", "message": f"Parcel is {label(p['status']).lower()} — nothing to return.", "parcel": parcel_public(p)}
    p = await _set_status(p, "returned_to_depot", by, FAIL_REASONS.get(p.get("failReason", ""), ""), {"returnedAt": now_iso()})
    return {"result": "returned", "message": "Back at depot.", "parcel": parcel_public(p)}


@router.post("/batches/{batch_id}/build-routes")
async def build_routes(batch_id: str, data: BuildRoutesInput, staff=Depends(staff_dep)):
    """Group unallocated received/sorted parcels by postcode area into rounds."""
    b = await _get_batch(batch_id)
    all_waiting = await db().courier_parcels.find({"batchId": batch_id, "status": {"$in": ["received", "sorted"]}, "roundId": None}).to_list(5000)
    parcels = [p for p in all_waiting if (p.get("postcode") or "").strip()]
    skipped = len(all_waiting) - len(parcels)
    if not parcels:
        raise HTTPException(400, "No received/sorted parcels waiting for a route." + (f" {skipped} parcel(s) have no postcode — add their address first." if skipped else ""))
    by = staff.get("sub", "staff")
    groups: Dict[str, List[dict]] = {}
    zones: Dict[str, dict] = {}
    for p in parcels:
        code = p.get("areaCode") or "ZZ"
        zone = await _zone_for(code)
        key = f"zone:{zone['id']}" if zone else code
        if zone:
            zones[key] = zone
        groups.setdefault(key, []).append(p)
    created = []
    size = max(5, min(data.maxParcelsPerRound, 200))
    for key, items in sorted(groups.items()):
        zone = zones.get(key)
        area = (sorted({x.get("areaCode") or "ZZ" for x in items})[0] if zone else key)
        items.sort(key=lambda x: ((x.get("postcode") or ""), (x.get("address") or "")))
        for chunk_i in range(0, len(items), size):
            chunk = items[chunk_i:chunk_i + size]
            existing = await db().courier_rounds.count_documents({"batchId": batch_id})
            r = {"id": gen("RND"), "batchId": batch_id, "partnerId": b.get("partnerId"), "partnerName": b.get("partnerName"),
                 "partnerRouteId": f"{(b.get('reference') or 'RT')}-{existing + 1:02d}", "areaCode": area, "zoneName": (zone or {}).get("name", ""),
                 "areaId": (zone or {}).get("id"),
                 "deliveryDate": b.get("deliveryDate"), "depot": {"id": b.get("depotId") or DEFAULT_DEPOT["id"], "name": b.get("depotName") or DEFAULT_DEPOT["name"]},
                 "driverId": None, "driverName": None, "dispatchStage": "awaiting_driver", "createdAt": now_iso(), "demo": bool(b.get("demo"))}
            await db().courier_rounds.insert_one(r)
            for seq, p in enumerate(chunk, start=1):
                await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"roundId": r["id"], "stopSeq": seq}})
                await _set_status(p, "allocated", by, f"route {r['partnerRouteId']}")
            created.append(await _round_view(r))
    await db().courier_batches.update_one({"id": batch_id}, {"$set": {"stage": "routed"}})
    await _event("routes", f"{len(created)} route(s) built for {b.get('reference')}" + (f"; {skipped} parcel(s) left unallocated (no postcode)" if skipped else ""), by, batch_id=batch_id)
    return {"created": len(created), "rounds": created, "skippedNoAddress": skipped}


@router.get("/dispatch")
async def dispatch_board(date: str = "", staff=Depends(staff_dep)):
    """Dispatch board: rounds for a date grouped by stage, plus late/uncovered flags and available drivers."""
    date = date or today_iso()
    scope = _scope(staff)
    docs = await db().courier_rounds.find({**scope, "$or": [{"deliveryDate": date}, {"dispatchStage": {"$in": ["awaiting_driver", "driver_accepted", "dispatched"]}, "deliveryDate": {"$lt": date}}]}).sort([("deliveryDate", 1), ("areaCode", 1)]).to_list(500)
    groups: Dict[str, List[dict]] = {"awaiting": [], "assigned": [], "active": [], "done": []}
    for r in docs:
        v = await _round_view(r)
        v.pop("stops", None)
        st = v.get("dispatchStage")
        groups["awaiting" if st == "awaiting_driver" else "assigned" if st == "driver_accepted" else "active" if st == "dispatched" else "done"].append(v)
    drivers = await db().drivers.find({**scope, "status": "verified"}, {"_id": 0, "id": 1, "name": 1, "available": 1, "online": 1}).to_list(500)
    busy = {r.get("driverId") for r in docs if r.get("driverId") and r.get("dispatchStage") in ("driver_accepted", "dispatched")}
    free = [d for d in drivers if d["id"] not in busy and d.get("online", True) is not False]
    late = [r for g in groups.values() for r in g if r.get("late")]
    return {"date": date, "today": today_iso(), **groups, "late": late, "uncovered": len(groups["awaiting"]),
            "availableDrivers": free, "driverCount": len(drivers)}


@router.get("/rounds")
async def list_rounds(date: str = "", batchId: str = "", stage: str = "", staff=Depends(staff_dep)):
    q = dict(_scope(staff))
    if date:
        q["deliveryDate"] = date
    if batchId:
        q["batchId"] = batchId
    if stage:
        q["dispatchStage"] = {"$in": stage.split(",")}
    docs = await db().courier_rounds.find(q).sort([("deliveryDate", -1), ("areaCode", 1)]).to_list(500)
    out = []
    for r in docs:
        v = await _round_view(r)
        v.pop("stops", None)
        out.append(v)
    return out


@router.post("/rounds")
async def create_round(data: RoundInput, staff=Depends(staff_dep)):
    b = await _get_batch(data.batchId)
    n = await db().courier_rounds.count_documents({"batchId": b["id"]})
    r = {"id": gen("RND"), "batchId": b["id"], "partnerId": b.get("partnerId"), "partnerName": b.get("partnerName"),
         "partnerRouteId": data.partnerRouteId or f"{b.get('reference') or 'RT'}-{n + 1:02d}", "areaCode": data.areaCode.upper() or "RT",
         "zoneName": data.zoneName, "deliveryDate": b.get("deliveryDate"), "depot": {"id": DEFAULT_DEPOT["id"], "name": b.get("depotName") or DEFAULT_DEPOT["name"]},
         "driverId": None, "driverName": None, "dispatchStage": "awaiting_driver", "createdAt": now_iso(), "demo": bool(b.get("demo"))}
    await db().courier_rounds.insert_one(r)
    return await _round_view(r)


@router.get("/rounds/{round_id}")
async def get_round(round_id: str, staff=Depends(staff_dep)):
    return await _round_view(await _get_round(round_id), include_pod=True)


@router.patch("/rounds/{round_id}")
async def patch_round(round_id: str, data: RoundPatch, staff=Depends(staff_dep)):
    r = await _get_round(round_id)
    upd: Dict[str, Any] = {k: v for k, v in data.model_dump().items() if v is not None and k not in ("driverId", "reason")}
    prev_driver = r.get("driverId")
    if data.driverId is not None:
        if r.get("dispatchStage") in ("completed", "returns_pending"):
            raise HTTPException(400, "This round is already finished.")
        if data.driverId == "":
            upd.update({"driverId": None, "driverName": None, "dispatchStage": "awaiting_driver"})
        else:
            d = await db().drivers.find_one({"id": data.driverId})
            if not d:
                raise HTTPException(404, "Driver not found")
            if d.get("status") != "verified":
                raise HTTPException(400, "Only verified drivers can be given a route.")
            upd.update({"driverId": d["id"], "driverName": d.get("name"), "assignedAt": now_iso()})
            if r.get("dispatchStage") == "awaiting_driver":
                upd["dispatchStage"] = "driver_accepted"
            try:
                await _d["notify"](d["id"], "New delivery route assigned 🚚",
                                   f"Route {upd.get('partnerRouteId') or r.get('partnerRouteId')} · {r.get('areaCode')} on {r.get('deliveryDate')}.",
                                   "route", None, url=f"/(driver)/route/{round_id}")
            except Exception as e:  # noqa: BLE001
                logger.warning("route notify failed: %s", e)
            if _d.get("send_message") and d.get("phone"):
                await _d["send_message"](d.get("phone"), _d["driver_text"]("route_assigned", {"routeId": upd.get("partnerRouteId") or r.get("partnerRouteId"), "area": r.get("zoneName") or r.get("areaCode"), "date": r.get("deliveryDate")}),
                                         "driver_route_assigned", "auto", {"id": round_id, "type": "round"}, audience="driver")
        if prev_driver and prev_driver != upd.get("driverId"):
            try:
                await _d["notify"](prev_driver, "Route reassigned", f"Route {r.get('partnerRouteId')} on {r.get('deliveryDate')} is no longer yours.", "route", None, url="/(driver)/routes")
            except Exception as e:  # noqa: BLE001
                logger.warning("route notify failed: %s", e)
    if "areaCode" in upd:
        upd["areaCode"] = upd["areaCode"].upper()
    await db().courier_rounds.update_one({"id": round_id}, {"$set": upd})
    if "driverId" in upd:
        verb = "reassigned" if prev_driver else "assigned"
        await _event("assign", f"Route {r.get('partnerRouteId')} {verb}: {r.get('driverName') or 'unassigned'} → {upd.get('driverName') or 'unassigned'}"
                     + (f" ({data.reason.strip()})" if data.reason.strip() else ""), staff.get("sub", "staff"), round_id=round_id, batch_id=r["batchId"])
    return await _round_view(await _get_round(round_id))


@router.get("/rounds/{round_id}/events")
async def round_events(round_id: str, staff=Depends(staff_dep)):
    return await db().courier_events.find({"roundId": round_id}, {"_id": 0}).sort("at", -1).to_list(200)


@router.post("/rounds/{round_id}/parcels")
async def round_add_parcels(round_id: str, data: RoundParcelsInput, staff=Depends(staff_dep)):
    r = await _get_round(round_id)
    q: Dict[str, Any] = {"batchId": r["batchId"]}
    if data.parcelIds:
        q["id"] = {"$in": data.parcelIds}
    elif data.barcodes:
        q["barcode"] = {"$in": [c.strip().upper() for c in data.barcodes]}
    else:
        raise HTTPException(400, "Give parcelIds or barcodes")
    parcels = await db().courier_parcels.find(q).to_list(500)
    seq = await db().courier_parcels.count_documents({"roundId": round_id})
    added = 0
    for p in parcels:
        if p["status"] not in ("received", "sorted", "allocated"):
            continue
        seq += 1
        await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"roundId": round_id, "stopSeq": seq}})
        if p["status"] != "allocated":
            await _set_status(p, "allocated", staff.get("sub", "staff"), f"route {r.get('partnerRouteId')}")
        added += 1
    return {"added": added, "round": await _round_view(await _get_round(round_id))}


@router.post("/rounds/{round_id}/parcels/remove")
async def round_remove_parcels(round_id: str, data: RoundParcelsInput, staff=Depends(staff_dep)):
    r = await _get_round(round_id)
    parcels = await db().courier_parcels.find({"roundId": round_id, "id": {"$in": data.parcelIds}}).to_list(500)
    for p in parcels:
        await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"roundId": None, "stopSeq": None}})
        if p["status"] == "allocated":
            await _set_status(p, "sorted", staff.get("sub", "staff"), "removed from route")
    return {"removed": len(parcels), "round": await _round_view(await _get_round(round_id))}


@router.post("/rounds/{round_id}/stage")
async def set_round_stage(round_id: str, data: StageInput, staff=Depends(staff_dep)):
    if data.stage not in ROUND_STAGES:
        raise HTTPException(400, "Invalid stage")
    await _get_round(round_id)
    await db().courier_rounds.update_one({"id": round_id}, {"$set": {"dispatchStage": data.stage}})
    return await _round_view(await _get_round(round_id))


@router.get("/rounds/{round_id}/manifest")
async def round_manifest(round_id: str, staff=Depends(staff_dep)):
    r = await _round_view(await _get_round(round_id))
    lines = ["seq,barcode,recipient,address,postcode,phone,status"]
    for s in r["stops"]:
        for p in s["parcels"]:
            lines.append(",".join('"%s"' % str(x or "").replace('"', "'") for x in [s["seq"], p["barcode"], s["recipient"], s["address"], s["postcode"], s["phone"], p["status"]]))
    return Response("\n".join(lines), media_type="text/csv")


@router.get("/drivers")
async def courier_drivers(staff=Depends(staff_dep)):
    drivers = await db().drivers.find({**_scope(staff), "status": "verified"}, {"_id": 0, "id": 1, "name": 1, "phone": 1, "vehicleType": 1, "available": 1}).sort("name", 1).to_list(500)
    today = today_iso()
    for d in drivers:
        d["routesToday"] = await db().courier_rounds.count_documents({"driverId": d["id"], "deliveryDate": today})
    return drivers


@router.get("/parcels/search")
async def search_parcels(q: str, staff=Depends(staff_dep)):
    rx = {"$regex": re.escape(q.strip()), "$options": "i"}
    docs = await db().courier_parcels.find({**_scope(staff), "$or": [{"barcode": rx}, {"recipient": rx}, {"postcode": rx}]}, {"pod": 0}).sort("createdAt", -1).to_list(50)
    return [parcel_public(p) for p in docs]


@router.get("/feed")
async def feed(limit: int = 40, batchId: str = "", roundId: str = "", parcelId: str = "", kind: str = "", staff=Depends(staff_dep)):
    q: Dict[str, Any] = {}
    if batchId:
        q["batchId"] = batchId
    if roundId:
        q["roundId"] = roundId
    if parcelId:
        q["parcelId"] = parcelId
    if kind:
        q["kind"] = {"$in": kind.split(",")}
    docs = await db().courier_events.find(q, {"_id": 0}).sort("at", -1).to_list(min(limit, 300))
    return docs


@router.get("/incidents")
async def list_incidents(staff=Depends(staff_dep)):
    return await db().courier_incidents.find({}, {"_id": 0}).sort("at", -1).to_list(300)


@router.post("/parcels/{parcel_id}/incident")
async def record_incident(parcel_id: str, data: IncidentInput, staff=Depends(staff_dep)):
    """Damaged / missing / other incident — audited separately from the parcel's physical stage."""
    if data.type not in ("damaged", "missing", "other"):
        raise HTTPException(400, "Invalid incident type")
    p = await _get_parcel(parcel_id)
    photo_id = await _store_data_url(data.photo, parcel_id, "incident-photo", "incident.jpg") if data.photo else None
    inc = {"id": gen("INC"), "parcelId": parcel_id, "barcode": p["barcode"], "batchId": p.get("batchId"), "roundId": p.get("roundId"),
           "type": data.type, "note": data.note.strip(), "photo": photo_id, "by": staff.get("sub", "staff"), "at": now_iso(),
           "previousStatus": p.get("status"), "status": "open"}
    await db().courier_incidents.insert_one(inc)
    if data.type in ("damaged", "missing"):
        p = await _set_status(p, data.type, staff.get("sub", "staff"), data.note.strip() or "incident recorded")
    else:
        await _event("incident", f"{p['barcode']}: incident noted ({data.note.strip() or 'no details'})", staff.get("sub", "staff"), p)
    out = parcel_public(p)
    out["incident"] = clean(inc)
    return out


@router.post("/incidents/{incident_id}/resolve")
async def resolve_incident(incident_id: str, data: StatusInput, staff=Depends(staff_dep)):
    inc = await db().courier_incidents.find_one({"id": incident_id})
    if not inc:
        raise HTTPException(404, "Incident not found")
    await db().courier_incidents.update_one({"id": incident_id}, {"$set": {"status": "resolved", "resolution": data.note, "resolvedBy": staff.get("sub"), "resolvedAt": now_iso()}})
    await _event("incident", f"{inc['barcode']}: incident resolved ({data.note or 'no note'})", staff.get("sub", "staff"), {"id": inc["parcelId"], "barcode": inc["barcode"], "batchId": inc.get("batchId"), "roundId": inc.get("roundId")})
    return clean(await db().courier_incidents.find_one({"id": incident_id}))


@router.get("/exceptions")
async def exceptions(staff=Depends(staff_dep)):
    docs = await db().courier_parcels.find({**_scope(staff), "$or": [{"status": {"$in": ["failed", "damaged", "missing"]}}, {"unexpected": True, "status": {"$nin": ["delivered"]}}]}, {"pod": 0}).sort("statusAt", -1).to_list(500)
    return [parcel_public(p) for p in docs]


@router.get("/returns")
async def returns(staff=Depends(staff_dep)):
    docs = await db().courier_parcels.find({**_scope(staff), "status": {"$in": ["returned_to_depot", "returned_to_partner"]}}, {"pod": 0}).sort("statusAt", -1).to_list(500)
    return [parcel_public(p) for p in docs]


@router.get("/parcels/{parcel_id}")
async def get_parcel(parcel_id: str, staff=Depends(staff_dep)):
    p = parcel_public(await _get_parcel(parcel_id))
    if p.get("roundId"):
        r = await db().courier_rounds.find_one({"id": p["roundId"]}, {"_id": 0, "partnerRouteId": 1, "driverName": 1, "driverId": 1, "dispatchStage": 1, "areaCode": 1, "zoneName": 1})
        p["round"] = r
    b = await db().courier_batches.find_one({"id": p["batchId"]}, {"_id": 0, "reference": 1, "partnerName": 1, "deliveryDate": 1, "depotName": 1})
    p["batch"] = b
    p["events"] = await db().courier_events.find({"parcelId": parcel_id}, {"_id": 0}).sort("at", -1).to_list(100)
    p["incidents"] = await db().courier_incidents.find({"parcelId": parcel_id}, {"_id": 0}).sort("at", -1).to_list(20)
    p["trackingToken"] = (await _get_parcel(parcel_id)).get("trackingToken")
    return p


@router.patch("/parcels/{parcel_id}")
async def patch_parcel(parcel_id: str, data: ParcelPatch, staff=Depends(staff_dep)):
    await _get_parcel(parcel_id)
    upd = {k: v for k, v in data.model_dump().items() if v is not None}
    if "postcode" in upd:
        upd["postcode"] = upd["postcode"].upper()
        upd["areaCode"] = area_code(upd["postcode"])
    if "email" in upd:
        upd["email"] = upd["email"].strip().lower()
    if upd:
        await db().courier_parcels.update_one({"id": parcel_id}, {"$set": upd})
        await _event("edit", f"{(await _get_parcel(parcel_id))['barcode']} details updated ({', '.join(upd.keys())})", staff.get("sub", "staff"), await _get_parcel(parcel_id))
    return parcel_public(await _get_parcel(parcel_id))


@router.post("/parcels/{parcel_id}/status")
async def set_parcel_status(parcel_id: str, data: StatusInput, staff=Depends(staff_dep)):
    if data.status not in PARCEL_STATUS:
        raise HTTPException(400, "Invalid status")
    p = await _get_parcel(parcel_id)
    p = await _set_status(p, data.status, staff.get("sub", "staff"), data.note)
    return parcel_public(p)


@router.post("/parcels/{parcel_id}/reattempt")
async def reattempt(parcel_id: str, staff=Depends(staff_dep)):
    """Put a failed/returned parcel back into the pool so it can be routed again."""
    p = await _get_parcel(parcel_id)
    if p["status"] not in ("failed", "returned_to_depot", "damaged"):
        raise HTTPException(400, "Only failed or returned parcels can be re-attempted.")
    await db().courier_parcels.update_one({"id": parcel_id}, {"$set": {"roundId": None, "stopSeq": None, "failReason": None}})
    p = await _set_status(p, "sorted", staff.get("sub", "staff"), "re-attempt scheduled")
    return parcel_public(p)


@router.get("/parcels/{parcel_id}/tracking-link")
async def tracking_link(parcel_id: str, staff=Depends(staff_dep)):
    p = await _get_parcel(parcel_id)
    base = _d.get("public_base_url", "").rstrip("/")
    return {"token": p["trackingToken"], "url": f"{base}/track/{p['trackingToken']}", "appPath": f"/track/{p['trackingToken']}"}


# ======================= DRIVER =======================
@router.get("/driver/routes")
async def driver_routes(date: str = "", driver=Depends(driver_dep)):
    q: Dict[str, Any] = {"driverId": driver["id"]}
    if date:
        q["deliveryDate"] = date
    else:
        # today + anything still in progress or upcoming (next 7 days), plus last 3 days history
        start = (datetime.now(timezone.utc).date() - timedelta(days=3)).isoformat()
        end = (datetime.now(timezone.utc).date() + timedelta(days=7)).isoformat()
        q["$or"] = [{"deliveryDate": {"$gte": start, "$lte": end}}, {"dispatchStage": "dispatched"}]
    docs = await db().courier_rounds.find(q).sort([("deliveryDate", 1), ("areaCode", 1)]).to_list(100)
    routes = []
    for r in docs:
        v = await _round_view(r)
        stops = v.pop("stops", None) or []
        # Dashboard summary: how far along the route is + the next address to drive to.
        v["stopsDone"] = sum(1 for s in stops if s["done"])
        nxt = next((s for s in stops if not s["done"]), None)
        v["nextStop"] = ({"seq": nxt["seq"], "address": nxt.get("address"), "postcode": nxt.get("postcode"),
                          "recipient": nxt.get("recipient"), "parcels": len(nxt["parcels"])} if nxt else None)
        routes.append(v)
    return {"today": today_iso(), "routes": routes}


async def _driver_round(round_id: str, driver: dict) -> dict:
    r = await _get_round(round_id)
    if r.get("driverId") != driver["id"]:
        raise HTTPException(404, "Round not found")
    return r


@router.get("/driver/rounds/{round_id}")
async def driver_round(round_id: str, driver=Depends(driver_dep)):
    r = await _driver_round(round_id, driver)
    v = await _round_view(r)
    v["podTypes"] = POD_TYPES
    v["failReasons"] = FAIL_REASONS
    return v


@router.post("/driver/rounds/{round_id}/start")
async def driver_start_round(round_id: str, driver=Depends(driver_dep)):
    r = await _driver_round(round_id, driver)
    if r.get("dispatchStage") in ("dispatched", "completed", "returns_pending"):
        raise HTTPException(400, "This route has already been started.")
    await db().courier_rounds.update_one({"id": round_id}, {"$set": {"dispatchStage": "dispatched", "startedAt": now_iso()}})
    parcels = await db().courier_parcels.find({"roundId": round_id, "status": "allocated"}).to_list(1000)
    for p in parcels:
        await _set_status(p, "out_for_delivery", driver["id"], "", {"attempts": int(p.get("attempts") or 0) + 1})
    await db().courier_batches.update_one({"id": r["batchId"], "stage": {"$in": ["routed", "sorting", "receiving"]}}, {"$set": {"stage": "dispatched"}})
    await _event("route", f"{driver.get('name')} started route {r.get('partnerRouteId')}", driver["id"], round_id=round_id, batch_id=r["batchId"])
    v = await _round_view(await _get_round(round_id))
    v["podTypes"], v["failReasons"] = POD_TYPES, FAIL_REASONS
    return v


@router.post("/driver/rounds/{round_id}/complete")
async def driver_complete_round(round_id: str, driver=Depends(driver_dep)):
    r = await _driver_round(round_id, driver)
    v = await _round_view(r)
    if v["progress"]["pending"] > 0:
        raise HTTPException(400, f"{v['progress']['pending']} parcel(s) still need an outcome before you can complete the route.")
    failed = await db().courier_parcels.count_documents({"roundId": round_id, "status": "failed"})
    stage = "returns_pending" if failed else "completed"
    await db().courier_rounds.update_one({"id": round_id}, {"$set": {"dispatchStage": stage, "completedAt": now_iso()}})
    await _event("route", f"{driver.get('name')} completed route {r.get('partnerRouteId')} ({v['progress']['delivered']} delivered, {failed} to return)",
                 driver["id"], round_id=round_id, batch_id=r["batchId"])
    remaining = await db().courier_rounds.count_documents({"batchId": r["batchId"], "dispatchStage": {"$in": ["awaiting_driver", "driver_accepted", "dispatched"]}})
    if remaining == 0:
        await db().courier_batches.update_one({"id": r["batchId"]}, {"$set": {"stage": "completed"}})
    out = await _round_view(await _get_round(round_id))
    out["podTypes"], out["failReasons"] = POD_TYPES, FAIL_REASONS
    out["message"] = (f"Route complete. Bring {failed} failed parcel(s) back to the depot for scanning."
                      if failed else "Route complete — all parcels delivered. Great work!")
    return out


@router.post("/driver/rounds/{round_id}/scan")
async def driver_round_scan(round_id: str, data: DriverScanInput, driver=Depends(driver_dep)):
    """Pre-departure / collection scan: confirms the parcel is on the van. Result: loaded | duplicate | not_in_round | done."""
    r = await _driver_round(round_id, driver)
    code = data.barcode.strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    p = await db().courier_parcels.find_one({"roundId": round_id, "barcode": code})
    if not p:
        other = await db().courier_parcels.find_one({"barcode": code, "roundId": {"$ne": None}}, {"_id": 0, "roundId": 1})
        msg = "Belongs to a different route — hand it back to the depot." if other else "Not on this route. Check the label or ask the depot."
        return {"result": "not_in_round", "message": msg, "parcel": None}
    if p["status"] in TERMINAL:
        return {"result": "done", "message": f"Already {label(p['status']).lower()}.", "parcel": parcel_public(p)}
    if p.get("loadedAt"):
        return {"result": "duplicate", "message": "Already scanned onto the van.", "parcel": parcel_public(p)}
    await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"loadedAt": now_iso(), "loadedBy": driver["id"]}})
    await _event("load", f"{code} scanned onto van by {driver.get('name')}", driver["id"], p)
    p = await db().courier_parcels.find_one({"id": p["id"]})
    loaded = await db().courier_parcels.count_documents({"roundId": round_id, "loadedAt": {"$ne": None}})
    total = await db().courier_parcels.count_documents({"roundId": round_id})
    return {"result": "loaded", "message": f"On the van ({loaded}/{total}).", "parcel": parcel_public(p), "loaded": loaded, "total": total}


@router.get("/driver/scan-lookup")
async def driver_scan_lookup(barcode: str, driver=Depends(driver_dep)):
    """Standalone 'Scan Parcels' tab: find a parcel across the driver's routes and say what can be done with it."""
    code = (barcode or "").strip().upper()
    if not code:
        raise HTTPException(400, "Empty barcode")
    rounds = await db().courier_rounds.find({"driverId": driver["id"]}, {"_id": 0}).to_list(200)
    by_id = {r["id"]: r for r in rounds}
    parcels = await db().courier_parcels.find({"barcode": code, "roundId": {"$in": list(by_id)}}, {"pod": 0}).to_list(10)
    if not parcels:
        exists = await db().courier_parcels.find_one({"barcode": code}, {"_id": 0, "status": 1})
        raise HTTPException(404, "This parcel isn't on any of your routes." if exists else "No parcel found with that barcode.")
    parcels.sort(key=lambda p: (p["status"] in TERMINAL, by_id[p["roundId"]].get("deliveryDate") or ""))
    p = parcels[0]
    r = by_id[p["roundId"]]
    stage = r.get("dispatchStage")
    actions = []
    if stage == "driver_accepted" and not p.get("loadedAt") and p["status"] == "allocated":
        actions.append("load")
    if stage == "dispatched" and p["status"] in ("allocated", "out_for_delivery"):
        actions += ["deliver", "fail"]
    return {"parcel": parcel_public(p), "round": {k: r.get(k) for k in ("id", "partnerRouteId", "areaCode", "zoneName", "deliveryDate", "dispatchStage", "partnerName")},
            "roundStageLabel": ROUND_STAGES.get(stage, stage), "actions": actions, "podTypes": POD_TYPES, "failReasons": FAIL_REASONS}


async def _driver_parcel(parcel_id: str, driver: dict) -> dict:
    p = await _get_parcel(parcel_id)
    if not p.get("roundId"):
        raise HTTPException(404, "Parcel not found")
    r = await db().courier_rounds.find_one({"id": p["roundId"]})
    if not r or r.get("driverId") != driver["id"]:
        raise HTTPException(404, "Parcel not found")
    if r.get("dispatchStage") != "dispatched":
        raise HTTPException(400, "Start the route before recording deliveries.")
    if p["status"] not in ("allocated", "out_for_delivery"):
        raise HTTPException(400, f"This parcel is already {label(p['status']).lower()}.")
    return p


async def _store_data_url(data_url: str, parcel_id: str, doc_type: str, filename: str) -> Optional[str]:
    try:
        rec = await _d["store_bytes"](_d["decode_data_url"](data_url), filename, "parcel", parcel_id, doc_type)
        return rec["id"]
    except Exception as e:  # noqa: BLE001
        logger.warning("POD upload failed for %s: %s", parcel_id, e)
        return None


@router.post("/driver/parcels/{parcel_id}/deliver")
async def driver_deliver(parcel_id: str, data: DeliverInput, driver=Depends(driver_dep)):
    p = await _driver_parcel(parcel_id, driver)
    if data.podType not in POD_TYPES:
        raise HTTPException(400, "Invalid proof-of-delivery type")
    if data.podType == "photo" and not data.photos:
        raise HTTPException(400, "Take a photo of the parcel at the address.")
    if data.podType == "signature" and not data.signaturePaths:
        raise HTTPException(400, "Ask the recipient to sign.")
    if data.podType in ("safe_place", "neighbour") and not (data.note.strip() or data.signedBy.strip()):
        raise HTTPException(400, "Enter the neighbour's name / door number." if data.podType == "neighbour" else "Say where you left it.")
    photo_ids = [fid for fid in [await _store_data_url(u, parcel_id, "pod-photo", f"pod-{i}.jpg") for i, u in enumerate(data.photos[:4])] if fid]
    pod = {"podType": data.podType, "podLabel": POD_TYPES[data.podType], "signedBy": data.signedBy.strip(), "note": data.note.strip(),
           "photos": photo_ids, "signaturePaths": data.signaturePaths[:200], "lat": data.lat, "lng": data.lng,
           "barcodeVerified": data.barcodeVerified, "at": now_iso(), "driverId": driver["id"], "driverName": driver.get("name")}
    p = await _set_status(p, "delivered", driver["id"], POD_TYPES[data.podType], {"pod": pod, "deliveredAt": pod["at"]})
    return parcel_public(p)


@router.post("/driver/parcels/{parcel_id}/fail")
async def driver_fail(parcel_id: str, data: FailInput, driver=Depends(driver_dep)):
    p = await _driver_parcel(parcel_id, driver)
    if data.reason not in FAIL_REASONS:
        raise HTTPException(400, "Invalid reason")
    photo_id = await _store_data_url(data.photo, parcel_id, "fail-photo", "fail.jpg") if data.photo else None
    attempt = {"reason": data.reason, "reasonLabel": FAIL_REASONS[data.reason], "note": data.note.strip(), "photo": photo_id,
               "lat": data.lat, "lng": data.lng, "at": now_iso(), "driverId": driver["id"], "driverName": driver.get("name")}
    p = await _set_status(p, "failed", driver["id"], FAIL_REASONS[data.reason], {"failReason": data.reason, "lastAttempt": attempt})
    await db().courier_parcels.update_one({"id": parcel_id}, {"$push": {"failedAttempts": attempt}})
    return parcel_public(await _get_parcel(parcel_id))


# ======================= PUBLIC TRACKING =======================
def _tracking_view(p: dict) -> dict:
    status = p.get("status", "expected")
    pod = p.get("pod") or {}
    base = _d.get("public_base_url", "").rstrip("/")
    token = p["trackingToken"]
    public_steps = ["expected", "received", "allocated", "out_for_delivery", "delivered"]
    timeline = [{"status": h["status"], "label": h.get("label") or label(h["status"]), "at": h["at"],
                 "note": h.get("note") if h["status"] in ("failed", "delivered") else ""}
                for h in p.get("statusHistory", []) if h["status"] not in ("sorted",)]
    recipient = (p.get("recipient") or "").split(" ")[0]
    return {
        "barcode": p["barcode"], "status": status, "statusLabel": label(status), "statusAt": p.get("statusAt"),
        "partnerName": p.get("partnerName") or "StreamVans", "deliveryDate": p.get("deliveryDate"),
        "recipientHint": recipient, "postcodeHint": (p.get("postcode") or "")[:4].strip(),
        "eta": p.get("eta"), "attempts": p.get("attempts", 0), "steps": public_steps, "timeline": timeline,
        "failReason": FAIL_REASONS.get(p.get("failReason") or "", None) if status == "failed" else None,
        "pod": ({"type": pod.get("podType"), "label": pod.get("podLabel"), "signedBy": pod.get("signedBy"), "note": pod.get("note"),
                 "at": pod.get("at"), "signaturePaths": pod.get("signaturePaths") or [],
                 "photos": [f"{base}/api/courier/track/{token}/photo/{fid}" for fid in pod.get("photos", [])],
                 "photoIds": pod.get("photos", []), "location": {"lat": pod.get("lat"), "lng": pod.get("lng")} if pod.get("lat") else None}
                if status == "delivered" and pod else None),
    }


@router.get("/track/{token}")
async def track(token: str):
    p = await db().courier_parcels.find_one({"trackingToken": token})
    if not p:
        # Allow tracking by barcode too (what's printed on the label the recipient holds).
        p = await db().courier_parcels.find_one({"barcode": token.strip().upper()})
    if not p:
        raise HTTPException(404, "We couldn't find a parcel for that tracking code.")
    return _tracking_view(p)


@router.get("/track/{token}/photo/{file_id}")
async def track_photo(token: str, file_id: str):
    p = await db().courier_parcels.find_one({"trackingToken": token})
    if not p or file_id not in (p.get("pod") or {}).get("photos", []):
        raise HTTPException(404, "Photo not found")
    rec = await db().files.find_one({"id": file_id})
    if not rec:
        raise HTTPException(404, "Photo not found")
    content, ctype = _d["get_object"](rec["storage_path"])
    return Response(content=content, media_type=rec.get("content_type", ctype))


# ======================= DEMO SEED (Apple review / demo logins only) =======================
async def seed_demo(review_driver_id: str = "DRV-REVIEW001"):
    """Idempotent sample batch with a route assigned to the review driver so scanning/POD can be demoed."""
    # Settings baseline so the checklist is satisfied out of the box (Dundee Hub + Dundee delivery area).
    if not await db().courier_depots.find_one({"id": DEFAULT_DEPOT["id"]}):
        await db().courier_depots.insert_one({**DEFAULT_DEPOT, "address": "Dundee", "postcode": "DD1", "createdAt": now_iso()})
    if not await db().courier_areas.find_one({"id": "AREA-DUNDEE"}):
        await db().courier_areas.insert_one({"id": "AREA-DUNDEE", "name": "Dundee & Broughty Ferry", "postcodes": ["DD1", "DD2", "DD3", "DD4", "DD5"],
                                             "depotId": DEFAULT_DEPOT["id"], "createdAt": now_iso()})
    if await db().courier_batches.find_one({"id": "BT-REVIEW001"}):
        # keep the demo route on today's date so it always shows under 'today'
        today = today_iso()
        await db().courier_batches.update_one({"id": "BT-REVIEW001"}, {"$set": {"deliveryDate": today}})
        await db().courier_rounds.update_many({"batchId": "BT-REVIEW001"}, {"$set": {"deliveryDate": today}})
        await db().courier_parcels.update_many({"batchId": "BT-REVIEW001"}, {"$set": {"deliveryDate": today}})
        return
    today = today_iso()
    partner = {"id": "PRT-REVIEW001", "name": "Northline Parcels", "code": "NLP", "contactEmail": "ops@northline.example", "createdAt": now_iso(), "demo": True}
    await db().courier_partners.update_one({"id": partner["id"]}, {"$set": partner}, upsert=True)
    batch = {"id": "BT-REVIEW001", "partnerId": partner["id"], "partnerName": partner["name"], "depotId": DEFAULT_DEPOT["id"],
             "depotName": DEFAULT_DEPOT["name"], "deliveryDate": today, "reference": "NLP-DEMO-01", "expectedParcels": 0,
             "stage": "routed", "notes": "Sample partner manifest", "createdAt": now_iso(), "createdBy": "seed", "demo": True}
    await db().courier_batches.insert_one(batch)
    rows = [
        ("NLP100001", "Sarah Mitchell", "12 Perth Road", "DD1 4JS", "07700900201", "Ring bell twice"),
        ("NLP100002", "Sarah Mitchell", "12 Perth Road", "DD1 4JS", "07700900201", ""),
        ("NLP100003", "Tom Barclay", "48 Blackness Avenue", "DD2 1EU", "07700900202", "Leave in porch if out"),
        ("NLP100004", "Priya Nair", "7 Magdalen Yard Road", "DD2 1BG", "07700900203", ""),
        ("NLP100005", "Alan Reid", "3 Gray Street, Broughty Ferry", "DD5 2BJ", "07700900204", "Flat 2 — intercom"),
        ("NLP100006", "Megan Ross", "21 Brook Street, Broughty Ferry", "DD5 1DJ", "07700900205", ""),
    ]
    await _import_parcels(batch, [dict(zip(["barcode", "recipient", "address", "postcode", "phone", "notes"], r)) for r in rows], "seed")
    parcels = await db().courier_parcels.find({"batchId": batch["id"]}).sort("barcode", 1).to_list(20)
    for p in parcels:
        await _set_status(p, "received", "seed", "", {"receivedAt": now_iso()})
        await _set_status(p, "sorted", "seed", f"area {p['areaCode']}")
    driver = await db().drivers.find_one({"id": review_driver_id})
    r = {"id": "RND-REVIEW001", "batchId": batch["id"], "partnerId": partner["id"], "partnerName": partner["name"],
         "partnerRouteId": "NLP-DEMO-01-01", "areaCode": "DD", "zoneName": "Dundee West & Ferry", "deliveryDate": today,
         "depot": DEFAULT_DEPOT, "driverId": review_driver_id, "driverName": (driver or {}).get("name", "Apple Review"),
         "dispatchStage": "driver_accepted", "createdAt": now_iso(), "assignedAt": now_iso(), "demo": True}
    await db().courier_rounds.insert_one(r)
    for seq, p in enumerate(parcels, start=1):
        await db().courier_parcels.update_one({"id": p["id"]}, {"$set": {"roundId": r["id"], "stopSeq": seq}})
        await _set_status(p, "allocated", "seed", "route NLP-DEMO-01-01")
    logger.info("Courier demo seeded (batch BT-REVIEW001, route RND-REVIEW001)")
