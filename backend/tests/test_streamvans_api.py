"""
StreamVans backend regression tests.
Covers: auth, quotes, customer bookings + deposit + reviews, marketplace bids,
driver onboarding/jobs/earnings, admin dashboard/bookings/payments/support/calendar/reports.
"""
import os
import uuid
import time
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ["EXPO_BACKEND_URL"]).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@streamvans.com", "password": "Admin123!"}
CUSTOMER = {"email": "customer@streamvans.com", "password": "Customer123!"}
DRIVER = {"email": "driver@streamvans.com", "password": "Driver123!"}
TOM = {"email": "tom@streamvans.com", "password": "Driver123!"}


def _login(creds):
    r = requests.post(f"{API}/auth/login", json=creds, timeout=20)
    assert r.status_code == 200, f"login {creds['email']}: {r.status_code} {r.text}"
    return r.json()


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tokens():
    return {
        "admin": _login(ADMIN)["access_token"],
        "customer": _login(CUSTOMER)["access_token"],
        "driver": _login(DRIVER)["access_token"],
        "tom": _login(TOM)["access_token"],
    }


# -------------------- Health --------------------
def test_health():
    r = requests.get(f"{API}/", timeout=15)
    assert r.status_code == 200 and r.json().get("status") == "ok"


# -------------------- Auth --------------------
class TestAuth:
    def test_register_customer_and_login(self):
        email = f"TEST_cust_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={
            "name": "TEST Customer", "email": email, "password": "Pass1234!", "role": "customer"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "access_token" in body and body["user"]["role"] == "customer"
        # login again
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": "Pass1234!"})
        assert r2.status_code == 200

    def test_register_driver_creates_profile(self, tokens):
        email = f"TEST_drv_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={
            "name": "TEST Driver", "email": email, "password": "Pass1234!", "role": "driver", "phone": "+447700900100"})
        assert r.status_code == 200, r.text
        tok = r.json()["access_token"]
        prof = requests.get(f"{API}/driver/profile", headers=_hdr(tok))
        assert prof.status_code == 200
        assert prof.json()["status"] == "pending"

    def test_register_staff_blocked(self):
        r = requests.post(f"{API}/auth/register", json={
            "name": "x", "email": f"TEST_s_{uuid.uuid4().hex[:6]}@e.com", "password": "Pass1234!", "role": "staff"})
        assert r.status_code == 400

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"email": "no@no.com", "password": "bad"})
        assert r.status_code == 401

    def test_me(self, tokens):
        r = requests.get(f"{API}/auth/me", headers=_hdr(tokens["customer"]))
        assert r.status_code == 200
        assert r.json()["role"] == "customer"


# -------------------- Quote --------------------
def test_quote_math():
    r = requests.post(f"{API}/quote", json={
        "service": "removals", "pickup_postcode": "DD1", "dropoff_postcode": "EH1",
        "helpers": 2, "item_count": 10, "vehicle_type": "luton"})
    assert r.status_code == 200
    q = r.json()
    assert q["vat"] == round(q["subtotal"] * 0.20, 2)
    assert q["total"] == round(q["subtotal"] + q["vat"], 2)
    assert q["deposit_amount"] == round(q["total"] * 0.30, 2)


