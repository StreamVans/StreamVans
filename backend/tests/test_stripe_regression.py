"""Stripe SDK swap regression tests.

The Emergent proxy was replaced with the direct `stripe` Python SDK using the
merchant's real TEST key. These tests verify:
  * booking checkout session returns real checkout.stripe.com url + session_id
    (for both `full` and `deposit` paymentType branches)
  * accept-bid escrow session returns real checkout.stripe.com url + session_id
  * status polling never 500s (even for expired/unknown session)
  * driver Connect onboarding returns a real connect.stripe.com/... url
  * driver Connect status endpoint returns the expected flags shape
"""
import os
import uuid
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"

STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}
CUSTOMER = {"email": "customer@streamvans.com", "password": "Customer123!"}
DRIVER = {"email": "driver@streamvans.com", "password": "Driver123!"}
TOM = {"email": "tom@streamvans.com", "password": "Driver123!"}
JOB1 = "JOB-DEMO0001"
JOB2 = "JOB-DEMO0002"
TOKEN1 = "demotoken0001"
TOKEN2 = "demotoken0002"


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tokens():
    tok = {}
    r = requests.post(f"{API}/auth/staff/login", json=STAFF, timeout=20)
    assert r.status_code == 200, r.text
    tok["staff"] = r.json()["token"]
    r = requests.post(f"{API}/customers/login", json=CUSTOMER, timeout=20)
    assert r.status_code == 200, r.text
    tok["customer"] = r.json()["token"]
    r = requests.post(f"{API}/drivers/login", json=DRIVER, timeout=20)
    assert r.status_code == 200, r.text
    tok["driver"] = r.json()["token"]
    r = requests.post(f"{API}/drivers/login", json=TOM, timeout=20)
    assert r.status_code == 200, r.text
    tok["tom"] = r.json()["token"]
    return tok


# ------------------------------------------------------------------------- helpers
def _create_booking() -> dict:
    cfg = requests.get(f"{API}/config", timeout=15).json()
    slots = cfg.get("timeSlots") or ["09:00-13:00"]
    payload = {
        "customerName": "TEST StripeReg", "email": CUSTOMER["email"], "phone": "07700900222",
        "category": "Removals", "packageId": "rem-2man", "fields": {"hours": 3},
        "bookingDate": "2026-10-05", "timeSlot": slots[0], "pickup": "1 A St London",
        "dropoff": "2 B St London", "notes": "TEST", "paymentChoice": "Pay online",
        "termsAccepted": True, "privacyAccepted": True,
        "insuranceAccepted": True, "accuracyAccepted": True,
    }
    r = requests.post(f"{API}/bookings", json=payload, timeout=20)
    day = 5
    while r.status_code == 409 and day < 30:
        day += 1
        payload["bookingDate"] = f"2026-10-{day:02d}"
        r = requests.post(f"{API}/bookings", json=payload, timeout=20)
    assert r.status_code == 200, f"create booking failed: {r.status_code} {r.text}"
    return r.json()


# ------------------------------------------------------------ Booking Checkout
class TestBookingCheckout:
    def test_full_payment_returns_real_stripe_url(self):
        b = _create_booking()
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": b["id"], "origin_url": "https://example.com",
                                "paymentType": "full"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["url"].startswith("https://checkout.stripe.com/"), body["url"]
        assert body["session_id"].startswith("cs_test_"), body["session_id"]

    def test_deposit_30pct_payment(self):
        b = _create_booking()
        total = round(float(b["total"]), 2)
        deposit = round(total * 0.30, 2)
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": b["id"], "origin_url": "https://example.com",
                                "paymentType": "deposit", "amount": deposit})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["url"].startswith("https://checkout.stripe.com/")
        assert body["session_id"].startswith("cs_test_")

    def test_deposit_below_minimum_rejected(self):
        b = _create_booking()
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": b["id"], "origin_url": "https://example.com",
                                "paymentType": "deposit", "amount": 1.00})
        assert r.status_code == 400
        assert "deposit" in r.text.lower()

    def test_over_total_rejected(self):
        b = _create_booking()
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": b["id"], "origin_url": "https://example.com",
                                "paymentType": "custom", "amount": float(b["total"]) + 100})
        assert r.status_code == 400

    def test_unknown_booking_returns_404(self):
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": "NOT-EXIST-" + uuid.uuid4().hex[:6],
                                "origin_url": "https://example.com", "paymentType": "full"})
        assert r.status_code == 404


