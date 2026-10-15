"""v3 Phase 1 — service removal, verification/documents, payment & payout integrity, record protection.
Run: cd /app/backend && python -m pytest tests/test_v3_phase1.py -q
"""
import asyncio
import base64
import os
import uuid

import httpx
import pytest

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"
STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}
PNG_1x1 = "data:image/png;base64," + base64.b64encode(
    bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082")).decode()


def _h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def staff():
    r = httpx.post(f"{BASE}/auth/staff/login", json=STAFF, timeout=20)
    assert r.status_code == 200, r.text
    return _h(r.json()["token"])


@pytest.fixture(scope="module")
def driver():
    email = f"v3test-{uuid.uuid4().hex[:6]}@example.com"
    r = httpx.post(f"{BASE}/drivers/register", json={"name": "V3 Test Driver", "email": email, "phone": "07700900123", "password": "Secret123!",
                                                     "vehicleType": "transit", "vehicleReg": "V3 TST", "vehicleMakeModel": "Ford Transit",
                                                     "businessName": "", "businessNumber": "", "rightToWork": "yes", "coverageArea": "Dundee",
                                                     "yearsExperience": "3", "servicesOffered": "removals", "about": "test"}, timeout=20)
    assert r.status_code == 200, r.text
    d = r.json()
    yield {"token": d["token"], "id": d["driver"]["id"], "email": email, "headers": _h(d["token"])}
    httpx.delete(f"{BASE}/drivers/me", headers=_h(d["token"]), timeout=20)


# ---------------------------------------------------------------- services
def test_config_hides_discontinued_and_exposes_catalogue():
    c = httpx.get(f"{BASE}/config", timeout=20).json()
    assert "Vehicle Rental" not in c["categories"]
    assert "Vehicle Rental" not in c["packages"]
    assert all(r["category"] != "Vehicle Rental" for r in c["resources"])
    keys = [s["key"] for s in c["services"]]
    assert keys == ["removals", "single_item", "business"]
    names = {s["key"]: s["name"] for s in c["services"]}
    assert names["removals"] == "Home & Office Removals" and names["single_item"] == "Single-Item Delivery"
    assert names["business"] == "Business Deliveries & Parcel Rounds"
    for s in c["services"]:
        assert s["packages"], s["key"]
        assert s["from"]["amount"] and s["from"]["unit"]
        for p in s["packages"]:
            assert p["price"]["amount"] is not None and p["type"] != "rental"
    assert c["depositRate"] == 0.3


def test_discontinued_quote_and_booking_blocked():
    q = httpx.post(f"{BASE}/quote", json={"category": "Vehicle Rental", "packageId": "rent-transit", "fields": {"rentalPeriod": "Daily", "quantity": 1}}, timeout=20)
    assert q.status_code == 410 and "no longer offered" in q.json()["detail"]
    b = httpx.post(f"{BASE}/bookings", json={"customerName": "T", "email": "t@example.com", "phone": "07700900123", "category": "Vehicle Rental",
                                               "packageId": "rent-transit", "fields": {"rentalPeriod": "Daily", "quantity": 1}, "bookingDate": "2027-01-10",
                                               "timeSlot": "Morning 08:00–12:00", "termsAccepted": True, "privacyAccepted": True, "insuranceAccepted": True, "accuracyAccepted": True}, timeout=20)
    assert b.status_code == 410
    ok = httpx.post(f"{BASE}/quote", json={"category": "Removals", "packageId": "rem-1man", "fields": {"hours": 2}}, timeout=20)
    assert ok.status_code == 200 and ok.json()["total"] > 0


def test_booking_lookup_redacted_for_anonymous_and_idempotent(staff):
    key = uuid.uuid4().hex
    import random
    day = f"2027-{random.randint(3, 12):02d}-{random.randint(1, 28):02d}"
    payload = {"customerName": "Redact Test", "email": "redact@example.com", "phone": "07700900124", "category": "Removals", "packageId": "rem-1man",
               "fields": {"hours": 1}, "bookingDate": day, "timeSlot": "Afternoon 12:00–17:00", "pickup": "1 Test St, Dundee DD1 1AA",
               "dropoff": "2 Test St, Dundee DD2 2BB", "stops": ["3 Mid St"], "details": {"items": "sofa", "stairs": 1}, "idempotencyKey": key,
               "termsAccepted": True, "privacyAccepted": True, "insuranceAccepted": True, "accuracyAccepted": True}
    b1 = httpx.post(f"{BASE}/bookings", json=payload, timeout=20)
    assert b1.status_code == 200, b1.text
    b2 = httpx.post(f"{BASE}/bookings", json=payload, timeout=20)
    assert b2.status_code == 200 and b2.json()["id"] == b1.json()["id"], "replayed submission must not create a duplicate"
    bid = b1.json()["id"]
    assert b1.json()["service"] == "removals" and b1.json()["stops"] == ["3 Mid St"]
    anon = httpx.get(f"{BASE}/bookings/{bid}", timeout=20).json()
    assert "phone" not in anon and "pickup" not in anon and anon["email"].startswith("r***@")
    full = httpx.get(f"{BASE}/bookings/{bid}", headers=staff, timeout=20).json()
    assert full["phone"] == "07700900124" and full["pickup"].startswith("1 Test St")
    httpx.patch(f"{BASE}/bookings/{bid}/status", headers=staff, json={"status": "Cancelled"}, timeout=20)


def test_blocks_requires_staff(staff):
    assert httpx.get(f"{BASE}/blocks", timeout=20).status_code == 401
    assert httpx.get(f"{BASE}/blocks", headers=staff, timeout=20).status_code == 200


# ---------------------------------------------------------------- verification
def test_document_checklist_and_review_flow(staff, driver):
    me = httpx.get(f"{BASE}/drivers/me", headers=driver["headers"], timeout=20).json()
    assert len(me["checklist"]) == 7 and all(r["status"] == "missing" for r in me["checklist"])
    assert me["verification"]["allApproved"] is False and me["verification"]["requiredTotal"] == 7

    up = httpx.post(f"{BASE}/uploads/driver-doc-base64", headers=driver["headers"], json={"docType": "Driving licence", "dataUrl": PNG_1x1, "filename": "lic.png", "expiresAt": "2030-01-01"}, timeout=30)
    assert up.status_code == 200, up.text
    assert up.json()["docType"] == "licence" and up.json()["status"] == "submitted"
    file_id = up.json()["fileId"]
    me = httpx.get(f"{BASE}/drivers/me", headers=driver["headers"], timeout=20).json()
    lic = next(r for r in me["checklist"] if r["key"] == "licence")
    assert lic["status"] == "submitted" and lic["doc"]["expiresAt"] == "2030-01-01"

    # driver docs are private: anonymous + other roles get 403
    assert httpx.get(f"{BASE}/files/{file_id}", timeout=20).status_code == 403
    assert httpx.get(f"{BASE}/files/{file_id}", headers=staff, timeout=20).status_code == 200

    # reject needs a reason
    bad = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/documents/{file_id}", headers=staff, json={"status": "rejected"}, timeout=20)
    assert bad.status_code == 400
    rej = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/documents/{file_id}", headers=staff, json={"status": "rejected", "reason": "Photo is blurred"}, timeout=20)
    assert rej.status_code == 200
    me = httpx.get(f"{BASE}/drivers/me", headers=driver["headers"], timeout=20).json()
    lic = next(r for r in me["checklist"] if r["key"] == "licence")
    assert lic["status"] == "rejected" and lic["doc"]["reason"] == "Photo is blurred" and lic["doc"]["reviewedBy"] == STAFF["email"]

    # resubmit → latest upload wins → submitted; approve it
    up2 = httpx.post(f"{BASE}/uploads/driver-doc-base64", headers=driver["headers"], json={"docType": "licence", "dataUrl": PNG_1x1}, timeout=30).json()
    ok = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/documents/{up2['fileId']}", headers=staff, json={"status": "approved", "expiresAt": "2031-05-05"}, timeout=20).json()
    lic = next(r for r in ok["checklist"] if r["key"] == "licence")
    assert lic["status"] == "approved" and lic["uploads"] == 2 and ok["verification"]["approved"] == 1

    # verify without all docs → blocked; override without reason → blocked; override with reason → exception recorded
    v = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "verified"}, timeout=20)
    assert v.status_code == 400 and "Not all required documents" in v.json()["detail"]
    v2 = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "verified", "override": True}, timeout=20)
    assert v2.status_code == 400
    v3 = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "verified", "override": True, "note": "Documents checked in person at depot"}, timeout=20)
    assert v3.status_code == 200, v3.text
    det = httpx.get(f"{BASE}/admin/drivers/{driver['id']}", headers=staff, timeout=20).json()
    assert det["status"] == "verified" and det["verificationException"]["by"] == STAFF["email"]
    assert det["verification"]["badgeConsistent"] is True and det["statusHistory"][-1]["status"] == "verified"

    # suspend requires a reason, records it, and the driver shows up in filters
    s0 = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "suspended"}, timeout=20)
    assert s0.status_code == 400
    s1 = httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "suspended", "note": "Insurance lapsed"}, timeout=20)
    assert s1.status_code == 200
    lst = httpx.get(f"{BASE}/admin/drivers", headers=staff, params={"status": "suspended", "q": "V3 Test"}, timeout=20).json()
    assert any(d["id"] == driver["id"] for d in lst)
    # restore to verified for the payout tests below
    httpx.patch(f"{BASE}/admin/drivers/{driver['id']}/status", headers=staff, json={"status": "verified", "override": True, "note": "test restore"}, timeout=20)


