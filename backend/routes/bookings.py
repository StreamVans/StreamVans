"""Direct bookings (website/app), admin status updates, blocks, recurring bookings."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.post("/bookings")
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


@router.post("/bookings/started")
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


@router.get("/bookings")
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


@router.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    doc = await db.bookings.find_one({"id": booking_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Booking not found")
    role, viewer = await _resolve_viewer(creds.credentials if creds else None)
    owner = role == "customer" and viewer and str(viewer.get("email", "")).lower() == str(doc.get("email", "")).lower()
    if role == "staff" or owner:
        return clean(doc)
    return _booking_redacted(clean(doc))


@router.post("/bookings/{booking_id}/resend-confirmation")
async def resend_confirmation(booking_id: str, background_tasks: BackgroundTasks, _: dict = Depends(require_staff)):
    booking = await db.bookings.find_one({"id": booking_id})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    background_tasks.add_task(send_booking_confirmation, clean(booking))
    if booking.get("paymentStatus") == "paid":
        background_tasks.add_task(send_payment_confirmation, clean(booking))
    return {"ok": True}


@router.patch("/bookings/{booking_id}/status")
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


@router.post("/blocks")
async def create_block(data: BlockInput, _: dict = Depends(require_staff)):
    block = {"id": f"BLK-{uuid.uuid4().hex[:8]}", "createdAt": now_iso(),
             "resource": data.resource, "date": data.date, "slot": data.slot,
             "note": data.note or "Blocked by staff", "status": "Blocked"}
    await db.blocks.insert_one(block)
    return clean(block)


@router.get("/blocks")
async def list_blocks(_: dict = Depends(require_staff)):
    projection = {"_id": 0, "id": 1, "resource": 1, "date": 1, "slot": 1, "note": 1, "createdAt": 1}
    docs = await db.blocks.find({}, projection).sort("createdAt", -1).to_list(1000)
    return [clean(d) for d in docs]


@router.delete("/blocks/{block_id}")
async def delete_block(block_id: str, _: dict = Depends(require_staff)):
    res = await db.blocks.delete_one({"id": block_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Block not found")
    return {"ok": True}


@router.post("/bookings/{booking_id}/repeat")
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
