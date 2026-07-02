"""Backend tests for verified driver flow: login, available jobs, connect status/onboard, bid submission."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://pro-website-design-1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
DRIVER_EMAIL = "driver1@test.com"
DRIVER_PASSWORD = "Test1234"


@pytest.fixture(scope="module")
def driver_token():
    r = requests.post(f"{API}/drivers/login", json={"email": DRIVER_EMAIL, "password": DRIVER_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"Driver login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and "driver" in data
    assert data["driver"]["status"] == "verified", f"Driver is not verified: {data['driver'].get('status')}"
    return data["token"]


@pytest.fixture(scope="module")
def auth_headers(driver_token):
    return {"Authorization": f"Bearer {driver_token}", "Content-Type": "application/json"}


# ---- driver identity ----
def test_driver_me_returns_verified(auth_headers):
    r = requests.get(f"{API}/drivers/me", headers=auth_headers, timeout=30)
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "verified"
    assert d["email"] == DRIVER_EMAIL


# ---- available jobs ----
def test_available_jobs_non_empty(auth_headers):
    r = requests.get(f"{API}/jobs/available", headers=auth_headers, timeout=30)
    assert r.status_code == 200
    jobs = r.json()
    assert isinstance(jobs, list)
    assert len(jobs) > 0, "Expected preview to have posted jobs"
    j0 = jobs[0]
    # Verify expected fields for a job card render
    for k in ["id", "jobType"]:
        assert k in j0, f"Missing field {k} in job payload"


def test_available_jobs_requires_auth():
    r = requests.get(f"{API}/jobs/available", timeout=30)
    assert r.status_code in (401, 403)


# ---- stripe connect status ----
def test_connect_status_shape(auth_headers):
    r = requests.get(f"{API}/drivers/connect/status", headers=auth_headers, timeout=30)
    assert r.status_code == 200
    s = r.json()
    # required fields expected by PayoutsCard
    assert "connected" in s
    assert "payoutsEnabled" in s
    assert isinstance(s["connected"], bool)
    assert isinstance(s["payoutsEnabled"], bool)


# ---- stripe connect onboarding link ----
def test_connect_onboard_returns_stripe_url(auth_headers):
    r = requests.post(
        f"{API}/drivers/connect/onboard",
        headers=auth_headers,
        json={"origin_url": BASE_URL},
        timeout=45,
    )
    assert r.status_code == 200, f"Onboard failed: {r.status_code} {r.text}"
    data = r.json()
    assert "url" in data
    assert data["url"].startswith("https://connect.stripe.com"), f"URL not from Stripe: {data['url']}"


# ---- bid submission on an available job ----
def test_submit_bid_on_available_job(auth_headers):
    jobs = requests.get(f"{API}/jobs/available", headers=auth_headers, timeout=30).json()
    assert len(jobs) > 0
    # pick a job without myBid to avoid update semantics
    target = next((j for j in jobs if not j.get("myBid")), jobs[0])
    job_id = target["id"]
    payload = {"amount": 123.45, "message": "TEST bid from automated verified-driver test", "etaText": "2-3 hrs"}
    r = requests.post(f"{API}/jobs/{job_id}/bids", headers=auth_headers, json=payload, timeout=30)
    assert r.status_code in (200, 201), f"Bid submit failed: {r.status_code} {r.text}"

    # Verify via my-bids
    mb = requests.get(f"{API}/drivers/my-bids", headers=auth_headers, timeout=30)
    assert mb.status_code == 200
    bids = mb.json()
    assert any(b.get("jobId") == job_id for b in bids), "Submitted bid not appearing under my-bids"
