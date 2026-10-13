"""StreamVans — Twilio SMS + WhatsApp messaging.

Best-effort, never blocks or raises into business flows. Every attempt is logged in `db.messages`
(channel, status, Twilio SID, error) so staff can audit it in Admin → More → Messages log.
Channel "auto": try WhatsApp first (if a WhatsApp sender is configured), fall back to SMS on any
WhatsApp error (unregistered sender, recipient not opted in, outside 24h window, …).
Delivery status is updated via the Twilio status callback (POST /api/webhooks/twilio/status).

Disabled safely when TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN are missing (logged as "skipped").
"""
import asyncio
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)

_client = None
_db = None
PUBLIC_BASE_URL = ""

KINDS = {
    "parcel_out_for_delivery": "Parcel out for delivery", "parcel_delivered": "Parcel delivered", "parcel_failed": "Delivery attempted",
    "booking_received": "Booking received", "booking_confirmed": "Booking confirmed", "booking_cancelled": "Booking cancelled",
    "booking_paid": "Payment received", "booking_reminder": "Day-before reminder",
    "job_driver_assigned": "Driver assigned", "job_status": "Job status update", "job_reminder": "Day-before reminder", "job_reactivated_customer": "Job live again",
    "driver_route_assigned": "Route assigned", "driver_job_reactivated": "Job reactivated", "driver_bid_won": "Bid accepted",
    "admin_price_change": "Website price change (staff)", "admin_test": "Staff alert test",
    "test": "Test message",
}


def bind(db, public_base_url: str = ""):
    global _db, PUBLIC_BASE_URL
    _db = db
    PUBLIC_BASE_URL = (public_base_url or "").rstrip("/")


def _cfg(key: str, default: str = "") -> str:
    return (os.environ.get(key) or default).strip()


def configured() -> bool:
    return bool(_cfg("TWILIO_ACCOUNT_SID") and _cfg("TWILIO_AUTH_TOKEN") and (_cfg("TWILIO_SMS_FROM") or _cfg("TWILIO_MESSAGING_SERVICE_SID")))


def client():
    global _client
    if _client is None and configured():
        from twilio.rest import Client  # lazy: keeps import cost off the hot path
        _client = Client(_cfg("TWILIO_ACCOUNT_SID"), _cfg("TWILIO_AUTH_TOKEN"))
    return _client


def whatsapp_from() -> str:
    w = _cfg("TWILIO_WHATSAPP_FROM")
    if w and not w.startswith("whatsapp:"):
        w = f"whatsapp:{w}"
    return w


def normalise_phone(raw: Optional[str], default_cc: str = "44") -> Optional[str]:
    """UK-friendly E.164: '07555 707685' → '+447555707685'; '+44…' / '0044…' pass through."""
    if not raw:
        return None
    s = re.sub(r"[^\d+]", "", str(raw).replace("whatsapp:", ""))
    if not s:
        return None
    if s.startswith("00"):
        s = "+" + s[2:]
    if s.startswith("+"):
        digits = s[1:]
        return f"+{digits}" if 8 <= len(digits) <= 15 else None
    if s.startswith("0"):
        s = default_cc + s[1:]
    elif not s.startswith(default_cc):
        s = default_cc + s
    return f"+{s}" if 10 <= len(s) <= 15 else None


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _status_callback() -> Optional[str]:
    return f"{PUBLIC_BASE_URL}/api/webhooks/twilio/status" if PUBLIC_BASE_URL.startswith("https://") else None


def _send_sync(to: str, body: str, channel: str) -> Dict[str, Any]:
    """Blocking Twilio call for one channel. Returns {sid, status} or raises."""
    c = client()
    kwargs: Dict[str, Any] = {"body": body[:1500]}
    cb = _status_callback()
    if cb:
        kwargs["status_callback"] = cb
    if channel == "whatsapp":
        kwargs["from_"] = whatsapp_from()
        kwargs["to"] = f"whatsapp:{to}"
    else:
        svc = _cfg("TWILIO_MESSAGING_SERVICE_SID")
        if svc:
            kwargs["messaging_service_sid"] = svc
        else:
            kwargs["from_"] = _cfg("TWILIO_SMS_FROM")
        kwargs["to"] = to
    msg = c.messages.create(**kwargs)
    return {"sid": msg.sid, "status": msg.status}


async def send_message(to_raw: Optional[str], body: str, kind: str = "test", channel: str = "auto",
                       ref: Optional[Dict[str, Any]] = None, audience: str = "customer") -> Dict[str, Any]:
    """Send + log. channel: auto | sms | whatsapp. Never raises."""
    rec: Dict[str, Any] = {"id": f"MSG-{uuid.uuid4().hex[:10].upper()}", "at": now_iso(), "kind": kind, "kindLabel": KINDS.get(kind, kind),
                           "audience": audience, "toRaw": to_raw, "to": normalise_phone(to_raw), "body": body[:1500],
                           "requestedChannel": channel, "channel": None, "sid": None, "status": "skipped", "error": None,
                           "ref": ref or {}, "attempts": []}
    if not rec["to"]:
        rec["error"] = "No valid phone number"
    elif not configured():
        rec["error"] = "Twilio not configured"
    elif not body.strip():
        rec["error"] = "Empty message"
    else:
        order = ["whatsapp", "sms"] if channel == "auto" and whatsapp_from() else ["sms"] if channel in ("auto", "sms") else ["whatsapp"]
        for ch in order:
            try:
                res = await asyncio.to_thread(_send_sync, rec["to"], body, ch)
                rec.update({"channel": ch, "sid": res["sid"], "status": res["status"] or "queued", "error": None})
                rec["attempts"].append({"channel": ch, "ok": True, "sid": res["sid"], "at": now_iso()})
                break
            except Exception as e:  # noqa: BLE001
                err = str(e)[:300]
                rec["attempts"].append({"channel": ch, "ok": False, "error": err, "at": now_iso()})
                rec.update({"channel": ch, "status": "failed", "error": err})
                logger.warning("Twilio %s to %s failed (%s): %s", ch, rec["to"], kind, err)
    if _db is not None:
        try:
            await _db.sms_messages.insert_one(dict(rec))
        except Exception as e:  # noqa: BLE001
            logger.warning("message log insert failed: %s", e)
    rec.pop("_id", None)
    return rec


