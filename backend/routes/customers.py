"""Customer app accounts, magic-link dashboard, saved addresses, notifications centre, account deletion."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


# ---------------- Customer dashboard (magic link) ----------------
@router.post("/customer/request-access")
async def customer_request_access(data: CustomerAccessInput, background_tasks: BackgroundTasks):
    email = data.email.lower().strip()
    has_jobs = await db.jobs.count_documents({"customerEmail": email})
    has_bookings = await db.bookings.count_documents({"email": email})
    # Always respond ok so we don't reveal whether an email is on file.
    if has_jobs or has_bookings:
        origin = (data.origin_url or PUBLIC_BASE_URL).rstrip("/")
        link = f"{origin}/my-jobs?token={create_customer_token(email)}"
        background_tasks.add_task(send_customer_access_link, email, link)
    return {"ok": True}


@router.get("/customer/dashboard")
async def customer_dashboard(token: str = Query(...)):
    email = decode_customer_email(token)
    jobs = await db.jobs.find(
        {"customerEmail": email}, {"_id": 0, "siteOrigin": 0}
    ).sort("createdAt", -1).to_list(500)
    job_list = [{
        "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
        "paymentStatus": j.get("paymentStatus"), "pickupArea": j.get("pickupArea"),
        "deliveryArea": j.get("deliveryArea"), "date": j.get("date"),
        "acceptedAmount": j.get("acceptedAmount"), "createdAt": j.get("createdAt"),
        "token": j.get("customerToken"), "kind": "job",
    } for j in jobs]
    bookings = await db.bookings.find({"email": email}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    booking_list = [{
        "id": b["id"], "category": b.get("category"), "package": b.get("package"),
        "status": b.get("status"), "paymentStatus": b.get("paymentStatus"),
        "date": b.get("date") or b.get("bookingDate"), "slot": b.get("slot") or b.get("timeSlot"),
        "pickup": b.get("pickup"), "dropoff": b.get("dropoff"),
        "total": b.get("total"), "subtotal": b.get("subtotal"), "vat": b.get("vat"),
        "createdAt": b.get("createdAt"), "customerName": b.get("customerName"), "kind": "booking",
    } for b in bookings]
    return {"email": email, "jobs": job_list, "bookings": booking_list}


# ================= CUSTOMER APP ACCOUNTS (mobile) =================
@router.post("/customers/register")
async def customer_register(data: CustomerRegisterInput):
    email = data.email.lower().strip()
    if await db.customers.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="An account with this email already exists.")
    doc = {
        "id": f"CUS-{uuid.uuid4().hex[:8].upper()}",
        "name": data.name.strip(), "email": email, "phone": data.phone.strip(),
        "address": data.address, "password_hash": hash_password(data.password),
        "createdAt": now_iso(),
    }
    await db.customers.insert_one(doc)
    return {"token": create_customer_token(email), "customer": customer_public(doc)}


@router.post("/customers/login")
async def customer_login(data: CustomerLoginInput):
    email = data.email.lower().strip()
    customer = await db.customers.find_one({"email": email})
    if not customer or not verify_password(data.password, customer.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {"token": create_customer_token(email), "customer": customer_public(customer)}


@router.get("/customers/me")
async def customer_me(customer: dict = Depends(get_current_customer)):
    return customer_public(customer)


@router.get("/customers/my-orders")
async def customer_my_orders(customer: dict = Depends(get_current_customer)):
    """Authenticated (bearer) equivalent of /customer/dashboard, keyed to the logged-in email."""
    email = customer["email"]
    jobs = await db.jobs.find({"customerEmail": email}, {"_id": 0, "siteOrigin": 0}).sort("createdAt", -1).to_list(500)
    job_list = [{
        "id": j["id"], "jobType": j.get("jobType"), "status": j.get("status"),
        "paymentStatus": j.get("paymentStatus"), "pickupArea": j.get("pickupArea"),
        "deliveryArea": j.get("deliveryArea"), "date": j.get("date"),
        "acceptedAmount": j.get("acceptedAmount"), "budget": j.get("budget"),
        "bidCount": j.get("bidCount", 0), "createdAt": j.get("createdAt"),
        "token": j.get("customerToken"), "kind": "job",
    } for j in jobs]
    bookings = await db.bookings.find({"email": email}, {"_id": 0}).sort("createdAt", -1).to_list(500)
    booking_list = [{
        "id": b["id"], "category": b.get("category"), "package": b.get("package"),
        "status": b.get("status"), "paymentStatus": b.get("paymentStatus"),
        "date": b.get("date") or b.get("bookingDate"), "slot": b.get("slot") or b.get("timeSlot"),
        "pickup": b.get("pickup"), "dropoff": b.get("dropoff"),
        "total": b.get("total"), "subtotal": b.get("subtotal"), "vat": b.get("vat"),
        "createdAt": b.get("createdAt"), "customerName": b.get("customerName"), "kind": "booking",
    } for b in bookings]
    return {"email": email, "customer": customer_public(customer), "jobs": job_list, "bookings": booking_list}


# ---------------- Account deletion (App Store 5.1.1(v)) ----------------
@router.delete("/customers/me")
async def delete_customer_account(customer: dict = Depends(get_current_customer)):
    """Permanently delete the customer account. Personal data is removed;
    historical business records are kept but anonymised."""
    email = customer["email"]
    active = await db.jobs.count_documents({
        "customerEmail": email, "paymentStatus": "paid",
        "status": {"$in": ["accepted", "en_route", "loading", "delivered"]},
    })
    if active:
        raise HTTPException(status_code=400,
                            detail="You have a paid job in progress. Complete or cancel it first, then delete your account.")
    await db.jobs.update_many({"customerEmail": email, "status": "open"},
                              {"$set": {"status": "cancelled", "cancelledAt": now_iso()}})
    await db.jobs.update_many({"customerEmail": email},
                              {"$set": {"customerName": "Deleted user", "customerEmail": "",
                                        "customerPhone": "", "customerToken": ""}})
    await db.bookings.update_many({"email": email},
                                  {"$set": {"customerName": "Deleted user", "email": "", "phone": ""}})
    await db.customers.delete_one({"id": customer["id"]})
    logger.info("Customer account deleted: %s", customer["id"])
    return {"ok": True, "deleted": True}


@router.get("/notifications")
async def list_notifications(audience: str = Depends(_audience_from_token)):
    items = await db.notifications.find({"audience": audience}, {"_id": 0}).sort("createdAt", -1).to_list(50)
    unread = sum(1 for i in items if not i.get("read"))
    return {"items": items, "unread": unread}


@router.post("/notifications/read")
async def mark_notifications_read(audience: str = Depends(_audience_from_token)):
    await db.notifications.update_many({"audience": audience, "read": False}, {"$set": {"read": True}})
    return {"ok": True}


@router.get("/customers/addresses")
async def list_addresses(customer: dict = Depends(get_current_customer)):
    return customer.get("savedAddresses", [])


@router.post("/customers/addresses")
async def add_address(data: AddressInput, customer: dict = Depends(get_current_customer)):
    label = (data.label or "").strip()[:40] or "Address"
    address = (data.address or "").strip()[:200]
    if not address:
        raise HTTPException(status_code=400, detail="Address can't be empty")
    if len(customer.get("savedAddresses", [])) >= 10:
        raise HTTPException(status_code=400, detail="You can save up to 10 addresses. Remove one first.")
    entry = {"id": f"ADR-{uuid.uuid4().hex[:8].upper()}", "label": label, "address": address}
    await db.customers.update_one({"id": customer["id"]}, {"$push": {"savedAddresses": entry}})
    return entry


@router.delete("/customers/addresses/{addr_id}")
async def delete_address(addr_id: str, customer: dict = Depends(get_current_customer)):
    await db.customers.update_one({"id": customer["id"]}, {"$pull": {"savedAddresses": {"id": addr_id}}})
    return {"ok": True}