# ------------------------------------------------------------ Status polling
class TestCheckoutStatus:
    def test_status_for_fresh_open_session_no_500(self):
        b = _create_booking()
        r = requests.post(f"{API}/payments/checkout/session", timeout=30,
                          json={"bookingId": b["id"], "origin_url": "https://example.com",
                                "paymentType": "full"})
        assert r.status_code == 200
        sid = r.json()["session_id"]
        rs = requests.get(f"{API}/payments/checkout/status/{sid}", timeout=30)
        assert rs.status_code == 200, rs.text
        data = rs.json()
        # unpaid session should be open / unpaid
        assert data.get("status") in ("open", "complete", "expired"), data
        assert data.get("payment_status") in ("unpaid", "paid", "no_payment_required"), data
        assert data.get("currency") == "gbp"

    def test_status_unknown_session_id_returns_404_not_500(self):
        # Server maps unknown session (no local txn) to 404 rather than 500.
        r = requests.get(f"{API}/payments/checkout/status/cs_test_doesnotexist_xyz", timeout=20)
        assert r.status_code == 404, r.text
        # Critically: NOT 500
        assert r.status_code != 500


# ------------------------------------------------------------ Accept-bid escrow
class TestAcceptBidEscrow:
    def test_accept_bid_creates_real_stripe_session(self, tokens):
        # Ensure a bid exists on JOB1 or JOB2
        target_job, target_token = JOB1, TOKEN1
        mng = requests.get(f"{API}/jobs/{target_job}/manage",
                          params={"token": target_token}, timeout=20).json()
        if mng.get("status") != "open":
            # try JOB2
            target_job, target_token = JOB2, TOKEN2
            mng = requests.get(f"{API}/jobs/{target_job}/manage",
                              params={"token": target_token}, timeout=20).json()
            if mng.get("status") != "open":
                pytest.skip("Both demo jobs are not open: JOB1/JOB2 already booked")

        bids = mng.get("bids") or []
        if not bids:
            # Place a bid as verified driver
            rb = requests.post(f"{API}/jobs/{target_job}/bids",
                              json={"amount": 175.0, "message": "TEST", "etaText": "45m"},
                              headers=_hdr(tokens["driver"]), timeout=20)
            assert rb.status_code == 200, rb.text
            mng = requests.get(f"{API}/jobs/{target_job}/manage",
                              params={"token": target_token}, timeout=20).json()
            bids = mng.get("bids") or []
        assert bids, "expected at least one bid after posting"
        bid_id = bids[0]["id"]

        r = requests.post(f"{API}/jobs/{target_job}/accept-bid", timeout=30,
                          json={"token": target_token, "bidId": bid_id,
                                "origin_url": "https://example.com"})
        if r.status_code == 400 and "already been booked" in r.text.lower():
            pytest.skip("Both demo jobs are already booked in an earlier run")
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["url"].startswith("https://checkout.stripe.com/"), body["url"]
        assert body["session_id"].startswith("cs_test_"), body["session_id"]


# ------------------------------------------------------------ Connect
class TestConnect:
    def test_connect_status_no_account(self, tokens):
        # Tom is a pending driver and (unless previously onboarded) has no account.
        r = requests.get(f"{API}/drivers/connect/status", headers=_hdr(tokens["tom"]), timeout=20)
        assert r.status_code == 200
        data = r.json()
        for k in ("connected", "payoutsEnabled", "detailsSubmitted", "chargesEnabled"):
            assert k in data, f"missing key {k}"

    def test_connect_onboard_returns_stripe_url(self, tokens):
        r = requests.post(f"{API}/drivers/connect/onboard",
                          json={"origin_url": "https://example.com"},
                          headers=_hdr(tokens["driver"]), timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "url" in body and body["url"].startswith("https://connect.stripe.com/"), body

    def test_connect_status_after_onboard_call(self, tokens):
        # After the onboard call an account_id should be persisted
        r = requests.get(f"{API}/drivers/connect/status",
                         headers=_hdr(tokens["driver"]), timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert data["connected"] is True
        # Onboarding not completed headlessly, so payouts likely disabled
        assert isinstance(data.get("payoutsEnabled"), bool)
        assert isinstance(data.get("detailsSubmitted"), bool)

    def test_connect_login_link_before_onboard_400(self, tokens):
        # Tom has no stripeAccountId
        r = requests.post(f"{API}/drivers/connect/login-link",
                         headers=_hdr(tokens["tom"]), timeout=20)
        # Either 400 (no account yet) or 502 (upstream) — never 500
        assert r.status_code in (400, 502), r.text

    def test_connect_endpoints_require_driver_auth(self):
        r = requests.get(f"{API}/drivers/connect/status", timeout=15)
        assert r.status_code in (401, 403)
        r2 = requests.post(f"{API}/drivers/connect/onboard",
                           json={"origin_url": "https://example.com"}, timeout=15)
        assert r2.status_code in (401, 403)
