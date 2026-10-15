"""Marketplace jobs (customer side): post, manage, accept bid, complete, review, dispute, cancel, chat."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.post("/jobs")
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


@router.get("/jobs/{job_id}/manage")
async def manage_job(job_id: str, token: str = Query(...)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("customerToken") != token:
        raise HTTPException(status_code=404, detail="Job not found")
    bids = await _bids_for_job(job_id)
    assigned = None
    if job.get("assignedDriverId"):
        assigned = await db.drivers.find_one({"id": job["assignedDriverId"]})
    return _job_customer_view(job, bids, assigned)


# ---------------- Accept bid + escrow payment (customer) ----------------
@router.post("/jobs/{job_id}/accept-bid")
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


@router.post("/jobs/{job_id}/confirm-complete")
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


@router.post("/jobs/{job_id}/review")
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


@router.post("/jobs/{job_id}/dispute")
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


@router.get("/jobs/{job_id}/chat")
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


@router.post("/jobs/{job_id}/chat")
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



@router.post("/jobs/{job_id}/cancel")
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
