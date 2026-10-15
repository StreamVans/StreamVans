"""Driver accounts, Stripe Connect, bidding, job status flow, live location, stats, shifts, reviews."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


# ================= MARKETPLACE: DRIVER AUTH =================
@router.post("/drivers/register")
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


@router.post("/drivers/login")
async def driver_login(data: DriverLoginInput):
    email = data.email.lower().strip()
    driver = await db.drivers.find_one({"email": email})
    if not driver or not verify_password(data.password, driver.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"token": create_driver_token(driver["id"], email), "driver": driver_public(driver)}


@router.get("/drivers/me")
async def driver_me(driver: dict = Depends(get_current_driver)):
    return driver_public(driver)


class ConnectOnboardInput(BaseModel):
    origin_url: str


@router.post("/drivers/connect/onboard")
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


@router.get("/drivers/connect/status")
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


@router.post("/drivers/connect/login-link")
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


# ---------------- Bidding (drivers) ----------------
@router.post("/jobs/{job_id}/bids")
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


@router.get("/drivers/my-bids")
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


@router.get("/drivers/my-jobs")
async def my_jobs(driver: dict = Depends(get_current_driver)):
    """Jobs assigned to this driver (won + paid): full address + customer contact unlocked."""
    jobs = await db.jobs.find(
        {"assignedDriverId": driver["id"]}, {"_id": 0, "customerToken": 0}
    ).sort("createdAt", -1).to_list(500)
    return jobs


@router.patch("/jobs/{job_id}/driver-status")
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


# ---------------- Live location (driver -> customer) ----------------
@router.post("/jobs/{job_id}/location")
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


@router.post("/jobs/{job_id}/driver-dispute")
async def raise_driver_dispute(job_id: str, data: DriverDisputeInput, driver: dict = Depends(get_current_driver)):
    job = await db.jobs.find_one({"id": job_id})
    if not job or job.get("assignedDriverId") != driver["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    if (job.get("dispute") or {}).get("status") == "open":
        raise HTTPException(status_code=400, detail="A dispute is already open for this job.")
    await _open_dispute(job, "driver", data.reason)
    return {"ok": True}


@router.delete("/drivers/me")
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


@router.patch("/drivers/availability")
async def set_availability(data: AvailabilityInput, driver: dict = Depends(get_current_driver)):
    await db.drivers.update_one({"id": driver["id"]}, {"$set": {"online": data.online}})
    return {"ok": True, "online": data.online}


# ---------------- Driver performance stats ----------------
@router.get("/drivers/stats")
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


@router.delete("/jobs/{job_id}/bids/me")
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


@router.get("/jobs/available")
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


@router.get("/drivers/{driver_id}/reviews")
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


# ---------------- Driver shifts (check-in / check-out) ----------------
@router.get("/drivers/shift")
async def driver_shift(driver=Depends(get_current_driver)):
    today = datetime.now(timezone.utc).date().isoformat()
    s = await db.shifts.find_one({"driverId": driver["id"], "date": today}, {"_id": 0})
    return {"date": today, "shift": s, "onShift": bool(s and not s.get("checkedOutAt"))}


@router.post("/drivers/shift/check-in")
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


@router.post("/drivers/shift/check-out")
async def driver_check_out(driver=Depends(get_current_driver)):
    today = datetime.now(timezone.utc).date().isoformat()
    s = await db.shifts.find_one({"driverId": driver["id"], "date": today})
    if not s or s.get("checkedOutAt"):
        raise HTTPException(status_code=400, detail="You're not checked in.")
    out = now_iso()
    mins = int((datetime.fromisoformat(out) - datetime.fromisoformat(s["checkedInAt"])).total_seconds() // 60)
    await db.shifts.update_one({"id": s["id"]}, {"$set": {"checkedOutAt": out, "minutes": mins}})
    return {"ok": True, "shift": clean(await db.shifts.find_one({"id": s["id"]})), "onShift": False}