# ---------------------------------------------------------------- payout state machine (DB-seeded paid job)
def _seed_job(driver_id: str, status: str, **extra):
    from motor.motor_asyncio import AsyncIOMotorClient
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

    async def run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"])
        db = client[os.environ["DB_NAME"]]
        job = {"id": f"JOB-V3{uuid.uuid4().hex[:6].upper()}", "customerToken": uuid.uuid4().hex, "jobType": "V3 test move", "status": status,
               "paymentStatus": "paid", "escrowStatus": "held", "payoutStatus": "held", "assignedDriverId": driver_id, "acceptedAmount": 100.0,
               "commission": 5.0, "driverEarnings": 95.0, "customerEmail": "v3cust@example.com", "customerName": "V3 Customer",
               "pickupFull": "1 A St, Dundee DD1 1AA", "deliveryFull": "2 B St, Perth PH1 1AA", "date": "2027-03-03", "createdAt": "2026-10-01T00:00:00+00:00",
               "paidAt": "2026-10-01T00:00:00+00:00", "test": True, **extra}
        await db.jobs.insert_one(dict(job))
        client.close()
        return job
    return asyncio.run(run())


def _cleanup_job(job_id: str):
    from motor.motor_asyncio import AsyncIOMotorClient

    async def run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"])
        await client[os.environ["DB_NAME"]].jobs.delete_one({"id": job_id})
        client.close()
    asyncio.run(run())


