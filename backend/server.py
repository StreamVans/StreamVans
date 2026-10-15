"""StreamVans Ltd API — application entry point.

Builds the FastAPI app, mounts every router and runs startup/shutdown. All shared state
(db, config, models, auth dependencies, helpers) lives in core.py; endpoints live in routes/*.py
plus the self-contained courier.py / depot_staff.py / push.py modules; demo seeds in seeds.py.
"""
import asyncio
import logging
import os

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware

# core loads .env first, then every local module that reads env at import time.
from core import (  # noqa: F401 — db / now_iso / reminders are re-exported for in-process tests & scripts
    db, client, STRIPE_API_KEY, PUBLIC_BASE_URL,
    require_staff, get_current_driver, staff_scope, notify, now_iso,
    _store_bytes, _decode_data_url, get_object, send_plain_email, init_storage,
    push_router, messaging, courier, depot_staff, website_sync,
)
from seeds import seed, seed_review_account, _tag_demo_rows, _backfill_verification, _reminder_loop, _send_day_before_reminders  # noqa: F401
from routes import public, gcalendar, bookings, payments, drivers, uploads, jobs, customers, admin

logger = logging.getLogger(__name__)

app = FastAPI(title="StreamVans Ltd API")

# ---------------- Routers (all prefixed /api) ----------------
for module in (public, gcalendar, bookings, payments, drivers, uploads, jobs, customers, admin):
    app.include_router(module.router)
app.include_router(push_router)

courier.bind(db=db, require_staff=require_staff, get_current_driver=get_current_driver, notify=notify,
             store_bytes=_store_bytes, decode_data_url=_decode_data_url, get_object=get_object,
             staff_scope=staff_scope, public_base_url=PUBLIC_BASE_URL, send_email=send_plain_email,
             send_message=messaging.send_message, parcel_text=messaging.t_parcel, driver_text=messaging.t_driver)
messaging.bind(db, PUBLIC_BASE_URL)
app.include_router(courier.router)
depot_staff.bind(db=db, require_staff=require_staff, staff_scope=staff_scope)
app.include_router(depot_staff.router)
app.include_router(depot_staff.admin_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.on_event("startup")
async def on_startup():
    try:
        import stripe as _stripe
        _stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or STRIPE_API_KEY
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:  # noqa: BLE001
        logger.error(f"Storage init failed: {e}")
    try:
        await db.drivers.create_index("email", unique=True)
        await db.customers.create_index("email", unique=True)
        await db.files.create_index("id")
        await db.jobs.create_index("status")
        await seed()
        await seed_review_account()
        await _tag_demo_rows()
        await _backfill_verification()
        await courier.seed_demo()
        await depot_staff.seed_demo()
        asyncio.create_task(_reminder_loop())
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Index creation skipped: {e}")
    # Keep services/prices/time slots identical to the live website.
    try:
        await website_sync.load_cached(db)
        await website_sync.load_cached_content(db)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"Website config cache load skipped: {e}")
    asyncio.create_task(website_sync.sync_loop(db))


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
