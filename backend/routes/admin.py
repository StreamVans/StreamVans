"""Staff/admin: drivers, jobs, payouts/refunds/disputes, reporting, integrations, alerts, shifts, messaging."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.post("/admin/jobs/{job_id}/payout/approve")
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


# ================= ADMIN (staff) =================
@router.get("/admin/drivers")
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


@router.get("/admin/drivers/{driver_id}")
async def admin_driver_detail(driver_id: str, _: dict = Depends(require_staff)):
    d = await db.drivers.find_one({"id": driver_id}, {"password_hash": 0, "_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Driver not found")
    active_jobs = await db.jobs.find({"assignedDriverId": driver_id, "status": {"$in": ["accepted", "en_route", "loading", "delivered"]}},
                                     {"_id": 0, "id": 1, "jobType": 1, "status": 1, "date": 1, "dispatchReview": 1}).to_list(50)
    active_rounds = await db.courier_rounds.find({"driverId": driver_id, "dispatchStage": {"$in": ["driver_accepted", "dispatched"]}},
                                                 {"_id": 0, "id": 1, "partnerRouteId": 1, "deliveryDate": 1, "dispatchStage": 1, "dispatchReview": 1}).to_list(50)
    return {**driver_public(d), "activeJobs": active_jobs, "activeRounds": active_rounds}


@router.patch("/admin/drivers/{driver_id}/documents/{file_id}")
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


@router.patch("/admin/drivers/{driver_id}/status")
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


@router.get("/admin/jobs")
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


@router.get("/admin/jobs/{job_id}/bids")
async def admin_job_bids(job_id: str, _: dict = Depends(require_staff)):
    return await _bids_for_job(job_id)


@router.get("/admin/jobs/{job_id}")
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


@router.post("/admin/jobs/{job_id}/complete")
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


@router.post("/admin/jobs/{job_id}/cancel")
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


@router.post("/admin/jobs/{job_id}/archive")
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


@router.post("/admin/jobs/{job_id}/assign")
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


@router.delete("/admin/jobs/{job_id}")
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


@router.get("/admin/payouts")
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


@router.patch("/admin/jobs/{job_id}/payout")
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


@router.get("/admin/refunds")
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


@router.patch("/admin/jobs/{job_id}/refund")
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



@router.get("/admin/disputes")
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


@router.patch("/admin/jobs/{job_id}/dispute")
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


@router.patch("/admin/drivers/{driver_id}/featured")
async def admin_set_featured(driver_id: str, data: FeaturedInput, _: dict = Depends(require_staff)):
    res = await db.drivers.update_one({"id": driver_id}, {"$set": {"featured": data.featured}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Driver not found")
    return {"ok": True, "featured": data.featured}


@router.get("/admin/reporting")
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


@router.get("/admin/stripe-status")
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


@router.get("/admin/website-sync")
async def admin_website_sync_status(staff=Depends(require_staff)):
    """Is the app's pricing/services in sync with the live website? (auto-syncs every few minutes)"""
    out = website_sync.status()
    out["unreadPriceAlerts"] = await db.alerts.count_documents({"kind": "price_change", "read": False})
    return out


@router.post("/admin/website-sync/run")
async def admin_website_sync_run(staff=Depends(require_staff)):
    """Force an immediate pull of the website's packages, prices, vehicles and time slots."""
    return await website_sync.run_sync(db)


@router.get("/admin/alert-settings")
async def admin_alert_settings(staff=Depends(require_staff)):
    prefs = await get_alert_prefs()
    prefs["phoneNormalised"] = messaging.normalise_phone(prefs.get("phone"))
    prefs["twilioConfigured"] = messaging.configured()
    return prefs


@router.put("/admin/alert-settings")
async def admin_alert_settings_save(data: AlertPrefsInput, staff=Depends(require_staff)):
    if data.channel not in ("auto", "sms", "whatsapp"):
        raise HTTPException(status_code=400, detail="channel must be auto, sms or whatsapp")
    phone = data.phone.strip()
    if phone and not messaging.normalise_phone(phone):
        raise HTTPException(status_code=400, detail="Enter a valid UK/international mobile number, e.g. 07555 707685 or +447555707685")
    await db.settings.update_one({"key": ALERT_PREFS_KEY}, {"$set": {"phone": phone, "channel": data.channel, "smsEnabled": data.smsEnabled,
                                                                      "pushEnabled": data.pushEnabled, "updatedAt": now_iso(), "updatedBy": staff.get("sub")}}, upsert=True)
    return await admin_alert_settings(staff)


@router.post("/admin/alert-settings/test")
async def admin_alert_settings_test(staff=Depends(require_staff)):
    """Send a sample price-change alert through the configured channels so staff can confirm delivery."""
    sample = {"id": f"TEST-{uuid.uuid4().hex[:6].upper()}", "title": "Website pricing changed (test)",
              "body": "Removals · Small Van: £45 → £49/hr; Half Day slot added", "items": ["Removals · Small Van: £45 → £49/hr", "Time slot added: Half Day (up to 4 hours)"]}
    res = await price_change_fanout(sample)
    msg = res.get("message")
    if msg and msg["status"] in ("skipped", "failed"):
        raise HTTPException(status_code=400, detail=msg.get("error") or "Message could not be sent")
    return res


@router.get("/admin/jobs/{job_id}/reactivation-check")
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


@router.post("/admin/jobs/{job_id}/reactivate")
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


@router.get("/admin/shifts")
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


@router.get("/admin/alerts")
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


@router.post("/admin/alerts/{alert_id}/read")
async def admin_alert_read(alert_id: str, staff=Depends(require_staff)):
    if alert_id == "all":
        await db.alerts.update_many({"read": False}, {"$set": {"read": True, "readBy": staff.get("sub"), "readAt": now_iso()}})
    else:
        res = await db.alerts.update_one({"id": alert_id}, {"$set": {"read": True, "readBy": staff.get("sub"), "readAt": now_iso()}})
        if not res.matched_count:
            raise HTTPException(status_code=404, detail="Alert not found")
    return {"ok": True}


# ---------------- Twilio messaging: admin log, test send, status webhook ----------------
@router.get("/admin/messages")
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


@router.post("/admin/messages/test")
async def admin_message_test(data: TestMessageInput, staff=Depends(require_staff)):
    if data.channel not in ("auto", "sms", "whatsapp"):
        raise HTTPException(status_code=400, detail="channel must be auto, sms or whatsapp")
    rec = await messaging.send_message(data.to, data.body, "test", data.channel, {"by": staff.get("sub")}, audience="staff")
    if rec["status"] == "skipped":
        raise HTTPException(status_code=400, detail=rec.get("error") or "Message skipped")
    return rec


@router.post("/admin/messages/{message_id}/resend")
async def admin_message_resend(message_id: str, staff=Depends(require_staff)):
    m = await db.sms_messages.find_one({"id": message_id}, {"_id": 0})
    if not m:
        raise HTTPException(status_code=404, detail="Message not found")
    return await messaging.send_message(m.get("toRaw") or m.get("to"), m["body"], m["kind"], "sms" if m.get("channel") == "whatsapp" else "auto",
                                        {**(m.get("ref") or {}), "resendOf": message_id, "by": staff.get("sub")}, audience=m.get("audience", "customer"))


@router.post("/webhooks/twilio/status")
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