def test_delivery_requires_pod_then_payout_awaits_approval(staff, driver):
    job = _seed_job(driver["id"], "loading")
    try:
        no_pod = httpx.patch(f"{BASE}/jobs/{job['id']}/driver-status", headers=driver["headers"], json={"status": "delivered"}, timeout=20)
        assert no_pod.status_code == 400 and "Proof of delivery" in no_pod.json()["detail"]
        ref = uuid.uuid4().hex
        ok = httpx.patch(f"{BASE}/jobs/{job['id']}/driver-status", headers=driver["headers"],
                         json={"status": "delivered", "clientRef": ref, "pod": {"photos": [PNG_1x1], "recipientName": "Mrs Smith", "note": "left in hall"}}, timeout=30)
        assert ok.status_code == 200, ok.text
        dup = httpx.patch(f"{BASE}/jobs/{job['id']}/driver-status", headers=driver["headers"],
                          json={"status": "delivered", "clientRef": ref, "pod": {"photos": [PNG_1x1]}}, timeout=30)
        assert dup.status_code == 200 and dup.json().get("duplicate") is True, "replayed delivery must be a no-op"

        view = httpx.get(f"{BASE}/jobs/{job['id']}/manage", params={"token": job["customerToken"]}, timeout=20).json()
        assert view["status"] == "delivered" and len(view["pod"]["photoFileIds"]) == 1 and view["pod"]["recipientName"] == "Mrs Smith"
        pid = view["pod"]["photoFileIds"][0]
        assert httpx.get(f"{BASE}/files/{pid}", timeout=20).status_code == 403
        assert httpx.get(f"{BASE}/files/{pid}", params={"jobToken": job["customerToken"]}, timeout=20).status_code == 200

        # payout approval must wait for completion
        early = httpx.post(f"{BASE}/admin/jobs/{job['id']}/payout/approve", headers=staff, json={}, timeout=20)
        assert early.status_code == 400
        done = httpx.post(f"{BASE}/jobs/{job['id']}/confirm-complete", params={"token": job["customerToken"]}, timeout=20).json()
        assert done["status"] == "completed" and done["payoutStatus"] == "awaiting_approval"
        again = httpx.post(f"{BASE}/jobs/{job['id']}/confirm-complete", params={"token": job["customerToken"]}, timeout=20).json()
        assert again["payoutStatus"] == "awaiting_approval", "double confirm must not change money state"

        # can't delete a paid job; archive blocked while payout outstanding
        assert httpx.delete(f"{BASE}/admin/jobs/{job['id']}", headers=staff, timeout=20).status_code == 400
        assert httpx.post(f"{BASE}/admin/jobs/{job['id']}/archive", headers=staff, json={"reason": "x"}, timeout=20).status_code == 400

        pay = httpx.get(f"{BASE}/admin/payouts", headers=staff, timeout=20).json()
        row = next(p for p in pay if p["id"] == job["id"])
        assert row["payoutStatus"] == "awaiting_approval" and row["hasPod"] is True

        appr = httpx.post(f"{BASE}/admin/jobs/{job['id']}/payout/approve", headers=staff, json={"note": "ok"}, timeout=20)
        assert appr.status_code == 200, appr.text
        assert appr.json()["payoutStatus"] == "due"  # throwaway driver has no Stripe Connect → manual
        twice = httpx.post(f"{BASE}/admin/jobs/{job['id']}/payout/approve", headers=staff, json={}, timeout=20)
        assert twice.status_code == 400
        paid = httpx.patch(f"{BASE}/admin/jobs/{job['id']}/payout", headers=staff, timeout=20)
        assert paid.status_code == 200 and paid.json()["payoutStatus"] == "paid"
        arch = httpx.post(f"{BASE}/admin/jobs/{job['id']}/archive", headers=staff, json={"reason": "Settled"}, timeout=20)
        assert arch.status_code == 200
        ids = [j["id"] for j in httpx.get(f"{BASE}/admin/jobs", headers=staff, timeout=20).json()]
        assert job["id"] not in ids
        ids2 = [j["id"] for j in httpx.get(f"{BASE}/admin/jobs", headers=staff, params={"includeArchived": "true"}, timeout=20).json()]
        assert job["id"] in ids2
    finally:
        _cleanup_job(job["id"])


