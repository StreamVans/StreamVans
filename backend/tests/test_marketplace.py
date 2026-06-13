"""End-to-end regression for the Job Marketplace (Phase 2): post -> bid -> accept (escrow)
-> driver status lifecycle -> confirm completion -> review -> admin payout.

Runs against the live backend via REACT_APP_BACKEND_URL. The escrow "paid" step is
simulated by directly invoking the finalize helper (no real Stripe payment in tests).
"""
import os
import asyncio
import uuid
import pathlib

import requests
import pytest
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parents[2] / "frontend" / ".env")  # REACT_APP_BACKEND_URL
load_dotenv(pathlib.Path(__file__).resolve().parents[1] / ".env")               # STAFF_/JWT creds
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"

DRIVER_EMAIL = os.environ.get("TEST_DRIVER_EMAIL", "driver1@test.com")
DRIVER_PASSWORD = os.environ.get("TEST_DRIVER_PASSWORD", "Test1234")
STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "staff@streamvans.com")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD")
if not STAFF_PASSWORD:
    raise RuntimeError("STAFF_PASSWORD not set — provide it via backend/.env or the environment.")


def _driver_token():
    r = requests.post(f"{API}/drivers/login", json={"email": DRIVER_EMAIL, "password": DRIVER_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def _staff_token():
    r = requests.post(f"{API}/auth/staff/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD})
    r.raise_for_status()
    return r.json()["token"]


def _post_job():
    payload = {
        "jobType": "House removals", "pickupFull": "9 Test Road, Dundee DD2 1AA",
        "deliveryFull": "4 Sample Ave, Perth PH1 5BB", "date": "2026-08-01", "timePreference": "Morning",
        "itemDescription": "Test items", "budget": "200",
        "customerName": "Pytest Customer", "customerEmail": f"pytest+{uuid.uuid4().hex[:6]}@test.com",
        "customerPhone": "07700900222", "originUrl": "https://test.local",
    }
    r = requests.post(f"{API}/jobs", json=payload)
    r.raise_for_status()
    return r.json()


def test_privacy_area_extraction():
    """pickupArea/deliveryArea expose only the outcode, never the full street."""
    job = _post_job()
    dtoken = _driver_token()
    r = requests.get(f"{API}/jobs/available", headers={"Authorization": f"Bearer {dtoken}"})
    r.raise_for_status()
    j = next(x for x in r.json() if x["id"] == job["id"])
    assert j["pickupArea"] == "DD2" and j["deliveryArea"] == "PH1"
    assert "pickupFull" not in j and "customerPhone" not in j and "customerEmail" not in j


def test_full_marketplace_flow():
    job = _post_job()
    job_id, token = job["id"], job["token"]
    dtoken = _driver_token()
    stoken = _staff_token()

    # Bid
    r = requests.post(f"{API}/jobs/{job_id}/bids", headers={"Authorization": f"Bearer {dtoken}"},
                      json={"amount": 180, "message": "Can do", "etaText": "2 hrs"})
    r.raise_for_status()
    bid_id = r.json()["id"]

    # Customer sees the bid (full address visible to the owner via token)
    r = requests.get(f"{API}/jobs/{job_id}/manage", params={"token": token})
    r.raise_for_status()
    view = r.json()
    assert view["status"] == "open" and len(view["bids"]) == 1
    assert view["bids"][0]["driver"]["badge"] in ("Bronze", "Silver", "Gold", "Platinum")

    # Accept bid -> escrow checkout session
    r = requests.post(f"{API}/jobs/{job_id}/accept-bid",
                      json={"token": token, "bidId": bid_id, "origin_url": "https://test.local"})
    r.raise_for_status()
    assert r.json().get("session_id")

    # Simulate the paid webhook (no real Stripe charge in CI)
    async def finalize():
        import server
        txn = await server.db.payment_transactions.find_one({"jobId": job_id}, sort=[("createdAt", -1)])
        await server._finalize_job_payment(txn)
    asyncio.get_event_loop().run_until_complete(finalize())

    # Driver status lifecycle
    for s in ("en_route", "loading", "delivered"):
        r = requests.patch(f"{API}/jobs/{job_id}/driver-status",
                           headers={"Authorization": f"Bearer {dtoken}"}, json={"status": s})
        assert r.status_code == 200, r.text

    # Illegal skip rejected
    r = requests.patch(f"{API}/jobs/{job_id}/driver-status",
                       headers={"Authorization": f"Bearer {dtoken}"}, json={"status": "en_route"})
    assert r.status_code == 400

    # Customer confirms completion -> payout due
    r = requests.post(f"{API}/jobs/{job_id}/confirm-complete", params={"token": token})
    assert r.status_code == 200 and r.json()["status"] == "completed"

    # Review
    r = requests.post(f"{API}/jobs/{job_id}/review", json={"token": token, "rating": 5, "review": "Great"})
    assert r.status_code == 200
    # Double review rejected
    r = requests.post(f"{API}/jobs/{job_id}/review", json={"token": token, "rating": 4})
    assert r.status_code == 400

    # Admin payout: due -> paid (commission 5%)
    r = requests.get(f"{API}/admin/payouts", headers={"Authorization": f"Bearer {stoken}"})
    r.raise_for_status()
    row = next(x for x in r.json() if x["id"] == job_id)
    assert abs(row["commission"] - round(180 * 0.05, 2)) < 0.01
    assert abs(row["driverEarnings"] - (180 - row["commission"])) < 0.01
    r = requests.patch(f"{API}/admin/jobs/{job_id}/payout", headers={"Authorization": f"Bearer {stoken}"})
    assert r.status_code == 200 and r.json()["payoutStatus"] == "paid"


def test_unauthorized_manage_rejected():
    job = _post_job()
    r = requests.get(f"{API}/jobs/{job['id']}/manage", params={"token": "wrong-token"})
    assert r.status_code == 404