# -------------------- Customer bookings --------------------
class TestCustomerBookings:
    def test_create_booking_and_pay_deposit(self, tokens):
        payload = {
            "service": "removals", "pickup": "1 Test St", "pickup_postcode": "DD1 1AA",
            "dropoff": "2 Test St", "dropoff_postcode": "EH1 1AA",
            "date": "2026-02-01", "time_slot": "10:00", "items": "TEST boxes",
            "item_count": 5, "helpers": 1, "vehicle_type": "transit"}
        r = requests.post(f"{API}/bookings", json=payload, headers=_hdr(tokens["customer"]))
        assert r.status_code == 200, r.text
        b = r.json()
        assert b["status"] == "quoted" and b["deposit_paid"] is False
        bid = b["id"]

        # Pay deposit
        rp = requests.post(f"{API}/bookings/{bid}/deposit", headers=_hdr(tokens["customer"]))
        assert rp.status_code == 200
        assert rp.json()["status"] in ("deposit_paid", "assigned")

        # GET verifies persistence
        rg = requests.get(f"{API}/bookings/{bid}", headers=_hdr(tokens["customer"]))
        assert rg.status_code == 200
        assert rg.json()["deposit_paid"] is True

    def test_list_bookings_customer_scope(self, tokens):
        r = requests.get(f"{API}/bookings", headers=_hdr(tokens["customer"]))
        assert r.status_code == 200
        rows = r.json()
        assert isinstance(rows, list) and len(rows) >= 1

    def test_review_after_complete(self, tokens):
        # find or create completed booking via admin
        adm = requests.get(f"{API}/admin/bookings", headers=_hdr(tokens["admin"]))
        completed = [b for b in adm.json() if b["status"] == "completed"]
        if not completed:
            pytest.skip("No completed booking available for review test")
        b = completed[0]
        r = requests.post(f"{API}/bookings/{b['id']}/review",
                          json={"rating": 5, "comment": "TEST review"},
                          headers=_hdr(tokens["customer"]))
        # Only owner can review; if not owner returns 404
        assert r.status_code in (200, 404)


# -------------------- Marketplace / Bids --------------------
class TestMarketplace:
    def test_post_job_bid_accept_flow(self, tokens):
        # Customer posts a marketplace job
        payload = {
            "service": "single_item", "pickup": "Liverpool", "pickup_postcode": "L1 1AA",
            "dropoff": "London", "dropoff_postcode": "SE1 1AA",
            "date": "2026-02-10", "time_slot": "12:00", "items": "TEST piano",
            "item_count": 1, "helpers": 0, "vehicle_type": "transit", "budget": 250}
        r = requests.post(f"{API}/jobs", json=payload, headers=_hdr(tokens["customer"]))
        assert r.status_code == 200
        job = r.json()
        assert job["status"] == "open" and job["type"] == "marketplace"
        job_id = job["id"]

        # Driver places a bid
        rb = requests.post(f"{API}/jobs/{job_id}/bid",
                           json={"amount": 240.0, "message": "TEST bid"},
                           headers=_hdr(tokens["driver"]))
        assert rb.status_code == 200

        # List bids
        rl = requests.get(f"{API}/bookings/{job_id}/bids", headers=_hdr(tokens["customer"]))
        assert rl.status_code == 200
        bids = rl.json()
        assert len(bids) >= 1
        bid_id = bids[0]["id"]

        # Customer accepts the bid
        ra = requests.post(f"{API}/bids/{bid_id}/accept", headers=_hdr(tokens["customer"]))
        assert ra.status_code == 200

        # Verify driver contact now visible to customer
        rg = requests.get(f"{API}/bookings/{job_id}", headers=_hdr(tokens["customer"]))
        assert rg.status_code == 200
        bk = rg.json()
        assert bk["deposit_paid"] is True and bk["status"] == "assigned"
        assert bk["driver_email"] is not None  # privacy unlocked after deposit

    def test_pending_driver_cannot_bid(self, tokens):
        # Find an open job
        jobs = requests.get(f"{API}/driver/jobs", headers=_hdr(tokens["driver"])).json()["jobs"]
        open_jobs = [j for j in jobs if j["status"] == "open"]
        if not open_jobs:
            # post one
            payload = {"service": "removals", "pickup": "x", "pickup_postcode": "DD1",
                       "dropoff": "y", "dropoff_postcode": "EH1", "date": "2026-03-01",
                       "time_slot": "09:00", "items": "x", "item_count": 1, "helpers": 0,
                       "vehicle_type": "transit", "budget": 100}
            r = requests.post(f"{API}/jobs", json=payload, headers=_hdr(tokens["customer"]))
            jid = r.json()["id"]
        else:
            jid = open_jobs[0]["id"]
        r = requests.post(f"{API}/jobs/{jid}/bid", json={"amount": 80, "message": "x"},
                          headers=_hdr(tokens["tom"]))
        assert r.status_code == 403


