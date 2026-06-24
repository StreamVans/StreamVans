"""Round 3 regression tests for StreamVans marketplace:
- Customer Dashboard (magic-link request + token dashboard)
- Live GPS location (driver POST /jobs/{id}/location)
- Disputes (customer raise + admin list/resolve)
- Featured drivers (admin toggle + bid sort priority)
- Admin Reporting metrics
- SEO (sitemap.xml, robots.txt, JSON-LD)
"""
import os
import asyncio
import uuid
import pathlib

import requests
import pytest
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parents[2] / "frontend" / ".env")
load_dotenv(pathlib.Path(__file__).resolve().parents[1] / ".env")
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
ROOT = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")

DRIVER_EMAIL = os.environ.get("TEST_DRIVER_EMAIL", "driver1@test.com")
DRIVER_PASSWORD = os.environ.get("TEST_DRIVER_PASSWORD", "Test1234")
STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "staff@streamvans.com")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD")
if not STAFF_PASSWORD:
    raise RuntimeError("STAFF_PASSWORD missing")


# ---------- helpers ----------
def _driver_token(email=DRIVER_EMAIL, pwd=DRIVER_PASSWORD):
    r = requests.post(f"{API}/drivers/login", json={"email": email, "password": pwd})
    r.raise_for_status()
    return r.json()["token"]


