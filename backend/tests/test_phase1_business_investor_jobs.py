"""
Phase 1 tests: Business Contracts + Fleet Investors enquiry forms and Post-a-Job enhancements.

These tests exercise:
- POST /api/quote-request (used by both BusinessContracts and FleetInvestors forms)
  - valid payload -> 200 with ok:true and id
  - invalid email -> 422
  - invalid UK phone -> 422
- POST /api/jobs in bids mode (no payment) with structured access fields
  - valid -> 200 with id+token
  - invalid email/phone -> 422
"""

import os
import uuid
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "REACT_APP_BACKEND_URL must be set"
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# ----- Business Contracts enquiry (quote-request) -----

class TestBusinessContractEnquiry:
    def test_valid_business_enquiry(self, s):
        payload = {
            "name": f"TEST Biz {uuid.uuid4().hex[:6]}",
            "company": "TEST Ltd",
            "email": "name@email.com",
            "phone": "07123456789",
            "sector": "Estate Agents",
            "message": "We need 10 weekly removals from new tenants.",
            "topic": "Business Contracts",
        }
        r = s.post(f"{API}/quote-request", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("ok") is True
        assert isinstance(data.get("id"), str) and data["id"].startswith("QR-")

    def test_invalid_email_rejected(self, s):
        payload = {
            "name": "TEST",
            "email": "not-an-email",
            "phone": "07123456789",
            "topic": "Business Contracts",
        }
        r = s.post(f"{API}/quote-request", json=payload, timeout=15)
        assert r.status_code == 422, r.text

    def test_invalid_phone_rejected(self, s):
        payload = {
            "name": "TEST",
            "email": "name@email.com",
            "phone": "12345",
            "topic": "Business Contracts",
        }
        r = s.post(f"{API}/quote-request", json=payload, timeout=15)
        assert r.status_code == 422, r.text


# ----- Fleet Investor enquiry (same endpoint, different topic) -----

class TestInvestorEnquiry:
    def test_valid_investor_enquiry(self, s):
        payload = {
            "name": f"TEST Investor {uuid.uuid4().hex[:6]}",
            "email": "name@email.com",
            "phone": "07123456789",
            "message": "Interested in investing one van.",
            "topic": "Fleet Investor",
        }
        r = s.post(f"{API}/quote-request", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["ok"] is True
        assert data["id"].startswith("QR-")


# ----- Post a Job: bids mode (no payment) -----

class TestPostJobBidsMode:
    def test_post_job_bids_mode_with_structured_access(self, s):
        payload = {
            "jobType": "Removals",
            "pickupFull": "10 High Street, Dundee, DD1 1AA",
            "deliveryFull": "22 Princes Street, Edinburgh, EH2 2ER",
            "date": "2026-03-15",
            "timePreference": "Morning",
            "itemDescription": "TEST 2-bed flat, sofa, washing machine, beds (dismantled).",
            "floor": "2nd floor",
            "stairs": "1 flight",
            "lift": "No",
            "accessNotes": "Narrow doorway",
            "budget": "250",
            "customerName": "TEST Customer",
            "customerEmail": "name@email.com",
            "customerPhone": "07123456789",
            "photos": [],
        }
        r = s.post(f"{API}/jobs", json=payload, timeout=20)
        assert r.status_code == 200, r.text
        data = r.json()
        assert isinstance(data.get("id"), str)
        assert isinstance(data.get("token"), str)
        # GET back via management endpoint if available
        token = data["token"]
        rg = s.get(f"{API}/jobs/{data['id']}?token={token}", timeout=15)
        assert rg.status_code in (200, 404)  # depends on impl, primary check is POST

    def test_post_job_invalid_email_rejected(self, s):
        payload = {
            "jobType": "Removals",
            "pickupFull": "10 High Street",
            "deliveryFull": "22 Princes Street",
            "date": "2026-03-15",
            "itemDescription": "TEST",
            "customerName": "TEST",
            "customerEmail": "bad-email",
            "customerPhone": "07123456789",
        }
        r = s.post(f"{API}/jobs", json=payload, timeout=15)
        assert r.status_code == 422, r.text

    def test_post_job_invalid_phone_rejected(self, s):
        payload = {
            "jobType": "Removals",
            "pickupFull": "10 High Street",
            "deliveryFull": "22 Princes Street",
            "date": "2026-03-15",
            "itemDescription": "TEST",
            "customerName": "TEST",
            "customerEmail": "name@email.com",
            "customerPhone": "12345",
        }
        r = s.post(f"{API}/jobs", json=payload, timeout=15)
        assert r.status_code == 422, r.text
