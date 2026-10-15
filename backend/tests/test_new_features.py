"""
Iteration 3 — New feature backend tests.

Covers:
  1. DELETE /api/customers/me (Apple 5.1.1(v)) + data anonymisation
  2. DELETE /api/drivers/me (bid withdrawal, active-job block)
  3. GET  /api/admin/stripe-status (live-readiness panel)
  4. POST /api/jobs/{id}/location (driver -> customer live tracking)
  5. Day-before booking reminder job (_send_day_before_reminders, idempotent)

CRITICAL SAFETY: NEVER permanently delete review@/customer@/driver@streamvans.com
demo accounts, and DO NOT advance JOB-REVIEW002 past `en_route`.
"""
import os
import uuid
import asyncio
from datetime import datetime, timedelta, timezone

import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL")
            or os.environ.get("EXPO_BACKEND_URL", "")).rstrip("/")
API = f"{BASE_URL}/api"

STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}
REVIEW = {"email": "review@streamvans.com", "password": "Review123!"}
DRIVER = {"email": "driver@streamvans.com", "password": "Driver123!"}
JOB_REVIEW_002 = "JOB-REVIEW002"
TOKEN_REVIEW_002 = "reviewtoken0002"
JOB_DEMO_2 = "JOB-DEMO0002"


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ---------------------------------------------------------- fixtures
@pytest.fixture(scope="module")
def staff_token():
    r = requests.post(f"{API}/auth/staff/login", json=STAFF, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


# ==========================================================
# 1. DELETE /api/customers/me
# ==========================================================
class TestCustomerDeleteAccount:
    def test_delete_throwaway_customer_and_anonymise(self):
        email = f"test_del_cust_{uuid.uuid4().hex[:8]}@example.com"
        pw = "Passw0rd!"

        # Register throwaway customer
        r = requests.post(f"{API}/customers/register", json={
            "name": "TEST Delete", "email": email, "phone": "07700900301",
            "password": pw, "address": "1 Delete St, London",
        }, timeout=20)
        assert r.status_code == 200, r.text
        token = r.json()["token"]

        # Post a job under this customer to have something to anonymise
        job_payload = {
            "jobType": "Single item", "pickupFull": "1 A Rd, London",
            "deliveryFull": "2 B Rd, London", "date": "2026-06-15",
            "timePreference": "AM", "itemDescription": "TEST box", "budget": "£200",
            "customerName": "TEST Delete", "customerEmail": email,
            "customerPhone": "07700900301",
        }
        jr = requests.post(f"{API}/jobs", json=job_payload, timeout=20)
        assert jr.status_code == 200, jr.text
        job_id = jr.json()["id"]
        job_token = jr.json()["token"]

        # Delete the account
        d = requests.delete(f"{API}/customers/me", headers=_hdr(token), timeout=20)
        assert d.status_code == 200, d.text
        body = d.json()
        assert body.get("ok") is True and body.get("deleted") is True

        # Re-login must fail (account gone)
        r2 = requests.post(f"{API}/customers/login",
                           json={"email": email, "password": pw}, timeout=20)
        assert r2.status_code == 401

        # Old token no longer valid
        me = requests.get(f"{API}/customers/me", headers=_hdr(token), timeout=20)
        assert me.status_code in (401, 403, 404)

        # Job persists but is anonymised & cancelled
        mng = requests.get(f"{API}/jobs/{job_id}/manage",
                           params={"token": job_token}, timeout=20)
        # customerToken was blanked by anonymisation, so this SHOULD 404 now
        assert mng.status_code == 404

    def test_delete_requires_bearer(self):
        r = requests.delete(f"{API}/customers/me", timeout=20)
        assert r.status_code in (401, 403)


# ==========================================================
# 2. DELETE /api/drivers/me
# ==========================================================
class TestDriverDeleteAccount:
    def test_delete_throwaway_driver_withdraws_bid(self, staff_token):
        email = f"test_del_drv_{uuid.uuid4().hex[:8]}@example.com"
        pw = "Passw0rd!"

        # register
        r = requests.post(f"{API}/drivers/register", json={
            "name": "TEST Del Drv", "email": email, "phone": "07700900401",
            "password": pw,
        }, timeout=20)
        assert r.status_code == 200, r.text
        driver = r.json()["driver"]
        driver_token = r.json()["token"]
        driver_id = driver["id"]

        # admin-verify
        v = requests.patch(f"{API}/admin/drivers/{driver_id}/status",
                           json={"status": "verified", "override": True, "note": "TEST"},
                           headers=_hdr(staff_token), timeout=20)
        assert v.status_code == 200, v.text

        # snapshot bid count on JOB-DEMO0002 before
        mng_before = requests.get(f"{API}/admin/jobs", headers=_hdr(staff_token)).json()
        row_before = next((j for j in mng_before if j["id"] == JOB_DEMO_2), None)
        bc_before = int((row_before or {}).get("bidCount", 0))

        # place bid
        b = requests.post(f"{API}/jobs/{JOB_DEMO_2}/bids",
                          json={"amount": 210.0, "message": "TEST throwaway",
                                "etaText": "1h"},
                          headers=_hdr(driver_token), timeout=20)
        assert b.status_code == 200, b.text

        mng_mid = requests.get(f"{API}/admin/jobs", headers=_hdr(staff_token)).json()
        row_mid = next((j for j in mng_mid if j["id"] == JOB_DEMO_2), None)
        bc_mid = int(row_mid["bidCount"])
        assert bc_mid == bc_before + 1

        # delete driver
        d = requests.delete(f"{API}/drivers/me", headers=_hdr(driver_token), timeout=20)
        assert d.status_code == 200, d.text
        assert d.json().get("ok") is True

        # re-login blocked
        rl = requests.post(f"{API}/drivers/login",
                           json={"email": email, "password": pw}, timeout=20)
        assert rl.status_code == 401

        # bidCount decremented back
        mng_after = requests.get(f"{API}/admin/jobs", headers=_hdr(staff_token)).json()
        row_after = next((j for j in mng_after if j["id"] == JOB_DEMO_2), None)
        assert int(row_after["bidCount"]) == bc_before

    def test_delete_blocked_when_driver_has_active_job(self):
        """review@ driver has active JOB-REVIEW002 in `accepted`. MUST get 400.
        MUST NOT actually delete the review demo account."""
        rl = requests.post(f"{API}/drivers/login", json=REVIEW, timeout=20)
        assert rl.status_code == 200, rl.text
        tok = rl.json()["token"]

        d = requests.delete(f"{API}/drivers/me", headers=_hdr(tok), timeout=20)
        assert d.status_code == 400, f"expected 400 for active-job block, got {d.status_code} {d.text}"
        assert "active" in d.text.lower() or "complete" in d.text.lower()

        # Safety: re-login must still work (account preserved)
        rl2 = requests.post(f"{API}/drivers/login", json=REVIEW, timeout=20)
        assert rl2.status_code == 200

    def test_delete_requires_bearer(self):
        r = requests.delete(f"{API}/drivers/me", timeout=20)
        assert r.status_code in (401, 403)


# ==========================================================
# 3. GET /api/admin/stripe-status
# ==========================================================
class TestAdminStripeStatus:
    def test_stripe_status_with_staff(self, staff_token):
        r = requests.get(f"{API}/admin/stripe-status",
                         headers=_hdr(staff_token), timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        for k in ("mode", "keyValid", "chargesEnabled",
                  "payoutsEnabled", "accountName"):
            assert k in data, f"missing {k} in {data}"
        assert data["mode"] == "test"
        assert data["keyValid"] is True
        assert data["accountName"], "accountName should be populated on valid key"

    def test_stripe_status_no_auth(self):
        r = requests.get(f"{API}/admin/stripe-status", timeout=20)
        assert r.status_code in (401, 403)


# ==========================================================
# 4. POST /api/jobs/{id}/location + tracking view
# ==========================================================
class TestDriverLocation:
    def test_share_location_flow(self):
        # login review driver
        rd = requests.post(f"{API}/drivers/login", json=REVIEW, timeout=20)
        assert rd.status_code == 200, rd.text
        driver_tok = rd.json()["token"]

        # ensure job is en_route (advance if currently accepted)
        mng = requests.get(f"{API}/jobs/{JOB_REVIEW_002}/manage",
                           params={"token": TOKEN_REVIEW_002}, timeout=20).json()
        cur_status = mng.get("status")
        if cur_status == "accepted":
            adv = requests.patch(f"{API}/jobs/{JOB_REVIEW_002}/driver-status",
                                 json={"status": "en_route"},
                                 headers=_hdr(driver_tok), timeout=20)
            assert adv.status_code == 200, adv.text
        elif cur_status not in ("en_route", "loading", "delivered"):
            pytest.skip(f"JOB-REVIEW002 in unexpected state {cur_status}")

        # post location as the assigned driver
        loc = requests.post(f"{API}/jobs/{JOB_REVIEW_002}/location",
                            json={"lat": 51.5074, "lng": -0.1278},
                            headers=_hdr(driver_tok), timeout=20)
        assert loc.status_code == 200, loc.text
        assert loc.json().get("ok") is True

        # customer sees driverLocation in manage view
        mng2 = requests.get(f"{API}/jobs/{JOB_REVIEW_002}/manage",
                            params={"token": TOKEN_REVIEW_002}, timeout=20)
        assert mng2.status_code == 200
        v = mng2.json()
        assert "driverLocation" in v, f"driverLocation missing from manage view: {list(v.keys())}"
        dl = v["driverLocation"]
        assert abs(dl["lat"] - 51.5074) < 0.0001
        assert abs(dl["lng"] - (-0.1278)) < 0.0001
        assert dl.get("at")

    def test_location_forbidden_for_other_driver(self):
        # login mike (verified but NOT assigned to JOB-REVIEW002)
        rd = requests.post(f"{API}/drivers/login", json=DRIVER, timeout=20)
        assert rd.status_code == 200
        tok = rd.json()["token"]
        r = requests.post(f"{API}/jobs/{JOB_REVIEW_002}/location",
                          json={"lat": 1.0, "lng": 1.0},
                          headers=_hdr(tok), timeout=20)
        assert r.status_code == 404, r.text

    def test_location_requires_auth(self):
        r = requests.post(f"{API}/jobs/{JOB_REVIEW_002}/location",
                          json={"lat": 1.0, "lng": 1.0}, timeout=20)
        assert r.status_code in (401, 403)


# ==========================================================
# 5. Day-before booking reminders (idempotent)
# ==========================================================
class TestBookingReminders:
    def test_reminder_sent_and_idempotent(self):
        """Insert a booking for tomorrow, invoke _send_day_before_reminders
        twice, verify reminderSent flipped exactly once."""
        # We import server + get its db in-process (same MONGO_URL/.env).
        import sys
        sys.path.insert(0, "/app/backend")
        import importlib
        server = importlib.import_module("server")

        loop = asyncio.new_event_loop()
        try:
            tomorrow = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
            booking_id = f"TEST-REM-{uuid.uuid4().hex[:8]}"
            doc = {
                "id": booking_id,
                "customerName": "TEST Reminder",
                "email": "reminder-test@example.com",
                "phone": "07700900500",
                "category": "Removals",
                "packageId": "rem-2man",
                "date": tomorrow,
                "timeSlot": "09:00-13:00",
                "subtotal": 100.0, "vat": 20.0, "total": 120.0,
                "status": "Confirmed",
                "createdAt": server.now_iso(),
            }

            async def run_test():
                await server.db.bookings.insert_one(doc)
                try:
                    await server._send_day_before_reminders()
                    b1 = await server.db.bookings.find_one({"id": booking_id})
                    assert b1 is not None
                    assert b1.get("reminderSent") is True, f"reminderSent not set: {b1}"
                    reminded_at = b1.get("reminderSentAt")
                    assert reminded_at, "reminderSentAt missing"

                    # 2nd run – idempotent, must not re-flip / re-send
                    await server._send_day_before_reminders()
                    b2 = await server.db.bookings.find_one({"id": booking_id})
                    assert b2.get("reminderSent") is True
                    assert b2.get("reminderSentAt") == reminded_at, \
                        "reminderSentAt changed on 2nd run — not idempotent"
                finally:
                    # ALWAYS clean up regardless of assertion failures
                    await server.db.bookings.delete_one({"id": booking_id})

            loop.run_until_complete(run_test())
        finally:
            loop.close()
