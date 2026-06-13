"""Extra Phase-2 regression cases not covered by test_marketplace.py:
- Privacy: address with NO comma and NO postcode -> empty pickupArea (never leaks the street).
- Driver bid update (re-submit) updates existing bid; no duplicate row.
- Unverified driver cannot bid -> 403.
- Wrong manage token -> 404.
- Driver cannot advance status on a job not assigned to them -> 404.
"""
import os
import uuid
import pathlib

import requests
import pytest
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parents[2] / "frontend" / ".env")
load_dotenv(pathlib.Path(__file__).resolve().parents[1] / ".env")
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"

DRIVER_EMAIL = os.environ.get("TEST_DRIVER_EMAIL", "driver1@test.com")
DRIVER_PASSWORD = os.environ.get("TEST_DRIVER_PASSWORD", "Test1234")


def _driver_token():
    r = requests.post(f"{API}/drivers/login", json={"email": DRIVER_EMAIL, "password": DRIVER_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def _post_job(pickup="9 Test Road, Dundee DD2 1AA", delivery="4 Sample Ave, Perth PH1 5BB"):
    payload = {
        "jobType": "House removals", "pickupFull": pickup, "deliveryFull": delivery,
        "date": "2026-08-01", "timePreference": "Morning",
        "itemDescription": "Test items", "budget": "200",
        "customerName": "Pytest Customer", "customerEmail": f"pytest+{uuid.uuid4().hex[:6]}@test.com",
        "customerPhone": "07700900222", "originUrl": "https://test.local",
    }
    r = requests.post(f"{API}/jobs", json=payload)
    r.raise_for_status()
    return r.json()


def test_privacy_no_comma_no_postcode_returns_empty_area():
    """Address with no comma AND no postcode must NOT leak the street name."""
    job = _post_job(pickup="Just A Random Street Name Here", delivery="Another Random Place")
    dtoken = _driver_token()
    r = requests.get(f"{API}/jobs/available", headers={"Authorization": f"Bearer {dtoken}"})
    r.raise_for_status()
    j = next(x for x in r.json() if x["id"] == job["id"])
    # MUST be empty string (not the street) — defense against the latent privacy bug
    assert j["pickupArea"] == "", f"pickupArea should be empty, got: {j['pickupArea']!r}"
    assert j["deliveryArea"] == "", f"deliveryArea should be empty, got: {j['deliveryArea']!r}"
    # Customer PII must never appear in the driver-visible payload
    assert "pickupFull" not in j and "deliveryFull" not in j
    assert "customerName" not in j and "customerEmail" not in j and "customerPhone" not in j


def test_bid_resubmit_updates_existing_no_duplicate():
    job = _post_job()
    dtoken = _driver_token()
    h = {"Authorization": f"Bearer {dtoken}"}

    r1 = requests.post(f"{API}/jobs/{job['id']}/bids", headers=h,
                       json={"amount": 200, "message": "first", "etaText": "2 hrs"})
    assert r1.status_code == 200, r1.text
    bid1 = r1.json()["id"]

    r2 = requests.post(f"{API}/jobs/{job['id']}/bids", headers=h,
                       json={"amount": 175, "message": "second (better)", "etaText": "1.5 hrs"})
    assert r2.status_code == 200, r2.text
    bid2 = r2.json()["id"]
    assert bid1 == bid2, "Re-submitting should UPDATE the existing bid, not create a new one"

    # Verify via /manage exactly one bid exists with the updated amount
    view = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": job["token"]}).json()
    assert len(view["bids"]) == 1
    assert view["bids"][0]["amount"] == 175
    assert view["bids"][0]["message"] == "second (better)"


def test_unverified_driver_cannot_bid_403():
    """Self-register a fresh driver (status 'pending') and attempt to bid -> 403."""
    email = f"pytest.unverified+{uuid.uuid4().hex[:6]}@test.com"
    reg = requests.post(f"{API}/drivers/register", json={
        "email": email, "password": "Test1234", "name": "Pytest Unverified",
        "fullName": "Pytest Unverified", "phone": "07700900111", "vehicleType": "Small Van",
    })
    assert reg.status_code in (200, 201), reg.text
    new_token = reg.json().get("token")
    assert new_token, "register endpoint should return a JWT"

    job = _post_job()
    r = requests.post(f"{API}/jobs/{job['id']}/bids",
                      headers={"Authorization": f"Bearer {new_token}"},
                      json={"amount": 150, "message": "should fail", "etaText": "1 hr"})
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"


def test_wrong_manage_token_returns_404():
    job = _post_job()
    r = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": "definitely-wrong"})
    assert r.status_code == 404


def test_driver_cannot_update_status_on_unassigned_job_404():
    """A driver who didn't win the bid cannot advance the job status."""
    job = _post_job()
    dtoken = _driver_token()
    r = requests.patch(f"{API}/jobs/{job['id']}/driver-status",
                       headers={"Authorization": f"Bearer {dtoken}"},
                       json={"status": "en_route"})
    assert r.status_code == 404, f"expected 404, got {r.status_code}: {r.text}"



def test_driver_can_withdraw_bid_on_open_job():
    job = _post_job()
    dtoken = _driver_token()
    requests.post(f"{API}/jobs/{job['id']}/bids", headers={"Authorization": f"Bearer {dtoken}"},
                  json={"amount": 120}).raise_for_status()
    # withdraw
    r = requests.delete(f"{API}/jobs/{job['id']}/bids/me", headers={"Authorization": f"Bearer {dtoken}"})
    assert r.status_code == 200, r.text
    # manage shows zero bids now
    r = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": job["token"]})
    assert len(r.json()["bids"]) == 0
    # withdrawing again -> 404 (no bid)
    r = requests.delete(f"{API}/jobs/{job['id']}/bids/me", headers={"Authorization": f"Bearer {dtoken}"})
    assert r.status_code == 404


def test_customer_can_cancel_open_job():
    job = _post_job()
    dtoken = _driver_token()
    requests.post(f"{API}/jobs/{job['id']}/bids", headers={"Authorization": f"Bearer {dtoken}"},
                  json={"amount": 130}).raise_for_status()
    r = requests.post(f"{API}/jobs/{job['id']}/cancel", params={"token": job["token"]})
    assert r.status_code == 200 and r.json()["status"] == "cancelled" and r.json()["refund"] is False
    view = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": job["token"]}).json()
    assert view["status"] == "cancelled"
    assert all(b["status"] == "declined" for b in view["bids"])


def test_expired_job_hidden_from_drivers():
    """An open job with a past date must not appear in the driver's available list."""
    past = _post_job()
    # force the date into the past directly via API is not possible; post with a past date
    payload = {
        "jobType": "House removals", "pickupFull": "9 Old Rd, Dundee DD2 1AA",
        "deliveryFull": "4 Old Ave, Perth PH1 5BB", "date": "2020-01-01",
        "customerName": "Old", "customerEmail": f"pytest+{uuid.uuid4().hex[:6]}@test.com",
        "customerPhone": "07700900222", "originUrl": "https://test.local",
    }
    expired = requests.post(f"{API}/jobs", json=payload).json()
    dtoken = _driver_token()
    avail = requests.get(f"{API}/jobs/available", headers={"Authorization": f"Bearer {dtoken}"}).json()
    ids = {j["id"] for j in avail}
    assert expired["id"] not in ids
    assert past["id"] in ids
    # customer manage view flags it as expired
    view = requests.get(f"{API}/jobs/{expired['id']}/manage", params={"token": expired["token"]}).json()
    assert view["expired"] is True
