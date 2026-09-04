"""Iteration 4 backend tests — chat, notifications, driver availability, push relay.

Covers:
  1. GET/POST /api/jobs/{id}/chat (customer via token, driver via bearer, access control)
  2. GET/POST /api/notifications + /read (chat + bid notifications, unread counter)
  3. PATCH /api/drivers/availability (online/offline toggle)
  4. POST /api/register-push (placeholder key -> graceful 5xx, no stack trace)
  5. Non-blocking push: chat & bid succeed even though push relay fails
"""
import os
import uuid
import pytest
import requests
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL")
            or os.environ.get("EXPO_BACKEND_URL", "")).rstrip("/")
API = f"{BASE_URL}/api"

REVIEW = {"email": "review@streamvans.com", "password": "Review123!"}
DRIVER_DEMO = {"email": "driver@streamvans.com", "password": "Driver123!"}
STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}

JOB_R1 = "JOB-REVIEW001"    # open marketplace job (no assigned driver initially)
TOK_R1 = "reviewtoken0001"
JOB_R2 = "JOB-REVIEW002"    # assigned driver (review), status accepted/en_route
TOK_R2 = "reviewtoken0002"
JOB_D1 = "JOB-DEMO0001"     # open, owned by review customer


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}", "Content-Type": "application/json"}


