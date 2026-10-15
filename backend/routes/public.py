"""Public endpoints: health, config/content mirror, quotes, availability, staff login."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.get("/")
async def root():
    return {"message": "StreamVans Ltd API"}


@router.get("/health")
async def health():
    # Lightweight liveness probe - no DB call so it always responds fast.
    return {"status": "ok"}


@router.get("/config")
async def config():
    stripe_mode = "live" if STRIPE_API_KEY.startswith("sk_live") else "test"
    # Packages/prices/slots mirror the live website (see website_sync.py), minus discontinued services.
    return {**services.active_config(), "services": services.catalogue(),
            "discontinuedCategories": sorted(services.DISCONTINUED_CATEGORIES),
            "depositRate": DEPOSIT_RATE, "stripeMode": stripe_mode,
            "websiteSyncedAt": website_sync.state.get("lastSyncAt")}


@router.get("/content")
async def site_content():
    """Services, areas-covered copy, FAQs and CMS-hidden sections — pulled from the live website."""
    return {"services": website_sync.CONTENT.get("services") or [],
            "areas": website_sync.CONTENT.get("areas") or {},
            "faqs": website_sync.CONTENT.get("faqs") or {"default": [], "byService": {}},
            "hiddenSections": website_sync.CONTENT.get("hiddenSections") or [],
            "syncedAt": website_sync.CONTENT.get("syncedAt")}


@router.post("/auth/staff/login")
async def staff_login(data: LoginInput):
    ok = (bool(STAFF_EMAIL) and bool(STAFF_PASSWORD)
          and data.email == STAFF_EMAIL and data.password == STAFF_PASSWORD) or (
        data.email == REVIEW_EMAIL and data.password == REVIEW_PASSWORD)
    if ok:
        await db.staff_logins.update_one({"email": data.email}, {"$set": {"email": data.email, "lastLoginAt": now_iso()}}, upsert=True)
        return {"token": create_token(data.email), "email": data.email}
    raise HTTPException(status_code=401, detail="Invalid credentials")


@router.post("/quote")
async def quote(data: QuoteInput):
    pkg = find_package(data.category, data.packageId)
    if not pkg:
        raise HTTPException(status_code=400, detail="Invalid package")
    blocked = services.validate_bookable(data.category, pkg)
    if blocked:
        raise HTTPException(status_code=410, detail=blocked)
    return compute_quote(pkg, data.fields)


@router.post("/quote-request")
async def quote_request(data: QuoteRequestInput, background_tasks: BackgroundTasks):
    record = {
        "id": f"QR-{uuid.uuid4().hex[:8].upper()}",
        "createdAt": now_iso(),
        **data.dict(),
        "status": "New",
    }
    await db.quote_requests.insert_one(record)
    background_tasks.add_task(send_quote_request, dict(record))
    return {"ok": True, "id": record["id"]}


@router.get("/quote-requests")
async def list_quote_requests(_: dict = Depends(require_staff)):
    docs = await db.quote_requests.find({}, {"_id": 0}).sort("createdAt", -1).to_list(1000)
    return docs


@router.get("/availability")
async def availability(date: str):
    # Fetch all bookings & blocks for the date once (2 queries total), then
    # compute availability per resource/slot in memory (avoids N+1 queries).
    bookings = await db.bookings.find(
        {"date": date, "status": {"$ne": "Cancelled"}},
        {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)
    blocks = await db.blocks.find(
        {"date": date},
        {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)

    taken = {}  # resource_id -> list of occupied slots
    for entry in [*bookings, *blocks]:
        taken.setdefault(entry["resource"], []).append(entry["slot"])

    result = []
    for r in RESOURCES:
        if services.is_discontinued_category(r.get("category")):
            continue
        occupied = taken.get(r["id"], [])
        cap = resource_capacity(r["id"])
        free = [slot for slot in TIME_SLOTS
                if _conflict_count(occupied, slot) < cap]
        result.append({**r, "freeSlots": free, "available": len(free) > 0})
    return result


@router.get("/availability/check")
async def availability_check(category: str, resource: str, date: str, slot: str):
    """Public, privacy-safe availability check. Returns ONLY whether the selected
    service/vehicle/date/time is bookable — never capacity, slot counts or fleet numbers."""
    valid = next((r for r in RESOURCES if r["id"] == resource and r["category"] == category), None)
    if not valid or services.is_discontinued_category(category):
        raise HTTPException(status_code=400, detail="Invalid service or vehicle selection.")
    if slot not in TIME_SLOTS:
        raise HTTPException(status_code=400, detail="Invalid time selection.")
    return {"available": await availability_for_resource(resource, date, slot)}


@router.get("/admin/availability")
async def admin_availability(date: str, _: dict = Depends(require_staff)):
    """Admin-only capacity grid: capacity / booked / remaining per vehicle per slot."""
    bookings = await db.bookings.find(
        {"date": date, "status": {"$ne": "Cancelled"}}, {"resource": 1, "slot": 1, "_id": 0},
    ).to_list(1000)
    blocks = await db.blocks.find({"date": date}, {"resource": 1, "slot": 1, "_id": 0}).to_list(1000)
    taken = {}
    for e in [*bookings, *blocks]:
        taken.setdefault(e["resource"], []).append(e["slot"])
    result = []
    for r in RESOURCES:
        cap = resource_capacity(r["id"])
        occupied = taken.get(r["id"], [])
        slots = []
        for s in TIME_SLOTS:
            booked = min(_conflict_count(occupied, s), cap)
            slots.append({"slot": s, "capacity": cap, "booked": booked, "remaining": cap - booked})
        result.append({**r, "capacity": cap, "slots": slots})
    return result
