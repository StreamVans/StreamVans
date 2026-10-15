"""Dev/demo seed data, Apple-review account, demo tagging, verification backfill and the day-before reminder loop."""
from core import *  # noqa: F401,F403


# ================= SEED (dev/demo data) =================
async def seed():
    """Idempotent demo data for local/dev testing of the mobile + web app."""
    try:
        if await db.customers.find_one({"email": "customer@streamvans.com"}):
            return
        logger.info("Seeding StreamVans demo data...")
        await db.customers.insert_one({
            "id": "CUS-DEMO0001", "name": "James Carter", "email": "customer@streamvans.com",
            "phone": "07700900002", "address": "12 Oak Lane, Dundee",
            "password_hash": hash_password("Customer123!"), "createdAt": now_iso(),
        })
        drv_verified = {
            "id": "DRV-DEMO0001", "name": "Mike Driver", "email": "driver@streamvans.com",
            "phone": "07700900003", "password_hash": hash_password("Driver123!"),
            "vehicleType": "Luton Van", "vehicleReg": "SV12 ABC", "vehicleMakeModel": "Ford Transit Luton",
            "businessName": "Mike's Removals", "coverageArea": "Dundee, Edinburgh, Glasgow",
            "yearsExperience": "8", "servicesOffered": "Removals, Logistics", "about": "Experienced mover.",
            "status": "verified", "documents": [], "rating": 4.8, "reviewCount": 12,
            "completedJobs": 24, "totalEarnings": 5400.0, "featured": True, "createdAt": now_iso(),
        }
        drv_pending = {
            "id": "DRV-DEMO0002", "name": "Tom Newman", "email": "tom@streamvans.com",
            "phone": "07700900009", "password_hash": hash_password("Driver123!"),
            "vehicleType": "Transit Van", "vehicleReg": "SV34 XYZ", "vehicleMakeModel": "Mercedes Sprinter",
            "coverageArea": "Perth, Dundee", "yearsExperience": "2", "servicesOffered": "Deliveries",
            "status": "pending", "documents": [], "rating": 0, "reviewCount": 0,
            "completedJobs": 0, "totalEarnings": 0.0, "featured": False, "createdAt": now_iso(),
        }
        await db.drivers.insert_many([drv_verified, drv_pending])
        future = (datetime.now(timezone.utc) + timedelta(days=5)).date().isoformat()
        jobs = [
            {"id": "JOB-DEMO0001", "jobType": "House Removal", "pickupArea": "DD1", "deliveryArea": "EH1",
             "pickupFull": "12 Oak Lane, Dundee DD1 2AB", "deliveryFull": "48 Elm Road, Edinburgh EH1 4DY",
             "date": future, "timePreference": "Morning", "itemDescription": "2-bed flat: sofa, fridge, boxes",
             "accessNotes": "2nd floor, no lift", "budget": "\u00a3250", "customerName": "James Carter",
             "customerEmail": "customer@streamvans.com", "customerPhone": "07700900002",
             "photos": [], "status": "open", "customerToken": "demotoken0001", "siteOrigin": PUBLIC_BASE_URL,
             "bidCount": 0, "paymentStatus": "unpaid", "assignedDriverId": None, "acceptedBidId": None,
             "createdAt": now_iso()},
            {"id": "JOB-DEMO0002", "jobType": "Single Item Delivery", "pickupArea": "DD2", "deliveryArea": "PH1",
             "pickupFull": "IKEA Dundee DD2 4TF", "deliveryFull": "9 Birch Ave, Perth PH1 3AA",
             "date": future, "timePreference": "Afternoon", "itemDescription": "Wardrobe (flat pack)",
             "accessNotes": "", "budget": "\u00a390", "customerName": "James Carter",
             "customerEmail": "customer@streamvans.com", "customerPhone": "07700900002",
             "photos": [], "status": "open", "customerToken": "demotoken0002", "siteOrigin": PUBLIC_BASE_URL,
             "bidCount": 0, "paymentStatus": "unpaid", "assignedDriverId": None, "acceptedBidId": None,
             "createdAt": now_iso()},
        ]
        await db.jobs.insert_many(jobs)
        logger.info("Seed complete.")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Seed skipped: {e}")