# -------------------- Driver --------------------
class TestDriver:
    def test_driver_jobs_approved_flag(self, tokens):
        r = requests.get(f"{API}/driver/jobs", headers=_hdr(tokens["driver"]))
        assert r.status_code == 200
        body = r.json()
        assert body["approved"] is True and "jobs" in body

        r2 = requests.get(f"{API}/driver/jobs", headers=_hdr(tokens["tom"]))
        assert r2.json()["approved"] is False

    def test_driver_dvla_availability_document(self, tokens):
        h = _hdr(tokens["tom"])
        r = requests.put(f"{API}/driver/dvla", json={"dvla_code": "TEST 1234"}, headers=h)
        assert r.status_code == 200
        r = requests.put(f"{API}/driver/availability",
                         json={"days": ["Mon"], "times": ["AM"], "areas": ["Perth"], "vehicle_type": "transit"},
                         headers=h)
        assert r.status_code == 200
        r = requests.post(f"{API}/driver/documents",
                         json={"type": "licence", "image": "data:image/png;base64,iVBORw0KGgo="},
                         headers=h)
        assert r.status_code == 200
        prof = requests.get(f"{API}/driver/profile", headers=h).json()
        assert prof["dvla_code"] == "TEST 1234"
        assert prof["availability"]["days"] == ["Mon"]
        assert prof["documents"]["licence"]["status"] == "pending"

    def test_driver_accept_start_complete_and_earnings(self, tokens):
        # Customer creates booking + pays deposit
        payload = {"service": "single_item", "pickup": "A", "pickup_postcode": "DD1 2AB",
                   "dropoff": "B", "dropoff_postcode": "EH1 4DY", "date": "2026-02-15",
                   "time_slot": "11:00", "items": "TEST item", "item_count": 1, "helpers": 0,
                   "vehicle_type": "transit"}
        b = requests.post(f"{API}/bookings", json=payload, headers=_hdr(tokens["customer"])).json()
        bid = b["id"]
        requests.post(f"{API}/bookings/{bid}/deposit", headers=_hdr(tokens["customer"]))

        # Driver accepts -> start -> complete
        h = _hdr(tokens["driver"])
        r = requests.post(f"{API}/bookings/{bid}/accept", headers=h)
        assert r.status_code == 200
        r = requests.post(f"{API}/bookings/{bid}/start", headers=h)
        assert r.status_code == 200
        r = requests.post(f"{API}/bookings/{bid}/complete",
                         json={"before_photos": ["data:b"], "after_photos": ["data:a"], "signature_name": "TEST Sig"},
                         headers=h)
        assert r.status_code == 200
        assert "payout" in r.json()

        # Earnings reflect commission
        e = requests.get(f"{API}/driver/earnings", headers=h).json()
        assert e["completed_jobs"] >= 1
        assert e["commission"] == round(e["gross_pay"] * 0.05, 2)
        assert e["net"] == round(e["gross_pay"] - e["commission"], 2)


# -------------------- Privacy --------------------
def test_privacy_driver_contact_hidden_until_deposit(tokens=None):
    # use fresh login
    ct = _login(CUSTOMER)["access_token"]
    payload = {"service": "removals", "pickup": "A", "pickup_postcode": "DD2 1AA",
               "dropoff": "B", "dropoff_postcode": "EH2 1AA", "date": "2026-04-01",
               "time_slot": "09:00", "items": "x", "item_count": 1, "helpers": 0,
               "vehicle_type": "transit"}
    b = requests.post(f"{API}/bookings", json=payload, headers=_hdr(ct)).json()
    rg = requests.get(f"{API}/bookings/{b['id']}", headers=_hdr(ct)).json()
    assert rg["driver_phone"] is None and rg["driver_email"] is None


