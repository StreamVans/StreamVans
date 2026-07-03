"""
StreamVans unified backend tests — post-rebuild.
Covers: customer/staff/driver auth, quote, marketplace jobs, bids, accept-bid Stripe session,
customer bookings + Stripe checkout session, admin (reporting/drivers/jobs/payouts/refunds/disputes/bookings).
"""
import os
import re
import uuid
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ["EXPO_BACKEND_URL"]).rstrip("/")
API = f"{BASE_URL}/api"

STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}
CUSTOMER = {"email": "customer@streamvans.com", "password": "Customer123!"}
DRIVER = {"email": "driver@streamvans.com", "password": "Driver123!"}
TOM = {"email": "tom@streamvans.com", "password": "Driver123!"}
JOB1 = "JOB-DEMO0001"
TOKEN1 = "demotoken0001"


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ------------------------------------------------------------ fixtures
@pytest.fixture(scope="module")
def tokens():
    tok = {}
    r = requests.post(f"{API}/auth/staff/login", json=STAFF, timeout=20)
    assert r.status_code == 200, f"staff login failed: {r.status_code} {r.text}"
    tok["staff"] = r.json()["token"]

    r = requests.post(f"{API}/customers/login", json=CUSTOMER, timeout=20)
    assert r.status_code == 200, f"customer login failed: {r.text}"
    tok["customer"] = r.json()["token"]

    r = requests.post(f"{API}/drivers/login", json=DRIVER, timeout=20)
    assert r.status_code == 200, f"driver login failed: {r.text}"
    tok["driver"] = r.json()["token"]

    r = requests.post(f"{API}/drivers/login", json=TOM, timeout=20)
    assert r.status_code == 200, f"tom login failed: {r.text}"
    tok["tom"] = r.json()["token"]
    return tok


# ------------------------------------------------------------ health / config
def test_health():
    r = requests.get(f"{API}/health", timeout=10)
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_config():
    r = requests.get(f"{API}/config", timeout=10)
    assert r.status_code == 200
    data = r.json()
    for k in ("categories", "packages", "resources", "timeSlots", "vatRate", "stripeMode"):
        assert k in data
    assert isinstance(data["packages"], (list, dict)) and len(data["packages"]) > 0


