"""v3 Phase 1 UI batch — admin job detail endpoint + driver route dashboard summary.
Run: cd /app/backend && python -m pytest tests/test_v3_ui_batch.py -q
"""
import os

import httpx
import pytest

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"
REVIEW = {"email": "review@streamvans.com", "password": "Review123!"}


def _h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def staff():
    r = httpx.post(f"{BASE}/auth/staff/login", json=REVIEW, timeout=20)
    assert r.status_code == 200, r.text
    return _h(r.json()["token"])


@pytest.fixture(scope="module")
def driver():
    r = httpx.post(f"{BASE}/drivers/login", json=REVIEW, timeout=20)
    assert r.status_code == 200, r.text
    return _h(r.json()["token"])


def test_admin_job_detail_shape(staff):
    r = httpx.get(f"{BASE}/admin/jobs/JOB-REVIEW003", headers=staff, timeout=20)
    assert r.status_code == 200, r.text
    j = r.json()
    for k in ("id", "status", "paymentStatus", "payoutStatus", "bids", "hasPod", "canDelete", "canArchive", "driver"):
        assert k in j, k
    assert "customerToken" not in j
    assert j["canDelete"] is False  # paid + completed → protected
    assert isinstance(j["bids"], list)
    assert j["driver"] is None or {"name", "payoutsEnabled"} <= set(j["driver"].keys())


def test_admin_job_detail_404(staff):
    r = httpx.get(f"{BASE}/admin/jobs/JOB-DOES-NOT-EXIST", headers=staff, timeout=20)
    assert r.status_code == 404


def test_admin_delete_protected_job_refused(staff):
    r = httpx.delete(f"{BASE}/admin/jobs/JOB-REVIEW003", headers=staff, timeout=20)
    assert r.status_code == 400
    assert "Archive" in r.json()["detail"]


def test_driver_routes_have_dashboard_summary(driver):
    r = httpx.get(f"{BASE}/courier/driver/routes", headers=driver, timeout=20)
    assert r.status_code == 200, r.text
    body = r.json()
    assert "today" in body and isinstance(body["routes"], list)
    for route in body["routes"]:
        assert "stops" not in route
        assert "stopsDone" in route and "nextStop" in route
        assert 0 <= route["stopsDone"] <= route["stopCount"]
        if route["nextStop"]:
            assert {"seq", "address", "postcode", "parcels"} <= set(route["nextStop"].keys())


def test_reporting_period_param(staff):
    for period in ("week", "month", "all"):
        r = httpx.get(f"{BASE}/admin/reporting", headers=staff, params={"period": period}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["period"] == period
        for k in ("customerPayments", "commission", "driverEarnings", "payoutsAwaitingApproval", "payoutsHeld", "payoutsDue", "payoutsCompleted"):
            assert k in d, k