# -------------------- Admin --------------------
class TestAdmin:
    def test_dashboard_kpis(self, tokens):
        r = requests.get(f"{API}/admin/dashboard", headers=_hdr(tokens["admin"]))
        assert r.status_code == 200
        d = r.json()
        for k in ("today_jobs", "pending_quotes", "unpaid_deposits", "active_jobs",
                  "revenue_week", "pending_drivers", "approved_drivers", "total_bookings"):
            assert k in d

    def test_assign_and_status(self, tokens):
        bks = requests.get(f"{API}/admin/bookings", headers=_hdr(tokens["admin"])).json()
        drivers = requests.get(f"{API}/admin/drivers", headers=_hdr(tokens["admin"])).json()
        approved_driver = next((d for d in drivers if d["status"] == "approved"), None)
        target = next((b for b in bks if not b.get("driver_id") and b["status"] not in ("completed", "cancelled")), None)
        if not (approved_driver and target):
            pytest.skip("No suitable booking/driver for assign test")
        r = requests.post(f"{API}/admin/bookings/{target['id']}/assign",
                         json={"driver_id": approved_driver["user_id"]},
                         headers=_hdr(tokens["admin"]))
        assert r.status_code == 200
        r = requests.post(f"{API}/admin/bookings/{target['id']}/status",
                         json={"status": "en_route"},
                         headers=_hdr(tokens["admin"]))
        assert r.status_code == 200

    def test_verify_driver(self, tokens):
        drivers = requests.get(f"{API}/admin/drivers", headers=_hdr(tokens["admin"])).json()
        pending = next((d for d in drivers if d["status"] == "pending"), None)
        if not pending:
            pytest.skip("No pending driver to verify")
        r = requests.post(f"{API}/admin/drivers/{pending['user_id']}/verify",
                         json={"decision": "pending", "documents": {"licence": "approved"}},
                         headers=_hdr(tokens["admin"]))
        assert r.status_code == 200

    def test_payments_summary_and_payout(self, tokens):
        r = requests.get(f"{API}/admin/payments", headers=_hdr(tokens["admin"]))
        assert r.status_code == 200
        body = r.json()
        assert "summary" in body and "payments" in body
        pending = [p for p in body["payments"] if p["type"] == "payout" and p["status"] == "pending"]
        if pending:
            r2 = requests.post(f"{API}/admin/payments/{pending[0]['id']}/payout",
                              headers=_hdr(tokens["admin"]))
            assert r2.status_code == 200

    def test_support_inbox_and_reply(self, tokens):
        # Customer sends a message
        requests.post(f"{API}/support/message",
                     json={"channel": "whatsapp", "content": "TEST hello"},
                     headers=_hdr(tokens["customer"]))
        r = requests.get(f"{API}/admin/support", headers=_hdr(tokens["admin"]))
        assert r.status_code == 200
        assert any(m["content"] == "TEST hello" for m in r.json())
        # Reply
        r2 = requests.post(f"{API}/admin/support/reply",
                          json={"channel": "whatsapp", "content": "TEST reply"},
                          headers=_hdr(tokens["admin"]))
        assert r2.status_code == 200

    def test_calendar_and_reports(self, tokens):
        r = requests.get(f"{API}/admin/calendar", headers=_hdr(tokens["admin"]))
        assert r.status_code == 200 and isinstance(r.json(), list)
        r = requests.get(f"{API}/admin/reports", headers=_hdr(tokens["admin"]))
        assert r.status_code == 200
        rep = r.json()
        for k in ("revenue_total", "completed", "cancelled", "jobs_per_vehicle", "driver_performance"):
            assert k in rep


# -------------------- Role guards --------------------
class TestRoleGuards:
    def test_customer_cannot_access_admin(self, tokens):
        r = requests.get(f"{API}/admin/dashboard", headers=_hdr(tokens["customer"]))
        assert r.status_code == 403

    def test_customer_cannot_access_driver_jobs(self, tokens):
        r = requests.get(f"{API}/driver/jobs", headers=_hdr(tokens["customer"]))
        assert r.status_code == 403

    def test_driver_cannot_access_admin(self, tokens):
        r = requests.get(f"{API}/admin/bookings", headers=_hdr(tokens["driver"]))
        assert r.status_code == 403

    def test_no_auth(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401
