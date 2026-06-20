"""Test content/SEO expansion: driver register with new fields, route accessibility."""
import os
import time
import uuid
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://pro-website-design-1.preview.emergentagent.com").rstrip("/")


def _unique_email():
    return f"TEST_drv_{uuid.uuid4().hex[:10]}@streamvans-test.com"


class TestDriverRegisterNewFields:
    """POST /api/drivers/register must accept and store new fields."""

    def test_register_with_new_fields_returns_token(self):
        email = _unique_email()
        payload = {
            "name": "Test Driver Coverage",
            "email": email,
            "phone": "07555000111",
            "password": "Password123",
            "vehicleType": "Transit Van",
            "vehicleReg": "AB12 CDE",
            "vehicleMakeModel": "Ford Transit",
            "businessName": "",
            "businessNumber": "",
            "rightToWork": "",
            "coverageArea": "Dundee, Fife, Scotland-wide",
            "yearsExperience": "7",
            "servicesOffered": "Removals, single-item delivery, vehicle transport",
            "about": "Experienced driver - test entry",
        }
        r = requests.post(f"{BASE_URL}/api/drivers/register", json=payload, timeout=30)
        assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
        data = r.json()
        assert "token" in data and isinstance(data["token"], str) and data["token"]
        assert "driver" in data
        drv = data["driver"]
        assert drv.get("email", "").lower() == email.lower()
        assert drv.get("status") == "pending"
        # New fields should be echoed back
        assert drv.get("coverageArea") == payload["coverageArea"]
        assert str(drv.get("yearsExperience")) == payload["yearsExperience"]
        assert drv.get("servicesOffered") == payload["servicesOffered"]
        assert drv.get("about") == payload["about"]

        # Verify token is valid by fetching profile (if endpoint exists) - skip silently if not
        prof = requests.get(
            f"{BASE_URL}/api/drivers/me",
            headers={"Authorization": f"Bearer {data['token']}"},
            timeout=15,
        )
        if prof.status_code == 200:
            me = prof.json()
            assert me.get("email", "").lower() == email.lower()
            # Verify persistence of new fields
            assert me.get("coverageArea") == payload["coverageArea"]
            assert me.get("servicesOffered") == payload["servicesOffered"]

    def test_register_duplicate_email_rejected(self):
        email = _unique_email()
        base = {
            "name": "Dup Driver",
            "email": email,
            "phone": "07555000112",
            "password": "Password123",
            "vehicleType": "Transit Van",
            "coverageArea": "Perth",
            "yearsExperience": "2",
            "servicesOffered": "Single item",
            "about": "dup test",
        }
        r1 = requests.post(f"{BASE_URL}/api/drivers/register", json=base, timeout=30)
        assert r1.status_code == 200
        r2 = requests.post(f"{BASE_URL}/api/drivers/register", json=base, timeout=30)
        assert r2.status_code in (400, 409, 422), f"unexpected dup status {r2.status_code}: {r2.text}"


class TestRoutesReturn200:
    """Ensure new SPA routes are served (CRA serves index.html with 200 for all routes)."""

    SERVICE_PATHS = [
        "/", "/removals", "/single-item", "/vehicle-transport",
        "/van-hire", "/driving-school", "/logistics",
    ]
    AREA_PATHS = [
        "/areas", "/areas/dundee", "/areas/stirling", "/areas/inverness",
        "/areas/falkirk", "/areas/kirkcaldy",
    ]
    LEGAL_PATHS = [
        "/legal/privacy", "/legal/cookies", "/legal/terms", "/legal/cancellation",
        "/legal/refund-policy", "/legal/driver-terms", "/legal/customer-protection",
        "/legal/insurance-liability", "/legal/complaints", "/legal/accessibility",
        "/legal/modern-slavery",
    ]

    def test_all_routes_return_200(self):
        all_paths = self.SERVICE_PATHS + self.AREA_PATHS + self.LEGAL_PATHS
        bad = []
        for p in all_paths:
            r = requests.get(f"{BASE_URL}{p}", timeout=15)
            if r.status_code != 200:
                bad.append((p, r.status_code))
        assert not bad, f"non-200 routes: {bad}"
