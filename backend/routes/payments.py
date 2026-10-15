"""Stripe Checkout sessions, status polling and the Stripe webhook."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


# ---------------- Payments (real Stripe — Checkout + Connect on merchant account) ----------------
@router.post("/payments/checkout/session")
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


@router.get("/payments/checkout/status/{session_id}")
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


@router.post("/webhook/stripe")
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