def _staff_token():
    r = requests.post(f"{API}/auth/staff/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def _post_job(email=None):
    payload = {
        "jobType": "House removals",
        "pickupFull": "9 Test Road, Dundee DD2 1AA",
        "deliveryFull": "4 Sample Ave, Perth PH1 5BB",
        "date": "2026-09-01",
        "timePreference": "Morning",
        "itemDescription": "Round3 test items",
        "budget": "200",
        "customerName": "Round3 Customer",
        "customerEmail": email or f"r3+{uuid.uuid4().hex[:6]}@test.com",
        "customerPhone": "07700900222",
        "originUrl": "https://test.local",
    }
    r = requests.post(f"{API}/jobs", json=payload)
    r.raise_for_status()
    return r.json(), payload["customerEmail"]


def _finalize(job_id):
    """Simulate paid Stripe webhook for the latest payment txn on a job.

    Uses a fresh Motor client created inside the coroutine so its futures bind to
    this run's event loop (avoids 'attached to a different loop' when other async
    tests have already created/closed loops earlier in the suite).
    """
    import server
    from motor.motor_asyncio import AsyncIOMotorClient

    async def _run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"])
        db = client[os.environ["DB_NAME"]]
        old_db = server.db
        server.db = db
        try:
            txn = await db.payment_transactions.find_one({"jobId": job_id}, sort=[("createdAt", -1)])
            await server._finalize_job_payment(txn)
        finally:
            server.db = old_db
            client.close()

    asyncio.run(_run())


def _bid_and_accept_pay(job, dtoken, stoken, amount=180):
    job_id, token = job["id"], job["token"]
    r = requests.post(f"{API}/jobs/{job_id}/bids", headers={"Authorization": f"Bearer {dtoken}"},
                      json={"amount": amount, "message": "Can do", "etaText": "2 hrs"})
    r.raise_for_status()
    bid_id = r.json()["id"]
    r = requests.post(f"{API}/jobs/{job_id}/accept-bid",
                      json={"token": token, "bidId": bid_id, "origin_url": "https://test.local"})
    r.raise_for_status()
    _finalize(job_id)
    return bid_id


# ---------- Customer dashboard ----------
class TestCustomerDashboard:
    def test_request_access_does_not_reveal_existence(self):
        # Unknown email still returns 200 ok
        r = requests.post(f"{API}/customer/request-access",
                          json={"email": f"nobody+{uuid.uuid4().hex[:6]}@test.com",
                                "origin_url": "https://test.local"})
        assert r.status_code == 200
        assert r.json().get("ok") is True

    def test_request_access_known_email_ok(self):
        _, email = _post_job()
        r = requests.post(f"{API}/customer/request-access",
                          json={"email": email, "origin_url": "https://test.local"})
        assert r.status_code == 200 and r.json().get("ok") is True

    def test_dashboard_with_valid_token_lists_job(self):
        job, email = _post_job()
        import server
        tok = server.create_customer_token(email)
        r = requests.get(f"{API}/customer/dashboard", params={"token": tok})
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == email.lower()
        ids = [j["id"] for j in data["jobs"]]
        assert job["id"] in ids
        # token included so the dashboard can build /job/<id>?token= link
        j = next(x for x in data["jobs"] if x["id"] == job["id"])
        assert j["token"] == job["token"]
        assert j["kind"] == "job"

    def test_dashboard_invalid_token_rejected(self):
        r = requests.get(f"{API}/customer/dashboard", params={"token": "bad.token.value"})
        assert r.status_code in (401, 403)


# ---------- Live location + Disputes + Featured (full flow) ----------
class TestActiveJobFlows:
    @pytest.fixture(scope="class")
    def paid_job(self):
        """Provide a paid+assigned job for the verified driver."""
        job, email = _post_job()
        dtoken = _driver_token()
        stoken = _staff_token()
        _bid_and_accept_pay(job, dtoken, stoken)
        return {"job": job, "email": email, "dtoken": dtoken, "stoken": stoken}

    def test_driver_location_update(self, paid_job):
        job_id = paid_job["job"]["id"]
        dtoken = paid_job["dtoken"]
        # advance to en_route to ensure driverLocation is shown to customer
        r = requests.patch(f"{API}/jobs/{job_id}/driver-status",
                           headers={"Authorization": f"Bearer {dtoken}"},
                           json={"status": "en_route"})
        assert r.status_code == 200
        r = requests.post(f"{API}/jobs/{job_id}/location",
                          headers={"Authorization": f"Bearer {dtoken}"},
                          json={"lat": 56.46, "lng": -2.97})
        assert r.status_code == 200 and r.json().get("ok") is True

        # Verify the customer manage view exposes driverLocation
        r = requests.get(f"{API}/jobs/{job_id}/manage", params={"token": paid_job["job"]["token"]})
        assert r.status_code == 200
        m = r.json()
        loc = m.get("driverLocation") or {}
        assert abs(loc.get("lat", 0) - 56.46) < 0.001
        assert abs(loc.get("lng", 0) - -2.97) < 0.001

    def test_location_update_unauthorized_driver_rejected(self, paid_job):
        # Driver without auth can't update
        r = requests.post(f"{API}/jobs/{paid_job['job']['id']}/location", json={"lat": 1, "lng": 1})
        assert r.status_code in (401, 403)

    def test_customer_raises_dispute(self, paid_job):
        job_id, token = paid_job["job"]["id"], paid_job["job"]["token"]
        r = requests.post(f"{API}/jobs/{job_id}/dispute",
                          json={"token": token, "reason": "Driver running very late, please help."})
        assert r.status_code == 200 and r.json().get("ok") is True

        # second one should be rejected as already open
        r2 = requests.post(f"{API}/jobs/{job_id}/dispute",
                           json={"token": token, "reason": "again"})
        assert r2.status_code == 400

    def test_admin_lists_and_resolves_dispute(self, paid_job):
        job_id = paid_job["job"]["id"]
        stoken = paid_job["stoken"]
        r = requests.get(f"{API}/admin/disputes", headers={"Authorization": f"Bearer {stoken}"})
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert job_id in ids
        row = next(d for d in r.json() if d["id"] == job_id)
        assert row["dispute"]["status"] == "open"
        assert row["dispute"]["by"] == "customer"

        r = requests.patch(f"{API}/admin/jobs/{job_id}/dispute",
                           headers={"Authorization": f"Bearer {stoken}"},
                           json={"resolution": "Refunded £20 as goodwill."})
        assert r.status_code == 200 and r.json().get("status") == "resolved"

    def test_dispute_requires_paid_job(self):
        # unpaid job -> should be 400 (not 404 for wrong-token-protected route)
        job, _ = _post_job()
        r = requests.post(f"{API}/jobs/{job['id']}/dispute",
                          json={"token": job["token"], "reason": "test"})
        assert r.status_code == 400


# ---------- Featured drivers ----------
class TestFeatured:
    def test_toggle_featured_and_bid_sort(self):
        stoken = _staff_token()
        # Get the verified driver id
        r = requests.get(f"{API}/admin/drivers", headers={"Authorization": f"Bearer {stoken}"})
        r.raise_for_status()
        drv = next(d for d in r.json() if d["email"] == DRIVER_EMAIL)
        drv_id = drv["id"]

        # turn on featured
        r = requests.patch(f"{API}/admin/drivers/{drv_id}/featured",
                           headers={"Authorization": f"Bearer {stoken}"},
                           json={"featured": True})
        assert r.status_code == 200 and r.json().get("featured") is True

        # Now post a job + bid as the featured driver, check manage view shows featured flag
        job, _ = _post_job()
        dtoken = _driver_token()
        r = requests.post(f"{API}/jobs/{job['id']}/bids",
                          headers={"Authorization": f"Bearer {dtoken}"},
                          json={"amount": 250, "message": "Featured bid", "etaText": "2h"})
        assert r.status_code == 200
        r = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": job["token"]})
        assert r.status_code == 200
        bids = r.json()["bids"]
        assert len(bids) >= 1
        # The featured driver's bid should expose featured=true
        b = bids[0]
        assert b["driver"].get("featured") is True

        # turn off featured (cleanup)
        r = requests.patch(f"{API}/admin/drivers/{drv_id}/featured",
                           headers={"Authorization": f"Bearer {stoken}"},
                           json={"featured": False})
        assert r.status_code == 200 and r.json().get("featured") is False

    def test_featured_404_for_unknown(self):
        stoken = _staff_token()
        r = requests.patch(f"{API}/admin/drivers/does-not-exist/featured",
                           headers={"Authorization": f"Bearer {stoken}"},
                           json={"featured": True})
        assert r.status_code == 404


# ---------- Admin reporting ----------
class TestReporting:
    def test_reporting_metrics_shape(self):
        stoken = _staff_token()
        r = requests.get(f"{API}/admin/reporting", headers={"Authorization": f"Bearer {stoken}"})
        assert r.status_code == 200
        m = r.json()
        for k in ("totalJobs", "openJobs", "activeJobs", "completedJobs",
                  "cancelledJobs", "gmv", "commission", "driverEarnings",
                  "payoutsDue", "refundsDue", "openDisputes",
                  "totalDrivers", "verifiedDrivers", "pendingDrivers",
                  "featuredDrivers", "totalBookings"):
            assert k in m, f"missing metric {k}"
        # Types
        assert isinstance(m["totalJobs"], int)
        assert isinstance(m["gmv"], (int, float))

    def test_reporting_requires_staff(self):
        r = requests.get(f"{API}/admin/reporting")
        assert r.status_code in (401, 403)


# ---------- SEO ----------
class TestSEO:
    def test_sitemap_xml(self):
        r = requests.get(f"{ROOT}/sitemap.xml")
        assert r.status_code == 200
        body = r.text
        assert "<urlset" in body
        # Has real route URLs, not hash anchors
        assert "#" not in body
        for path in ("/post-job", "/quote", "/join-driver", "/my-jobs"):
            assert path in body, f"sitemap missing {path}"

    def test_robots_references_sitemap(self):
        r = requests.get(f"{ROOT}/robots.txt")
        assert r.status_code == 200
        assert "Sitemap:" in r.text
        assert "sitemap.xml" in r.text

    def test_index_has_jsonld_org_and_website(self):
        r = requests.get(f"{ROOT}/")
        assert r.status_code == 200
        html = r.text
        assert 'application/ld+json' in html
        assert '"Organization"' in html
        assert '"WebSite"' in html
