"""Extra iteration-9 probes for depot role beyond test_depot_staff.py."""
import os
import httpx
import pytest

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"


def _hdr(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def depot_tok():
    r = httpx.post(f"{BASE}/depot/login", json={"email": "depot@streamvans.com", "password": "Depot123!"}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_tok():
    r = httpx.post(f"{BASE}/auth/staff/login", json={"email": "review@streamvans.com", "password": "Review123!"}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def test_depot_login_shape(depot_tok):
    r = httpx.get(f"{BASE}/depot/home", headers=_hdr(depot_tok), timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert data["staff"]["name"] == "Jamie Patel"
    assert data["depot"]["id"] == "DEP-DUNDEE"
    assert "date" in data and "receivedByMe" in data and "depotTotal" in data and "recent" in data


def test_lookup_hides_customer_info(depot_tok):
    # NLP200003 should be receivable with sorting bay but no PII
    r = httpx.get(f"{BASE}/depot/lookup", params={"barcode": "NLP200003"}, headers=_hdr(depot_tok), timeout=20)
    assert r.status_code == 200
    body = r.json()
    if body["result"] == "receivable":
        p = body["parcel"]
        assert p.get("sortingBay") is not None
        for key in ("recipient", "phone", "email", "price", "pod"):
            assert key not in p, f"forbidden key {key} in lookup parcel"


def test_admin_cannot_use_depot_home(admin_tok):
    assert httpx.get(f"{BASE}/depot/home", headers=_hdr(admin_tok), timeout=20).status_code == 403


def test_depot_patch_self_missing(depot_tok):
    r = httpx.patch(f"{BASE}/depot/me", json={"depotId": "DEP-OTHER"}, headers=_hdr(depot_tok), timeout=20)
    assert r.status_code in (404, 405)


@pytest.mark.parametrize("path", [
    "/admin/reporting", "/admin/payouts", "/admin/drivers",
    "/courier/batches", "/courier/rounds", "/drivers/me",
    "/customers/me", "/admin/depot-staff",
])
def test_depot_blocked_on_restricted(depot_tok, path):
    r = httpx.get(f"{BASE}{path}", headers=_hdr(depot_tok), timeout=20)
    assert r.status_code in (401, 403), f"{path} => {r.status_code}"


def test_admin_receiving_endpoint(admin_tok):
    r = httpx.get(f"{BASE}/admin/receiving", headers=_hdr(admin_tok), timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert "summary" in data and "items" in data


def test_admin_depot_staff_list(admin_tok):
    r = httpx.get(f"{BASE}/admin/depot-staff", headers=_hdr(admin_tok), timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert "staff" in data and "depots" in data
    assert any(s["id"] == "DS-REVIEW001" for s in data["staff"])