def test_dispute_holds_payout_until_resolved(staff, driver):
    job = _seed_job(driver["id"], "delivered", pod={"photoFileIds": [], "signaturePaths": [[1, 2]], "at": "2026-10-02T00:00:00+00:00"})
    try:
        d = httpx.post(f"{BASE}/jobs/{job['id']}/dispute", json={"token": job["customerToken"], "reason": "Scratched table"}, timeout=20)
        assert d.status_code == 200
        done = httpx.post(f"{BASE}/jobs/{job['id']}/confirm-complete", params={"token": job["customerToken"]}, timeout=20).json()
        assert done["payoutStatus"] == "held"
        blocked = httpx.post(f"{BASE}/admin/jobs/{job['id']}/payout/approve", headers=staff, json={"overrideHold": True, "note": "x"}, timeout=20)
        assert blocked.status_code == 400 and "dispute" in blocked.json()["detail"].lower()
        rep = httpx.get(f"{BASE}/admin/reporting", headers=staff, params={"period": "month"}, timeout=20).json()
        assert any(h["id"] == job["id"] for h in rep["heldReasons"]) and rep["periodLabel"] == "This month"
        for k in ("customerPayments", "commission", "directRevenue", "driverEarnings", "payoutsAwaitingApproval", "payoutsHeld", "payoutsDue", "payoutsCompleted", "refundsDue", "refundsCompleted"):
            assert k in rep
        res = httpx.patch(f"{BASE}/admin/jobs/{job['id']}/dispute", headers=staff, json={"resolution": "Goodwill agreed"}, timeout=20).json()
        assert res["payoutStatus"] == "awaiting_approval"
    finally:
        _cleanup_job(job["id"])


def test_admin_cancel_needs_reason_and_flags_refund(staff, driver):
    job = _seed_job(driver["id"], "accepted")
    try:
        assert httpx.post(f"{BASE}/admin/jobs/{job['id']}/cancel", headers=staff, json={"reason": ""}, timeout=20).status_code == 400
        r = httpx.post(f"{BASE}/admin/jobs/{job['id']}/cancel", headers=staff, json={"reason": "Customer no longer needs the move"}, timeout=20).json()
        assert r["status"] == "cancelled" and r["refund"] is True
        refunds = httpx.get(f"{BASE}/admin/refunds", headers=staff, timeout=20).json()
        assert any(x["id"] == job["id"] and x["refundStatus"] == "due" for x in refunds)
    finally:
        _cleanup_job(job["id"])


def test_alerts_include_new_sections(staff):
    a = httpx.get(f"{BASE}/admin/alerts", headers=staff, timeout=20).json()
    for k in ("discontinuedBookings", "verificationIssues", "dispatchReviewJobs", "payoutsAwaitingApproval", "payoutsHeld"):
        assert k in a
