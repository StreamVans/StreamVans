"""Backend tests for StreamVans staff/admin endpoints (iteration_10)."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://pro-website-design-1.preview.emergentagent.com").rstrip("/")
STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "staff@streamvans.com")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD")
if not STAFF_PASSWORD:
    raise RuntimeError("STAFF_PASSWORD missing from environment")


@pytest.fixture(scope="module")
def staff_token():
    r = requests.post(f"{BASE_URL}/api/auth/staff/login",
                      json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD},
                      timeout=15)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body.get("token"), body
    return body["token"]


@pytest.fixture(scope="module")
def auth_headers(staff_token):
    return {"Authorization": f"Bearer {staff_token}"}


# ----- Login -----
def test_staff_login_success():
    r = requests.post(f"{BASE_URL}/api/auth/staff/login",
                      json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD}, timeout=15)
    assert r.status_code == 200
    assert "token" in r.json()


def test_staff_login_bad_password():
    r = requests.post(f"{BASE_URL}/api/auth/staff/login",
                      json={"email": STAFF_EMAIL, "password": "WRONG"}, timeout=15)
    assert r.status_code in (400, 401, 403)


# ----- Admin endpoints (all 6 tabs feed) -----
def test_admin_drivers_list(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/drivers", headers=auth_headers, timeout=15)
    assert r.status_code == 200
    drivers = r.json()
    assert isinstance(drivers, list)
    # Per problem statement ~12 drivers
    assert len(drivers) >= 1
    d0 = drivers[0]
    for f in ("id", "name", "email", "status"):
        assert f in d0, f"Missing {f} in {d0.keys()}"


def test_admin_jobs(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/jobs", headers=auth_headers, timeout=15)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_admin_payouts(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/payouts", headers=auth_headers, timeout=15)
    assert r.status_code == 200


def test_admin_refunds(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/refunds", headers=auth_headers, timeout=15)
    assert r.status_code == 200


def test_admin_disputes(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/disputes", headers=auth_headers, timeout=15)
    assert r.status_code == 200


def test_admin_reporting(auth_headers):
    r = requests.get(f"{BASE_URL}/api/admin/reporting", headers=auth_headers, timeout=15)
    assert r.status_code == 200
    body = r.json()
    assert isinstance(body, dict)


# ----- Driver status mutation roundtrip -----
def test_driver_status_update_roundtrip(auth_headers):
    # find a pending driver
    drivers = requests.get(f"{BASE_URL}/api/admin/drivers", headers=auth_headers, timeout=15).json()
    pending = [d for d in drivers if d.get("status") == "pending"]
    if not pending:
        pytest.skip("No pending drivers to mutate")
    d = pending[0]
    did = d["id"]
    # set verified
    r = requests.patch(f"{BASE_URL}/api/admin/drivers/{did}/status",
                       headers=auth_headers, json={"status": "verified"}, timeout=15)
    assert r.status_code in (200, 204), r.text
    # confirm via GET
    after = requests.get(f"{BASE_URL}/api/admin/drivers", headers=auth_headers, timeout=15).json()
    target = next((x for x in after if x["id"] == did), None)
    assert target is not None
    assert target["status"] == "verified"
    # revert to pending
    r2 = requests.patch(f"{BASE_URL}/api/admin/drivers/{did}/status",
                        headers=auth_headers, json={"status": "pending"}, timeout=15)
    assert r2.status_code in (200, 204)


def test_admin_endpoints_require_auth():
    # No token
    for path in ("/api/admin/drivers", "/api/admin/jobs", "/api/admin/payouts",
                 "/api/admin/disputes", "/api/admin/reporting", "/api/admin/refunds"):
        r = requests.get(f"{BASE_URL}{path}", timeout=15)
        assert r.status_code in (401, 403), f"{path} did not require auth (got {r.status_code})"
