"""Iteration 6 extra backend checks: admin alerts shape, real admin courier batch 400, regressions."""
import os
import pytest
import requests

# Load .env explicitly
from pathlib import Path
env_path = Path("/app/frontend/.env")
BASE = None
for line in env_path.read_text().splitlines():
    if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
        BASE = line.split("=", 1)[1].strip().strip('"').rstrip("/")
        break
assert BASE, "EXPO_PUBLIC_BACKEND_URL missing"


def staff_token(email, password):
    r = requests.post(f"{BASE}/api/auth/staff/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("accessToken")


def customer_token(email, password):
    r = requests.post(f"{BASE}/api/customers/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("accessToken")


def driver_token(email, password):
    r = requests.post(f"{BASE}/api/drivers/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("accessToken")


# ---------- /api/admin/alerts shape ----------
def test_admin_alerts_shape_review():
    t = staff_token("review@streamvans.com", "Review123!")
    r = requests.get(f"{BASE}/api/admin/alerts", headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert "total" in data, data
    assert "pendingDrivers" in data, data
    assert "stored" in data, data
    assert isinstance(data["stored"], list)


def test_admin_alerts_shape_real_admin():
    t = staff_token("admin@streamvans.com", "StreamVans2026!")
    r = requests.get(f"{BASE}/api/admin/alerts", headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    for k in ("total", "pendingDrivers", "stored"):
        assert k in data


# ---------- Real admin creating courier batch -> 400 w/ checklist msg ----------
def test_real_admin_batch_requires_checklist():
    t = staff_token("admin@streamvans.com", "StreamVans2026!")
    # try minimal payload — should be rejected pre-validation because real staff has 0 partners
    payload = {"partnerId": "any", "reference": "TEST-RA-01", "parcels": [], "deliveryDate": "2026-02-01", "partnerName": ""}
    r = requests.post(f"{BASE}/api/courier/batches", json=payload,
                      headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 400, (r.status_code, r.text)
    body = r.json()
    msg = (body.get("detail") or body.get("message") or "").lower()
    # The spec says the checklist message is returned; accept any of these phrasings
    assert any(k in msg for k in ("checklist", "partner", "setup", "ready")), body


# ---------- Regressions ----------
def test_jobs_available_regression():
    t = driver_token("review@streamvans.com", "Review123!")
    r = requests.get(f"{BASE}/api/jobs/available", headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 200, r.text
    assert isinstance(r.json(), (list, dict))


def test_customers_my_orders_regression():
    t = customer_token("review@streamvans.com", "Review123!")
    r = requests.get(f"{BASE}/api/customers/my-orders", headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 200, r.text


def test_drivers_my_jobs_regression():
    t = driver_token("review@streamvans.com", "Review123!")
    r = requests.get(f"{BASE}/api/drivers/my-jobs", headers={"Authorization": f"Bearer {t}"}, timeout=15)
    assert r.status_code == 200, r.text


if __name__ == "__main__":
    import sys
    sys.exit(pytest.main([__file__, "-v", "--tb=short"]))
