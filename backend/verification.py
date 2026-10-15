"""StreamVans — driver verification: document checklist, statuses and the verified badge rule.

Document statuses: missing · submitted · under_review · approved · rejected · expired.
The OVERALL "verified" badge must reflect recorded approvals of every required document,
unless staff record an authorised manual exception (who / when / why).
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

DOC_TYPES: List[Dict[str, Any]] = [
    {"key": "licence", "label": "Driving licence", "hint": "Front of your photocard licence", "required": True, "expires": True},
    {"key": "id_right_to_work", "label": "Photo ID / right to work", "hint": "Passport, BRP or share code letter", "required": True, "expires": False},
    {"key": "insurance", "label": "Hire & reward insurance", "hint": "Certificate showing hire & reward cover", "required": True, "expires": True},
    {"key": "goods_in_transit", "label": "Goods in transit insurance", "hint": "Minimum £10,000 cover", "required": True, "expires": True},
    {"key": "public_liability", "label": "Public liability insurance", "hint": "Certificate / schedule page", "required": True, "expires": True},
    {"key": "mot", "label": "MOT certificate", "hint": "Current MOT for the delivery vehicle", "required": True, "expires": True},
    {"key": "vehicle_photo", "label": "Vehicle photos", "hint": "Front + side showing the registration", "required": True, "expires": False},
]
DOC_KEYS = {d["key"] for d in DOC_TYPES}

# Older uploads used free-text labels; map them onto the canonical checklist keys.
LEGACY_ALIASES = {
    "driving licence": "licence", "licence": "licence", "license": "licence",
    "id / right to work": "id_right_to_work", "id": "id_right_to_work", "right to work": "id_right_to_work", "id_right_to_work": "id_right_to_work",
    "insurance": "insurance", "hire & reward insurance": "insurance",
    "goods in transit": "goods_in_transit", "goods_in_transit": "goods_in_transit",
    "public liability": "public_liability", "public_liability": "public_liability",
    "mot certificate": "mot", "mot": "mot",
    "vehicle photo": "vehicle_photo", "vehicle photos": "vehicle_photo", "vehicle_photo": "vehicle_photo",
    "v5 / logbook": "v5", "v5": "v5",
}
DOC_STATUSES = ("submitted", "under_review", "approved", "rejected", "expired")
DRIVER_STATUSES = ("pending", "verified", "rejected", "suspended")


def normalise_doc_type(raw: str) -> str:
    key = (raw or "").strip()
    return LEGACY_ALIASES.get(key.lower(), key.lower().replace(" ", "_") or "other")


def _today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def effective_status(doc: Dict[str, Any]) -> str:
    st = doc.get("status") or "submitted"
    if st == "approved" and doc.get("expiresAt") and str(doc["expiresAt"])[:10] < _today():
        return "expired"
    return st


def checklist(driver: Dict[str, Any]) -> List[Dict[str, Any]]:
    """One row per canonical document type with the LATEST upload and its effective status."""
    docs = driver.get("documents") or []
    latest: Dict[str, Dict[str, Any]] = {}
    counts: Dict[str, int] = {}
    for d in docs:
        k = normalise_doc_type(d.get("type"))
        counts[k] = counts.get(k, 0) + 1
        if k not in latest or (d.get("uploadedAt") or "") >= (latest[k].get("uploadedAt") or ""):
            latest[k] = d
    rows = []
    for t in DOC_TYPES:
        d = latest.get(t["key"])
        rows.append({
            **t,
            "status": effective_status(d) if d else "missing",
            "doc": ({"fileId": d.get("fileId"), "uploadedAt": d.get("uploadedAt"), "expiresAt": d.get("expiresAt"),
                     "reason": d.get("reason"), "reviewedAt": d.get("reviewedAt"), "reviewedBy": d.get("reviewedBy"),
                     "originalFilename": d.get("originalFilename")} if d else None),
            "uploads": counts.get(t["key"], 0),
        })
    return rows


def summary(driver: Dict[str, Any]) -> Dict[str, Any]:
    rows = checklist(driver)
    required = [r for r in rows if r["required"]]
    approved = [r for r in required if r["status"] == "approved"]
    blockers = [r["label"] for r in required if r["status"] != "approved"]
    exc = driver.get("verificationException")
    status = driver.get("status")
    return {
        "requiredTotal": len(required), "approved": len(approved), "allApproved": not blockers,
        "blockers": blockers,
        "awaitingReview": [r["label"] for r in rows if r["status"] in ("submitted", "under_review")],
        "exception": exc,
        # "verified" is only honest when every required doc is approved OR an exception is on record.
        "badgeConsistent": status != "verified" or not blockers or bool(exc),
        "coverage": "Identity, driving licence, hire & reward, goods-in-transit and public liability insurance, MOT and vehicle photos.",
    }


def can_verify(driver: Dict[str, Any]) -> Optional[str]:
    """None if the driver may be marked verified; otherwise the blocking message."""
    s = summary(driver)
    if s["allApproved"]:
        return None
    return "Not all required documents are approved: " + ", ".join(s["blockers"])