# ------------------------------------------------------------ AUTH
class TestAuth:
    def test_customer_login(self, tokens):
        r = requests.get(f"{API}/customers/me", headers=_hdr(tokens["customer"]))
        assert r.status_code == 200
        me = r.json()
        assert me["email"] == CUSTOMER["email"]

    def test_customer_bad_password(self):
        r = requests.post(f"{API}/customers/login",
                          json={"email": CUSTOMER["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_customer_register_and_login(self):
        email = f"test_cust_{uuid.uuid4().hex[:8]}@example.com"
        payload = {"name": "TEST Customer", "email": email,
                   "phone": "07700900100", "password": "Passw0rd!", "address": "1 Test St"}
        r = requests.post(f"{API}/customers/register", json=payload)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "token" in body and body["customer"]["email"] == email
        # login again
        r2 = requests.post(f"{API}/customers/login",
                           json={"email": email, "password": "Passw0rd!"})
        assert r2.status_code == 200

    def test_customer_register_invalid_uk_phone(self):
        payload = {"name": "x", "email": f"t_{uuid.uuid4().hex[:6]}@e.com",
                   "phone": "1234567", "password": "Passw0rd!"}
        r = requests.post(f"{API}/customers/register", json=payload)
        assert r.status_code == 422

    def test_customers_me_requires_bearer(self):
        r = requests.get(f"{API}/customers/me")
        assert r.status_code in (401, 403)

    def test_customer_my_orders(self, tokens):
        r = requests.get(f"{API}/customers/my-orders", headers=_hdr(tokens["customer"]))
        assert r.status_code == 200
        data = r.json()
        assert "jobs" in data and "bookings" in data and data["email"] == CUSTOMER["email"]

    def test_staff_login_bad(self):
        r = requests.post(f"{API}/auth/staff/login",
                          json={"email": STAFF["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_driver_login_pending(self, tokens):
        r = requests.get(f"{API}/drivers/me", headers=_hdr(tokens["tom"]))
        assert r.status_code == 200
        assert r.json()["status"] == "pending"

    def test_driver_login_verified(self, tokens):
        r = requests.get(f"{API}/drivers/me", headers=_hdr(tokens["driver"]))
        assert r.status_code == 200
        assert r.json()["status"] == "verified"

    def test_driver_register(self):
        email = f"test_drv_{uuid.uuid4().hex[:8]}@example.com"
        payload = {"name": "TEST Driver", "email": email, "phone": "07700900101",
                   "password": "Passw0rd!"}
        r = requests.post(f"{API}/drivers/register", json=payload)
        assert r.status_code == 200, r.text
        assert "token" in r.json() and r.json()["driver"]["status"] == "pending"


# ------------------------------------------------------------ QUOTE
def test_quote_removals_rem_2man():
    r = requests.post(f"{API}/quote", json={
        "category": "Removals", "packageId": "rem-2man", "fields": {"hours": 3}})
    assert r.status_code == 200, r.text
    q = r.json()
    for k in ("subtotal", "vat", "total", "breakdown"):
        assert k in q
    assert q["vat"] == round(q["subtotal"] * 0.20, 2)
    assert q["total"] == round(q["subtotal"] + q["vat"], 2)


def test_quote_invalid_package():
    r = requests.post(f"{API}/quote",
                      json={"category": "Removals", "packageId": "not-a-real-package"})
    assert r.status_code == 400


# ------------------------------------------------------------ MARKETPLACE / JOBS
class TestMarketplace:
    def test_available_jobs_verified_driver(self, tokens):
        r = requests.get(f"{API}/jobs/available", headers=_hdr(tokens["driver"]))
        assert r.status_code == 200
        jobs = r.json()
        assert isinstance(jobs, list)

    def test_available_jobs_pending_driver_forbidden(self, tokens):
        r = requests.get(f"{API}/jobs/available", headers=_hdr(tokens["tom"]))
        assert r.status_code == 403

    def test_available_jobs_no_auth(self):
        r = requests.get(f"{API}/jobs/available")
        assert r.status_code in (401, 403)

    def test_post_job_uk_phone_required(self):
        payload = {"jobType": "Single item", "customerName": "TEST User",
                   "customerEmail": "test@example.com", "customerPhone": "notaphone"}
        r = requests.post(f"{API}/jobs", json=payload)
        assert r.status_code == 422

    def test_post_job_success(self, tokens):
        payload = {
            "jobType": "Single item", "pickupFull": "10 Test Rd, London SE1 1AA",
            "deliveryFull": "20 Test St, London EC1 1AA",
            "date": "2026-06-15", "timePreference": "AM",
            "itemDescription": "TEST piano", "budget": "£300",
            "customerName": "TEST Customer", "customerEmail": CUSTOMER["email"],
            "customerPhone": "07700900200",
        }
        r = requests.post(f"{API}/jobs", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["ok"] and "id" in data and "token" in data
        job_id, token = data["id"], data["token"]
        # manage endpoint by token
        rm = requests.get(f"{API}/jobs/{job_id}/manage", params={"token": token})
        assert rm.status_code == 200
        assert rm.json()["id"] == job_id
        # wrong token
        rm2 = requests.get(f"{API}/jobs/{job_id}/manage", params={"token": "bad"})
        assert rm2.status_code == 404

    def test_pending_driver_cannot_bid(self, tokens):
        r = requests.post(f"{API}/jobs/{JOB1}/bids",
                          json={"amount": 100, "message": "TEST"},
                          headers=_hdr(tokens["tom"]))
        assert r.status_code == 403

    def test_verified_driver_can_bid(self, tokens):
        # bid on seeded JOB-DEMO0001 (upsert allowed)
        r = requests.post(f"{API}/jobs/{JOB1}/bids",
                          json={"amount": 175.0, "message": "TEST bid", "etaText": "45m"},
                          headers=_hdr(tokens["driver"]))
        assert r.status_code == 200, r.text
        assert r.json()["ok"] is True

    def test_manage_shows_bids(self):
        r = requests.get(f"{API}/jobs/{JOB1}/manage", params={"token": TOKEN1})
        assert r.status_code == 200
        v = r.json()
        assert isinstance(v.get("bids"), list)
        assert len(v["bids"]) >= 1

    def test_driver_my_bids_and_my_jobs(self, tokens):
        r = requests.get(f"{API}/drivers/my-bids", headers=_hdr(tokens["driver"]))
        assert r.status_code == 200 and isinstance(r.json(), list)
        r2 = requests.get(f"{API}/drivers/my-jobs", headers=_hdr(tokens["driver"]))
        assert r2.status_code == 200 and isinstance(r2.json(), list)

    def test_accept_bid_creates_stripe_session(self, tokens):
        # Fetch the demo job and pick a bid to accept
        mng = requests.get(f"{API}/jobs/{JOB1}/manage", params={"token": TOKEN1}).json()
        bids = mng.get("bids") or []
        if not bids:
            pytest.skip("No bids on JOB-DEMO0001 to accept")
        bid_id = bids[0]["id"]
        payload = {"token": TOKEN1, "bidId": bid_id,
                   "origin_url": "https://example.com"}
        r = requests.post(f"{API}/jobs/{JOB1}/accept-bid", json=payload, timeout=30)
        # After we bid on the job it's still open; this creates a live Stripe session.
        # If bid was already accepted from a prior run (job status != open), 400 is acceptable.
        if r.status_code == 400 and "already been booked" in r.text:
            pytest.skip("JOB-DEMO0001 was already booked in a prior run")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("url", "").startswith("http") and "session_id" in body
        assert "stripe" in body["url"].lower()


# ------------------------------------------------------------ BOOKINGS (package)
class TestBookings:
    def test_create_booking_requires_all_policies(self):
        payload = {
            "customerName": "TEST", "email": "test@example.com", "phone": "07700900123",
            "category": "Removals", "packageId": "rem-2man",
            "fields": {"hours": 3},
            "bookingDate": "2026-08-20", "timeSlot": "09:00-13:00",
            "termsAccepted": True, "privacyAccepted": True,
            "insuranceAccepted": False,  # <-- missing
            "accuracyAccepted": True,
        }
        r = requests.post(f"{API}/bookings", json=payload)
        assert r.status_code == 400 and "polic" in r.text.lower()

    def test_create_booking_success_and_checkout_session(self):
        # Get a valid time slot from /api/config
        cfg = requests.get(f"{API}/config").json()
        slot = cfg["timeSlots"][0] if cfg["timeSlots"] else "09:00-13:00"
        payload = {
            "customerName": "TEST Cust", "email": CUSTOMER["email"], "phone": "07700900123",
            "category": "Removals", "packageId": "rem-2man",
            "fields": {"hours": 3},
            "bookingDate": "2026-09-05", "timeSlot": slot, "pickup": "1 A St",
            "dropoff": "2 B St", "notes": "TEST notes", "paymentChoice": "Pay online",
            "termsAccepted": True, "privacyAccepted": True,
            "insuranceAccepted": True, "accuracyAccepted": True,
        }
        r = requests.post(f"{API}/bookings", json=payload)
        # 409 means resource+slot unavailable — retry with successive dates
        for i in range(5):
            if r.status_code != 409:
                break
            payload["bookingDate"] = f"2026-09-{10+i:02d}"
            r = requests.post(f"{API}/bookings", json=payload)
        assert r.status_code == 200, f"create booking failed: {r.status_code} {r.text}"
        booking = r.json()
        booking_id = booking["id"]
        for k in ("subtotal", "vat", "total"):
            assert k in booking

        # GET verifies persistence
        rg = requests.get(f"{API}/bookings/{booking_id}")
        assert rg.status_code == 200
        assert rg.json()["id"] == booking_id

        # Create a Stripe checkout session
        rc = requests.post(f"{API}/payments/checkout/session",
                           json={"bookingId": booking_id,
                                 "origin_url": "https://example.com",
                                 "paymentType": "full"}, timeout=30)
        assert rc.status_code == 200, rc.text
        body = rc.json()
        # server returns keys url + session_id
        assert body.get("url", "").startswith("http")
        assert body.get("session_id")

    def test_booking_bad_uk_phone(self):
        payload = {
            "customerName": "TEST", "email": "test@example.com", "phone": "12345",
            "category": "Removals", "packageId": "rem-2man", "fields": {"hours": 3},
            "bookingDate": "2026-08-25", "timeSlot": "09:00-13:00",
            "termsAccepted": True, "privacyAccepted": True,
            "insuranceAccepted": True, "accuracyAccepted": True,
        }
        r = requests.post(f"{API}/bookings", json=payload)
        assert r.status_code == 422


# ------------------------------------------------------------ AVAILABILITY
def test_availability_check_valid(tokens):
    cfg = requests.get(f"{API}/config").json()
    if not cfg["resources"] or not cfg["timeSlots"]:
        pytest.skip("no resources/timeSlots seeded")
    res = cfg["resources"][0]
    r = requests.get(f"{API}/availability/check",
                     params={"category": res["category"], "resource": res["id"],
                             "date": "2026-12-01", "slot": cfg["timeSlots"][0]})
    assert r.status_code == 200
    assert "available" in r.json()


def test_availability_check_invalid_slot(tokens):
    cfg = requests.get(f"{API}/config").json()
    res = cfg["resources"][0]
    r = requests.get(f"{API}/availability/check",
                     params={"category": res["category"], "resource": res["id"],
                             "date": "2026-12-01", "slot": "not-a-slot"})
    assert r.status_code == 400


# ------------------------------------------------------------ ADMIN
class TestAdmin:
    def test_reporting(self, tokens):
        r = requests.get(f"{API}/admin/reporting", headers=_hdr(tokens["staff"]))
        assert r.status_code == 200
        rep = r.json()
        for k in ("totalJobs", "openJobs", "activeJobs", "completedJobs",
                  "cancelledJobs", "gmv", "commission", "driverEarnings",
                  "payoutsDue", "refundsDue", "openDisputes"):
            assert k in rep

    def test_reporting_forbidden_for_customer(self, tokens):
        r = requests.get(f"{API}/admin/reporting", headers=_hdr(tokens["customer"]))
        assert r.status_code in (401, 403)

    def test_drivers_list_and_status(self, tokens):
        r = requests.get(f"{API}/admin/drivers", headers=_hdr(tokens["staff"]))
        assert r.status_code == 200
        drivers = r.json()
        assert isinstance(drivers, list) and len(drivers) >= 1
        # pick tom and set status
        tom_doc = next((d for d in drivers if d.get("email") == TOM["email"]), None)
        assert tom_doc is not None
        r2 = requests.patch(f"{API}/admin/drivers/{tom_doc['id']}/status",
                            json={"status": "pending", "note": "TEST"},
                            headers=_hdr(tokens["staff"]))
        assert r2.status_code == 200
        # bad status is rejected
        r3 = requests.patch(f"{API}/admin/drivers/{tom_doc['id']}/status",
                            json={"status": "not-a-status"},
                            headers=_hdr(tokens["staff"]))
        assert r3.status_code == 400

    def test_drivers_featured_toggle(self, tokens):
        drivers = requests.get(f"{API}/admin/drivers", headers=_hdr(tokens["staff"])).json()
        target = next((d for d in drivers if d.get("email") == DRIVER["email"]), None)
        assert target is not None
        r = requests.patch(f"{API}/admin/drivers/{target['id']}/featured",
                           json={"featured": True}, headers=_hdr(tokens["staff"]))
        assert r.status_code == 200 and r.json()["featured"] is True
        # revert
        requests.patch(f"{API}/admin/drivers/{target['id']}/featured",
                       json={"featured": False}, headers=_hdr(tokens["staff"]))

    def test_jobs_list(self, tokens):
        r = requests.get(f"{API}/admin/jobs", headers=_hdr(tokens["staff"]))
        assert r.status_code == 200 and isinstance(r.json(), list)

    def test_payouts_refunds_disputes(self, tokens):
        for path in ("/admin/payouts", "/admin/refunds", "/admin/disputes"):
            r = requests.get(f"{API}{path}", headers=_hdr(tokens["staff"]))
            assert r.status_code == 200, f"{path}: {r.status_code} {r.text}"
            assert isinstance(r.json(), list)

    def test_bookings_list_and_status(self, tokens):
        r = requests.get(f"{API}/bookings", headers=_hdr(tokens["staff"]))
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list)
        if rows:
            bid = rows[0]["id"]
            r2 = requests.patch(f"{API}/bookings/{bid}/status",
                                json={"status": "Confirmed"},
                                headers=_hdr(tokens["staff"]))
            assert r2.status_code == 200

    def test_bookings_list_requires_staff(self, tokens):
        r = requests.get(f"{API}/bookings", headers=_hdr(tokens["customer"]))
        assert r.status_code in (401, 403)

    def test_complete_job_not_found(self, tokens):
        r = requests.post(f"{API}/admin/jobs/JOB-NOTEXIST/complete",
                          headers=_hdr(tokens["staff"]))
        assert r.status_code == 404


# ------------------------------------------------------------ ROLE GUARDS
class TestRoleGuards:
    def test_customer_cannot_reach_admin(self, tokens):
        r = requests.get(f"{API}/admin/reporting", headers=_hdr(tokens["customer"]))
        assert r.status_code in (401, 403)

    def test_driver_cannot_reach_admin(self, tokens):
        r = requests.get(f"{API}/admin/reporting", headers=_hdr(tokens["driver"]))
        assert r.status_code in (401, 403)

    def test_no_bearer(self):
        r = requests.get(f"{API}/customers/my-orders")
        assert r.status_code in (401, 403)
