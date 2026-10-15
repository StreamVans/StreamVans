"""Iteration 8: v3 Phase 1 UI/UX overhaul — new/changed endpoint focus.
Run: cd /app/backend && python -m pytest tests/test_iter8_v3_phase1_ui.py -q
"""
import os
import uuid

import httpx
import pytest

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"
REVIEW = {"email": "review@streamvans.com", "password": "Review123!"}
ADMIN = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}
PENDING_DRIVER = {"email": "tom@streamvans.com", "password": "Driver123!"}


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


# ----------------------------------------------------------------- admin job detail
def test_admin_job_detail_returns_full_shape(staff):
    r = httpx.get(f"{BASE}/admin/jobs/JOB-REVIEW003", headers=staff, timeout=20)
    assert r.status_code == 200
    j = r.json()
    for k in ("id", "status", "paymentStatus", "payoutStatus", "bids", "canDelete", "canArchive", "driver"):
        assert k in j, k
    # money breakdown fields exist
    assert "acceptedAmount" in j or "commission" in j or "driverEarnings" in j
    assert "customerToken" not in j
    assert j["canDelete"] is False  # paid + completed → protected
    assert isinstance(j["bids"], list)


def test_admin_job_detail_404(staff):
    r = httpx.get(f"{BASE}/admin/jobs/JOB-NOPE-{uuid.uuid4().hex[:6]}", headers=staff, timeout=20)
    assert r.status_code == 404


def test_admin_delete_protected_paid_job(staff):
    r = httpx.delete(f"{BASE}/admin/jobs/JOB-REVIEW003", headers=staff, timeout=20)
    assert r.status_code == 400


# ----------------------------------------------------------------- driver routes dashboard
def test_driver_routes_contain_stopsDone_and_nextStop(driver):
    r = httpx.get(f"{BASE}/courier/driver/routes", headers=driver, timeout=20)
    assert r.status_code == 200
    body = r.json()
    assert "today" in body and isinstance(body.get("routes"), list)
    for route in body["routes"]:
        assert "stops" not in route, "stops[] must not be returned on the dashboard list"
        assert "stopsDone" in route
        assert "nextStop" in route
        assert 0 <= route["stopsDone"] <= route["stopCount"]
        if route["nextStop"] is not None:
            assert {"seq", "address", "postcode", "parcels"} <= set(route["nextStop"].keys())


# ----------------------------------------------------------------- reporting ?period=
def test_admin_reporting_period_week_month_all(staff):
    for period in ("week", "month", "all"):
        r = httpx.get(f"{BASE}/admin/reporting", headers=staff, params={"period": period}, timeout=20)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["period"] == period
        for k in ("customerPayments", "commission", "driverEarnings",
                  "payoutsAwaitingApproval", "payoutsHeld", "payoutsDue", "payoutsCompleted"):
            assert k in d, k


# ----------------------------------------------------------------- validation guards
def test_payout_approve_rejects_non_awaiting(staff):
    # JOB-REVIEW003 is already completed+paid → not in awaiting_approval
    r = httpx.post(f"{BASE}/admin/jobs/JOB-REVIEW003/payout/approve", headers=staff, json={}, timeout=20)
    assert r.status_code == 400


def test_doc_reject_requires_reason(staff):
    # pending driver tom has no uploads normally; find any driver with a doc, else fabricate expectation
    drv_list = httpx.get(f"{BASE}/admin/drivers", headers=staff, timeout=20).json()
    assert isinstance(drv_list, list) and drv_list
    # Find a driver that has at least one document fileId in checklist
    target = None
    for d in drv_list:
        det = httpx.get(f"{BASE}/admin/drivers/{d['id']}", headers=staff, timeout=20).json()
        for row in det.get("checklist", []):
            doc = row.get("doc") or {}
            if doc.get("fileId"):
                target = (d["id"], doc["fileId"])
                break
        if target:
            break
    if not target:
        pytest.skip("No driver with uploaded doc available")
    did, fid = target
    r = httpx.patch(f"{BASE}/admin/drivers/{did}/documents/{fid}",
                    headers=staff, json={"status": "rejected"}, timeout=20)
    assert r.status_code == 400
    r2 = httpx.patch(f"{BASE}/admin/drivers/{did}/documents/{fid}",
                     headers=staff, json={"status": "rejected", "reason": ""}, timeout=20)
    assert r2.status_code == 400


def test_driver_verify_requires_all_docs_and_reason(staff):
    # Pending driver tom has no approved docs
    tom = httpx.post(f"{BASE}/drivers/login", json=PENDING_DRIVER, timeout=20)
    assert tom.status_code == 200
    tom_id = tom.json()["driver"]["id"]
    # verify without override → 400
    r1 = httpx.patch(f"{BASE}/admin/drivers/{tom_id}/status", headers=staff,
                     json={"status": "verified"}, timeout=20)
    assert r1.status_code == 400
    # override=true but no note → 400
    r2 = httpx.patch(f"{BASE}/admin/drivers/{tom_id}/status", headers=staff,
                     json={"status": "verified", "override": True}, timeout=20)
    assert r2.status_code == 400
    r3 = httpx.patch(f"{BASE}/admin/drivers/{tom_id}/status", headers=staff,
                     json={"status": "verified", "override": True, "note": ""}, timeout=20)
    assert r3.status_code == 400


# ----------------------------------------------------------------- config shape
def test_config_services_and_no_vehicle_rental():
    c = httpx.get(f"{BASE}/config", timeout=20).json()
    assert [s["key"] for s in c["services"]] == ["removals", "single_item", "business"]
    assert "Vehicle Rental" not in c["categories"]
    for s in c["services"]:
        assert s["from"]["amount"] and s["from"]["unit"]
        for p in s["packages"]:
            assert p["type"] != "rental"