async def seed_review_account():
    """Idempotent Apple App Review account (review@streamvans.com / Review123!).

    One login works across all three portals — Customer, Driver (pre-verified,
    can bid) and Staff/Admin — and is pre-loaded with sample data so the
    reviewer never sees empty screens.
    """
    try:
        if await db.customers.find_one({"email": REVIEW_EMAIL}):
            return
        logger.info("Seeding Apple App Review account...")
        now = now_iso()
        pwd = hash_password(REVIEW_PASSWORD)
        await db.customers.insert_one({
            "id": "CUS-REVIEW001", "name": "Apple Review", "email": REVIEW_EMAIL,
            "phone": "07700900100", "address": "1 Review Street, Dundee DD1 1AA",
            "savedAddresses": [
                {"id": "ADR-REVIEW01", "label": "Home", "address": "1 Review Street, Dundee DD1 1AA"},
                {"id": "ADR-REVIEW02", "label": "Office", "address": "22 Castle Terrace, Edinburgh EH1 2EL"},
            ],
            "password_hash": pwd, "createdAt": now,
        })
        await db.drivers.update_one(
            {"email": REVIEW_EMAIL},
            {"$setOnInsert": {
                "id": "DRV-REVIEW001", "name": "Apple Review", "email": REVIEW_EMAIL,
                "phone": "07700900100", "password_hash": pwd,
                "vehicleType": "Luton Van", "vehicleReg": "RV26 IEW", "vehicleMakeModel": "Ford Transit Luton",
                "businessName": "Review Removals", "coverageArea": "Dundee, Edinburgh, Glasgow",
                "yearsExperience": "5", "servicesOffered": "Removals, Logistics",
                "about": "Dedicated App Store review account (driver side).",
                "status": "verified", "documents": [], "rating": 4.9, "reviewCount": 6,
                "completedJobs": 7, "totalEarnings": 1240.0, "featured": False, "createdAt": now,
            }},
            upsert=True,
        )

        # -- Confirmed website-style booking (populates customer "My Bookings") --
        pkg = find_package("Removals", "rem-2man")
        q = compute_quote(pkg, {"hours": 3})
        await db.bookings.insert_one({
            "id": "SV-REVIEW-0001", "createdAt": now, "customerName": "Apple Review",
            "email": REVIEW_EMAIL, "phone": "07700900100", "createdBy": "customer",
            "category": "Removals", "packageId": "rem-2man", "package": pkg["name"],
            "resource": pkg["resource"],
            "date": (datetime.now(timezone.utc) + timedelta(days=7)).date().isoformat(),
            "slot": TIME_SLOTS[0], "pickup": "1 Review Street, Dundee DD1 1AA",
            "dropoff": "22 Castle Terrace, Edinburgh EH1 2EL", "notes": "Sample booking for app review",
            "breakdown": q["breakdown"], "subtotal": q["subtotal"], "vat": q["vat"], "total": q["total"],
            "paymentChoice": "Pay on the day", "paymentStatus": "unpaid", "status": "Confirmed",
        })

        in_4_days = (datetime.now(timezone.utc) + timedelta(days=4)).date().isoformat()
        tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
        last_week = (datetime.now(timezone.utc) - timedelta(days=7)).date().isoformat()
        base = {"photos": [], "siteOrigin": PUBLIC_BASE_URL, "customerName": "Apple Review",
                "customerEmail": REVIEW_EMAIL, "customerPhone": "07700900100", "createdAt": now}

        # -- 1) Open marketplace job posted by the review customer, with a live bid to accept --
        job_open = {
            **base, "id": "JOB-REVIEW001", "jobType": "House Removal", "pickupArea": "DD1",
            "deliveryArea": "EH1", "pickupFull": "1 Review Street, Dundee DD1 1AA",
            "deliveryFull": "22 Castle Terrace, Edinburgh EH1 2EL", "date": in_4_days,
            "timePreference": "Morning", "itemDescription": "1-bed flat: bed, sofa, 10 boxes",
            "accessNotes": "Ground floor both ends", "budget": "\u00a3230", "status": "open",
            "customerToken": "reviewtoken0001", "bidCount": 0, "paymentStatus": "unpaid",
            "assignedDriverId": None, "acceptedBidId": None,
        }
        mike = await db.drivers.find_one({"email": "driver@streamvans.com"})
        if mike:
            await db.bids.insert_one({
                "id": "BID-REVIEW001", "jobId": "JOB-REVIEW001", "driverId": mike["id"],
                "driverName": mike.get("name"), "amount": 220.0,
                "message": "Happy to help \u2014 tail-lift Luton, blankets and straps included.",
                "etaText": "Arrive 9am", "status": "submitted", "createdAt": now,
            })
            job_open["bidCount"] = 1

        # -- 2) Paid escrow job assigned to the review driver (live status flow: en_route -> delivered) --
        job_active = {
            **base, "id": "JOB-REVIEW002", "jobType": "Single Item Delivery", "pickupArea": "DD2",
            "deliveryArea": "DD1", "pickupFull": "Unit 4, Kings Cross Rd, Dundee DD2 3PT",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": tomorrow,
            "timePreference": "Afternoon", "itemDescription": "3-seater sofa",
            "accessNotes": "", "budget": "\u00a3150", "status": "accepted",
            "customerToken": "reviewtoken0002", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "held", "payoutStatus": "held", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW002", "acceptedAmount": 150.0,
            "commission": round(150.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(150.0 * (1 - COMMISSION_RATE), 2), "paidAt": now,
        }
        await db.bids.insert_one({
            "id": "BID-REVIEW002", "jobId": "JOB-REVIEW002", "driverId": "DRV-REVIEW001",
            "driverName": "Apple Review", "amount": 150.0, "message": "Can collect tomorrow afternoon.",
            "etaText": "2pm pickup", "status": "accepted", "createdAt": now,
        })

        # -- 3) Completed job in the review driver's history --
        job_done = {
            **base, "id": "JOB-REVIEW003", "jobType": "Furniture Delivery", "pickupArea": "PH1",
            "deliveryArea": "DD1", "pickupFull": "5 Mill Street, Perth PH1 5HZ",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": last_week,
            "timePreference": "Morning", "itemDescription": "Dining table + 4 chairs",
            "accessNotes": "", "budget": "\u00a390", "status": "completed",
            "customerToken": "reviewtoken0003", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "held", "payoutStatus": "due", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW003", "acceptedAmount": 90.0,
            "commission": round(90.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(90.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": now, "completedAt": now,
        }
        await db.bids.insert_one({
            "id": "BID-REVIEW003", "jobId": "JOB-REVIEW003", "driverId": "DRV-REVIEW001",
            "driverName": "Apple Review", "amount": 90.0, "message": "Done many Perth-Dundee runs.",
            "etaText": "Morning slot", "status": "accepted", "createdAt": now,
        })
        # -- Rated history jobs (drive the driver stats/rating trend demo) --
        month_ago = (datetime.now(timezone.utc) - timedelta(days=32)).isoformat()
        two_months = (datetime.now(timezone.utc) - timedelta(days=61)).isoformat()
        job_hist1 = {
            **base, "id": "JOB-REVIEW004", "jobType": "Flat Removal", "pickupArea": "DD4",
            "deliveryArea": "DD1", "pickupFull": "8 Pitkerro Rd, Dundee DD4 8ES",
            "deliveryFull": "1 Review Street, Dundee DD1 1AA", "date": month_ago[:10],
            "timePreference": "Morning", "itemDescription": "Studio flat contents",
            "accessNotes": "", "budget": "\u00a3120", "status": "completed",
            "customerToken": "reviewtoken0004", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "released", "payoutStatus": "paid", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW005", "acceptedAmount": 120.0,
            "commission": round(120.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(120.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": month_ago, "completedAt": month_ago,
            "reviewed": True, "rating": 5, "review": "Brilliant — quick and careful.", "reviewedAt": month_ago,
        }
        job_hist2 = {
            **base, "id": "JOB-REVIEW005", "jobType": "Appliance Delivery", "pickupArea": "DD2",
            "deliveryArea": "PH2", "pickupFull": "Unit 2, Camperdown Rd, Dundee DD2 3AA",
            "deliveryFull": "14 South St, Perth PH2 8PG", "date": two_months[:10],
            "timePreference": "Afternoon", "itemDescription": "Washing machine + dryer",
            "accessNotes": "", "budget": "\u00a380", "status": "completed",
            "customerToken": "reviewtoken0005", "bidCount": 1, "paymentStatus": "paid",
            "escrowStatus": "released", "payoutStatus": "paid", "assignedDriverId": "DRV-REVIEW001",
            "acceptedBidId": "BID-REVIEW006", "acceptedAmount": 80.0,
            "commission": round(80.0 * COMMISSION_RATE, 2),
            "driverEarnings": round(80.0 * (1 - COMMISSION_RATE), 2),
            "paidAt": two_months, "completedAt": two_months,
            "reviewed": True, "rating": 4, "review": "Good service, slightly late.", "reviewedAt": two_months,
        }
        await db.bids.insert_many([
            {"id": "BID-REVIEW005", "jobId": "JOB-REVIEW004", "driverId": "DRV-REVIEW001",
             "driverName": "Apple Review", "amount": 120.0, "message": "Can do the morning slot.",
             "etaText": "9am", "status": "accepted", "createdAt": month_ago},
            {"id": "BID-REVIEW006", "jobId": "JOB-REVIEW005", "driverId": "DRV-REVIEW001",
             "driverName": "Apple Review", "amount": 80.0, "message": "Two-man lift available.",
             "etaText": "Afternoon", "status": "accepted", "createdAt": two_months},
        ])
        await db.jobs.insert_many([job_open, job_active, job_done, job_hist1, job_hist2])

        # -- 4) Review driver has a pending bid on an open demo job (populates "My Bids") --
        demo = await db.jobs.find_one({"id": "JOB-DEMO0001", "status": "open"})
        if demo and not await db.bids.find_one({"jobId": "JOB-DEMO0001", "driverId": "DRV-REVIEW001"}):
            await db.bids.insert_one({
                "id": "BID-REVIEW004", "jobId": "JOB-DEMO0001", "driverId": "DRV-REVIEW001",
                "driverName": "Apple Review", "amount": 240.0,
                "message": "Luton with tail lift, 2-man crew available.",
                "etaText": "Flexible on time", "status": "submitted", "createdAt": now,
            })
            await db.jobs.update_one({"id": "JOB-DEMO0001"}, {"$inc": {"bidCount": 1}})
        logger.info("App Review account seeded.")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Review-account seed skipped: {e}")


# ================= DAY-BEFORE BOOKING REMINDERS =================
async def _send_day_before_reminders():
    """Email customers whose confirmed booking / booked job is tomorrow.
    Idempotent: each record is atomically claimed via reminderSent."""
    tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
    async for b in db.bookings.find({"date": tomorrow, "reminderSent": {"$ne": True},
                                     "status": {"$nin": ["Cancelled", "Completed"]}}):
        claimed = await db.bookings.update_one(
            {"id": b["id"], "reminderSent": {"$ne": True}},
            {"$set": {"reminderSent": True, "reminderSentAt": now_iso()}})
        if claimed.modified_count != 1:
            continue
        try:
            if b.get("email"):
                await asyncio.to_thread(send_booking_reminder, clean(b))
            logger.info("Booking reminder sent: %s", b["id"])
        except Exception as e:  # noqa: BLE001
            logger.warning("booking reminder failed %s: %s", b["id"], e)
        await messaging.send_message(b.get("phone"), messaging.t_booking("reminder", b), "booking_reminder", "auto", {"id": b["id"], "type": "booking"})
    async for j in db.jobs.find({"date": tomorrow, "reminderSent": {"$ne": True},
                                 "status": {"$in": ["accepted", "en_route"]}}):
        claimed = await db.jobs.update_one(
            {"id": j["id"], "reminderSent": {"$ne": True}},
            {"$set": {"reminderSent": True, "reminderSentAt": now_iso()}})
        if claimed.modified_count != 1:
            continue
        try:
            if j.get("customerEmail"):
                await asyncio.to_thread(send_job_reminder, clean(j), _manage_url(j))
            logger.info("Job reminder sent: %s", j["id"])
        except Exception as e:  # noqa: BLE001
            logger.warning("job reminder failed %s: %s", j["id"], e)
        await messaging.send_message(j.get("customerPhone"), messaging.t_job("reminder", j), "job_reminder", "auto", {"id": j["id"], "type": "job"})


async def _tag_demo_rows():
    """Idempotent: mark seeded demo + Apple-review rows demo=True so real users never see them."""
    rx = {"$regex": DEMO_ID_RE.pattern}
    emails = {"$in": sorted(DEMO_EMAILS)}
    demo_driver_ids = [d["id"] for d in await db.drivers.find({"id": rx}, {"_id": 0, "id": 1}).to_list(50)]
    await db.customers.update_many({"id": rx, "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.drivers.update_many({"id": rx, "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.jobs.update_many({"$or": [{"id": rx}, {"customerEmail": emails}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.bids.update_many({"$or": [{"id": rx}, {"driverId": {"$in": demo_driver_ids}}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    await db.bookings.update_many({"$or": [{"id": rx}, {"email": emails}], "demo": {"$ne": True}}, {"$set": {"demo": True}})
    # Keep the sample open jobs bookable: roll expired demo dates forward so the review driver feed never looks empty.
    today = datetime.now(timezone.utc).date()
    await db.jobs.update_many({"demo": True, "status": "open", "date": {"$lt": today.isoformat()}},
                              {"$set": {"date": (today + timedelta(days=7)).isoformat()}})


async def _reminder_loop():
    while True:
        try:
            await _send_day_before_reminders()
        except Exception as e:  # noqa: BLE001
            logger.warning("reminder loop error: %s", e)
        await asyncio.sleep(3600)  # hourly


async def _backfill_verification():
    """Legacy data honesty: demo/review drivers seeded as 'verified' with no documents get an explicit
    recorded exception (so the badge is consistent); real verified drivers without approved documents
    stay verified but surface in Alerts → 'Verification issues' for staff to review."""
    async for d in db.drivers.find({"status": "verified"}, {"id": 1, "documents": 1, "verificationException": 1, "demo": 1, "email": 1}):
        if d.get("verificationException"):
            continue
        if verification.summary(d)["allApproved"]:
            continue
        if d.get("demo") or (d.get("email") or "").lower() in DEMO_EMAILS:
            await db.drivers.update_one({"id": d["id"]}, {"$set": {"verificationException": {
                "by": "system", "at": now_iso(), "reason": "Demonstration / App Review account — not a real verification",
                "missing": verification.summary(d)["blockers"]}}})