def fire(coro):
    """Schedule a send from sync/async code without awaiting it."""
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(coro)
    except RuntimeError:
        asyncio.run(coro)


# ---------------- Templates (plain text; WhatsApp business-initiated needs approved templates in production) ----------------
SIGN = " — StreamVans"


def t_parcel(status: str, parcel: Dict[str, Any], note: str = "") -> Optional[str]:
    code = parcel.get("barcode")
    partner = parcel.get("partnerName") or "StreamVans"
    link = f" Track: {PUBLIC_BASE_URL}/track/{parcel.get('trackingToken')}" if PUBLIC_BASE_URL and parcel.get("trackingToken") else ""
    if status == "out_for_delivery":
        return f"Your {partner} parcel {code} is out for delivery today with StreamVans.{link}"
    if status == "delivered":
        return f"Delivered: your {partner} parcel {code} ({note or 'proof of delivery recorded'}).{link}"
    if status == "failed":
        return f"We tried to deliver your {partner} parcel {code} today but couldn't ({note or 'no answer'}). We'll re-attempt or it returns to our depot.{link}"
    return None


def t_booking(event: str, b: Dict[str, Any]) -> Optional[str]:
    ref = b.get("id")
    when = f"{b.get('date')} {b.get('slot') or ''}".strip()
    if event == "received":
        return f"Thanks {str(b.get('customerName') or '').split(' ')[0] or 'there'}, we've received your StreamVans booking {ref} ({b.get('package')}) for {when}. We'll confirm shortly.{SIGN}"
    if event == "confirmed":
        return f"Confirmed: booking {ref} ({b.get('package')}) on {when}. Questions? Call 01382 699 500.{SIGN}"
    if event == "cancelled":
        return f"Your StreamVans booking {ref} on {when} has been cancelled. If this is unexpected, call 01382 699 500.{SIGN}"
    if event == "paid":
        return f"Payment received for booking {ref} — thank you. See you on {when}.{SIGN}"
    if event == "reminder":
        return f"Reminder: your StreamVans booking {ref} ({b.get('package')}) is tomorrow, {when}. Pickup: {b.get('pickup') or ''}.{SIGN}"
    return None


def t_job(event: str, j: Dict[str, Any], extra: Dict[str, Any] | None = None) -> Optional[str]:
    extra = extra or {}
    ref = j.get("id")
    if event == "driver_assigned":
        return f"Your StreamVans job {ref} ({j.get('jobType')}) is booked with driver {extra.get('driverName') or 'your driver'} for {j.get('date')}. Track it in the app.{SIGN}"
    if event == "status":
        labels = {"en_route": "your driver is on the way", "loading": "loading has started", "delivered": "delivered — please confirm in the app", "completed": "completed. Thank you!"}
        return f"Job {ref}: {labels.get(extra.get('status'), str(extra.get('status')).replace('_', ' '))}.{SIGN}"
    if event == "reminder":
        return f"Reminder: your StreamVans job {ref} ({j.get('jobType')}) is tomorrow, {j.get('date')} {j.get('timePreference') or ''}.{SIGN}"
    if event == "reactivated":
        return f"Your StreamVans job {ref} ({j.get('jobType')}) is live again for {j.get('date')} — drivers can bid now.{SIGN}"
    return None


def t_driver(event: str, extra: Dict[str, Any]) -> Optional[str]:
    if event == "route_assigned":
        return f"New route {extra.get('routeId')} ({extra.get('area')}) assigned to you for {extra.get('date')} — open the StreamVans driver app to start.{SIGN}"
    if event == "job_reactivated":
        return f"Job Reactivated: Available Now. A StreamVans delivery job ({extra.get('jobType')}, {extra.get('date')}) is open for bids — check your app.{SIGN}"
    if event == "bid_won":
        return f"Your bid was accepted! Job {extra.get('jobId')} ({extra.get('jobType')}) on {extra.get('date')} is yours. Details in the StreamVans driver app.{SIGN}"
    return None


async def status_summary() -> Dict[str, Any]:
    out: Dict[str, Any] = {"configured": configured(), "smsFrom": _cfg("TWILIO_SMS_FROM"), "whatsappFrom": whatsapp_from(),
                           "messagingService": bool(_cfg("TWILIO_MESSAGING_SERVICE_SID")), "statusCallback": _status_callback()}
    if configured():
        try:
            def _fetch():
                c = client()
                bal = c.balance.fetch()
                acct = c.api.accounts(_cfg("TWILIO_ACCOUNT_SID")).fetch()
                return {"balance": round(float(bal.balance), 2), "currency": bal.currency, "accountName": acct.friendly_name, "accountStatus": acct.status}
            out.update(await asyncio.to_thread(_fetch))
        except Exception as e:  # noqa: BLE001
            out["error"] = str(e)[:200]
    if _db is not None:
        pipeline = [{"$group": {"_id": "$status", "n": {"$sum": 1}}}]
        counts: Dict[str, int] = {}
        async for row in _db.sms_messages.aggregate(pipeline):
            counts[row["_id"] or "unknown"] = row["n"]
        out["counts"] = counts
        out["total"] = sum(counts.values())
    return out