# ---------------------------------------------------------- fixtures
@pytest.fixture(scope="module")
def review_customer_token():
    r = requests.post(f"{API}/customers/login", json=REVIEW, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def review_driver_token():
    r = requests.post(f"{API}/drivers/login", json=REVIEW, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def demo_driver_token():
    r = requests.post(f"{API}/drivers/login", json=DRIVER_DEMO, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


# ==========================================================
# 1. Chat endpoints
# ==========================================================
class TestChat:
    def test_customer_get_chat_via_token(self):
        r = requests.get(f"{API}/jobs/{JOB_R2}/chat",
                         params={"token": TOK_R2}, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["viewer"] == "customer"
        assert "partnerName" in data and data["partnerName"]
        assert isinstance(data.get("messages"), list)

    def test_customer_post_chat_message(self):
        r = requests.post(f"{API}/jobs/{JOB_R2}/chat",
                          json={"text": "Hello driver — TEST iter4",
                                "token": TOK_R2}, timeout=20)
        assert r.status_code == 200, r.text
        msg = r.json()
        assert msg["sender"] == "customer"
        assert "Hello driver" in msg["text"]

    def test_driver_get_chat_sees_customer_message(self, review_driver_token):
        r = requests.get(f"{API}/jobs/{JOB_R2}/chat",
                         headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["viewer"] == "driver"
        assert any("Hello driver — TEST iter4" in m["text"]
                   for m in data["messages"]), data["messages"]

    def test_driver_post_reply(self, review_driver_token):
        r = requests.post(f"{API}/jobs/{JOB_R2}/chat",
                          json={"text": "Hi, on my way — TEST iter4"},
                          headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200, r.text
        msg = r.json()
        assert msg["sender"] == "driver"

    def test_chat_no_assigned_driver_returns_400(self):
        # JOB-REVIEW001 has no assigned driver (still open)
        r = requests.get(f"{API}/jobs/{JOB_R1}/chat",
                         params={"token": TOK_R1}, timeout=20)
        assert r.status_code == 400, r.text
        assert "driver" in r.text.lower()

    def test_chat_wrong_token_returns_403(self):
        r = requests.get(f"{API}/jobs/{JOB_R2}/chat",
                         params={"token": "wrong-token-xxx"}, timeout=20)
        assert r.status_code == 403, r.text


# ==========================================================
# 2. Notifications
# ==========================================================
class TestNotifications:
    def test_customer_sees_chat_notification(self, review_customer_token):
        # driver posts a reply so a notification is generated for the customer
        drv_login = requests.post(f"{API}/drivers/login", json=REVIEW, timeout=20).json()
        r = requests.post(f"{API}/jobs/{JOB_R2}/chat",
                          json={"text": f"Chat notif probe {uuid.uuid4().hex[:6]}"},
                          headers=_hdr(drv_login["token"]), timeout=20)
        assert r.status_code == 200

        n = requests.get(f"{API}/notifications",
                         headers=_hdr(review_customer_token), timeout=20)
        assert n.status_code == 200, n.text
        data = n.json()
        assert "items" in data and "unread" in data
        assert data["unread"] >= 1, f"expected unread>=1, got {data}"
        chat_items = [i for i in data["items"] if i.get("kind") == "chat"]
        assert chat_items, f"no chat notifications: {data['items'][:3]}"

    def test_mark_all_read(self, review_customer_token):
        r = requests.post(f"{API}/notifications/read",
                          headers=_hdr(review_customer_token), timeout=20)
        assert r.status_code == 200, r.text
        assert r.json().get("ok") is True

        n = requests.get(f"{API}/notifications",
                         headers=_hdr(review_customer_token), timeout=20)
        assert n.status_code == 200
        assert n.json()["unread"] == 0

    def test_bid_creates_customer_notification(self, demo_driver_token,
                                               review_customer_token):
        # JOB-REVIEW001 is owned by review@ and is still open.
        target_job = JOB_R1
        # mark existing notifications as read so we can measure the delta
        requests.post(f"{API}/notifications/read",
                      headers=_hdr(review_customer_token), timeout=20)
        before = requests.get(f"{API}/notifications",
                              headers=_hdr(review_customer_token),
                              timeout=20).json()
        b_unread = before["unread"]

        amount = 199.0 + (uuid.uuid4().int % 50)
        b = requests.post(f"{API}/jobs/{target_job}/bids",
                          json={"amount": float(amount),
                                "message": "TEST iter4 bid probe",
                                "etaText": "45m"},
                          headers=_hdr(demo_driver_token), timeout=20)
        # Bid may 400 if the demo driver already has an open bid on this job.
        if b.status_code == 400 and "already" in b.text.lower():
            pytest.skip(f"demo driver already has a live bid on {target_job}")
        assert b.status_code == 200, b.text

        after = requests.get(f"{API}/notifications",
                             headers=_hdr(review_customer_token),
                             timeout=20).json()
        assert after["unread"] >= b_unread + 1
        bid_items = [i for i in after["items"] if i.get("kind") == "bid"]
        assert bid_items, f"no bid notifications: {after['items'][:3]}"


# ==========================================================
# 3. Driver availability
# ==========================================================
class TestAvailability:
    def test_toggle_offline_then_online(self, review_driver_token):
        # off
        r = requests.patch(f"{API}/drivers/availability",
                           json={"online": False},
                           headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200, r.text
        assert r.json() == {"ok": True, "online": False}

        me = requests.get(f"{API}/drivers/me",
                          headers=_hdr(review_driver_token), timeout=20)
        assert me.status_code == 200, me.text
        assert me.json().get("online") is False

        # back on
        r2 = requests.patch(f"{API}/drivers/availability",
                            json={"online": True},
                            headers=_hdr(review_driver_token), timeout=20)
        assert r2.status_code == 200
        assert r2.json()["online"] is True

        me2 = requests.get(f"{API}/drivers/me",
                           headers=_hdr(review_driver_token), timeout=20)
        assert me2.json().get("online") is True

    def test_availability_requires_bearer(self):
        r = requests.patch(f"{API}/drivers/availability",
                           json={"online": True}, timeout=20)
        assert r.status_code in (401, 403)


# ==========================================================
# 4. Push relay (placeholder key -> graceful failure, no crash)
# ==========================================================
class TestPushRelay:
    def test_register_push_placeholder_key_graceful(self):
        r = requests.post(f"{API}/register-push",
                          json={"user_id": "test-iter4",
                                "platform": "android",
                                "device_token": "TEST-token-xyz"},
                          timeout=20)
        # placeholder key should cause a controlled HTTPException, NOT a 200.
        # Acceptable: 4xx, 5xx defined in push.py (500 / 502).
        # Must NOT return a plain 200 (that would mean it silently succeeded
        # against a real upstream, which we don't want with a placeholder key).
        assert r.status_code >= 400, r.text
        # Body must be JSON with a "detail" field, not a raw stack trace.
        try:
            data = r.json()
            assert "detail" in data, f"non-JSON error body: {r.text[:200]}"
        except ValueError:
            pytest.fail(f"register-push returned non-JSON body: {r.text[:200]}")

    def test_chat_still_ok_despite_push_fail(self):
        # Chat POST triggers notify() -> send_push() which will fail with
        # placeholder key. Endpoint must still return 200.
        r = requests.post(f"{API}/jobs/{JOB_R2}/chat",
                          json={"text": f"push-nonblock probe {uuid.uuid4().hex[:6]}",
                                "token": TOK_R2}, timeout=20)
        assert r.status_code == 200, r.text
