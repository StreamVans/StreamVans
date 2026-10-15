"""Parcel Receiving Staff (restricted depot role) — acceptance checks from the brief.
Run: cd /app/backend && python -m pytest tests/test_depot_staff.py -q

Covers: scan → receive → sort bay → daily records; duplicate scans don't inflate totals; receiving never
completes a delivery or releases money; restricted data is blocked by direct API calls; staff can't change
their role/depot or confirmed records; every receipt identifies staff, depot and timestamp; supervisor
corrections keep an audit history; unknown barcodes never create parcel records.
"""
import os
import uuid

import httpx
import pytest

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"
REVIEW = {"email": "review@streamvans.com", "password": "Review123!"}
DEPOT = {"email": "depot@streamvans.com", "password": "Depot123!"}


def _h(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def admin():
    r = httpx.post(f"{BASE}/auth/staff/login", json=REVIEW, timeout=20)
    assert r.status_code == 200, r.text
    return _h(r.json()["token"])


@pytest.fixture(scope="module")
def staff():
    r = httpx.post(f"{BASE}/depot/login", json=DEPOT, timeout=20)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["staff"]["role"] == "depot_staff" and "password_hash" not in body["staff"]
    return _h(body["token"])


@pytest.fixture(scope="module")
def batch(admin):
    """A fresh expected manifest at the demo depot so every run has receivable parcels (cleaned up after)."""
    st = httpx.get(f"{BASE}/courier/settings", headers=admin, timeout=20).json()
    partner = st["partners"][0]
    depot = next(d for d in st["depots"] if d["id"] == "DEP-DUNDEE")
    tag = uuid.uuid4().hex[:6].upper()
    b = httpx.post(f"{BASE}/courier/batches", json={"partnerId": partner["id"], "depotId": depot["id"], "deliveryDate": "2026-12-01", "reference": f"RCV-{tag}"}, headers=admin, timeout=20)
    assert b.status_code == 200, b.text
    bid = b.json()["id"]
    codes = [f"RCV{tag}01", f"RCV{tag}02", f"RCV{tag}03"]
    csv = "barcode,recipient,address,postcode\n" + "\n".join(f"{c},Test Person,1 High St,DD1 1AA" for c in codes)
    imp = httpx.post(f"{BASE}/courier/batches/{bid}/parcels/import", json={"csvText": csv}, headers=admin, timeout=20).json()
    assert imp["imported"] == 3, imp
    yield {"id": bid, "codes": codes, "tag": tag}
    # cleanup — remove test parcels/receipts/batch so the demo DB stays tidy
    import asyncio
    import motor.motor_asyncio as m
    from dotenv import load_dotenv
    load_dotenv("/app/backend/.env")

    async def _clean():
        db = m.AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        await db.courier_parcels.delete_many({"batchId": bid})
        await db.courier_receipts.delete_many({"batchId": bid})
        await db.courier_receipts.delete_many({"barcode": {"$regex": f"^RCV{tag}|^UNKNOWN{tag}"}})
        await db.courier_incidents.delete_many({"batchId": bid})
        await db.courier_events.delete_many({"batchId": bid})
        await db.courier_batches.delete_one({"id": bid})
        await db.depot_staff.delete_many({"email": {"$regex": f"^rcv_{tag.lower()}"}})
    asyncio.run(_clean())


# ---------------------------------------------------------------- login / profile
def test_login_rejects_bad_password():
    r = httpx.post(f"{BASE}/depot/login", json={"email": DEPOT["email"], "password": "wrong"}, timeout=20)
    assert r.status_code == 401


def test_home_shape(staff):
    r = httpx.get(f"{BASE}/depot/home", headers=staff, timeout=20)
    assert r.status_code == 200, r.text
    h = r.json()
    for k in ("staff", "depot", "date", "receivedByMe", "depotTotal", "recent", "exceptionTypes"):
        assert k in h, k
    assert h["depot"]["id"] == "DEP-DUNDEE"
    assert h["staff"]["name"]


# ---------------------------------------------------------------- scan → receive → records
def test_receive_flow_and_duplicates(staff, batch):
    code = batch["codes"][0]
    look = httpx.get(f"{BASE}/depot/lookup", params={"barcode": code.lower()}, headers=staff, timeout=20).json()
    assert look["result"] == "receivable" and look["canReceive"] is True
    p = look["parcel"]
    assert p["sortingBay"] and p["postcode"] == "DD1 1AA" and p["batchReference"].startswith("RCV-")
    # Only receiving information — no customer / money / driver data
    for forbidden in ("recipient", "phone", "email", "pod", "price", "driverName", "trackingToken"):
        assert forbidden not in p, forbidden

    before = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()
    r = httpx.post(f"{BASE}/depot/receive", json={"barcode": code}, headers=staff, timeout=20).json()
    assert r["result"] == "received", r
    rec = r["receipt"]
    assert rec["staffId"] and rec["staffName"] and rec["depotId"] == "DEP-DUNDEE" and rec["at"] and rec["localDate"]
    assert r["parcel"]["status"] == "received"

    # Repeated scan → Already received with the original time, no second record
    dup = httpx.post(f"{BASE}/depot/receive", json={"barcode": code}, headers=staff, timeout=20).json()
    assert dup["result"] == "already_received" and dup["originalAt"] == rec["at"] and dup["originalBy"] == rec["staffName"]
    dup2 = httpx.get(f"{BASE}/depot/lookup", params={"barcode": code}, headers=staff, timeout=20).json()
    assert dup2["result"] == "already_received" and dup2["canReceive"] is False

    after = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()
    assert after["receivedByMe"] == before["receivedByMe"] + 1
    assert after["depotTotal"] == before["depotTotal"] + 1
    mine = [i for i in after["items"] if i["barcode"] == code]
    assert len(mine) == 1 and mine[0]["byMe"] is True and mine[0]["status"] == "received" and mine[0]["sortingBay"]


def test_offline_sync_is_idempotent(staff, batch):
    code = batch["codes"][1]
    ref = f"client-{uuid.uuid4().hex[:8]}"
    scans = [{"barcode": code, "clientRef": ref}, {"barcode": code, "clientRef": ref}]
    before = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()["depotTotal"]
    r = httpx.post(f"{BASE}/depot/receive/sync", json={"scans": scans}, headers=staff, timeout=20).json()
    assert [x["result"] for x in r["results"]] == ["received", "already_received"]
    # replaying the whole queue again changes nothing
    r2 = httpx.post(f"{BASE}/depot/receive/sync", json={"scans": scans}, headers=staff, timeout=20).json()
    assert all(x["result"] == "already_received" for x in r2["results"])
    after = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()["depotTotal"]
    assert after == before + 1


def test_receive_with_exception_creates_incident_not_status_change(staff, admin, batch):
    code = batch["codes"][2]
    r = httpx.post(f"{BASE}/depot/receive", json={"barcode": code, "exception": {"type": "damaged", "note": "box crushed"}}, headers=staff, timeout=20).json()
    assert r["result"] == "received" and r["receipt"]["exception"]["type"] == "damaged"
    assert r["parcel"]["status"] == "received"   # receiving stage only — not 'damaged', not delivered
    incs = httpx.get(f"{BASE}/courier/incidents", headers=admin, timeout=20).json()
    mine = [i for i in incs if i["barcode"] == code and i.get("source") == "receiving"]
    assert mine and mine[0]["status"] == "open" and mine[0]["type"] == "damaged"


def test_unknown_barcode_is_exception_and_creates_no_parcel(staff, admin, batch):
    code = f"UNKNOWN{batch['tag']}"
    r = httpx.post(f"{BASE}/depot/receive", json={"barcode": code}, headers=staff, timeout=20).json()
    assert r["result"] == "unknown" and r["parcel"] is None and r["receipt"]["status"] == "exception"
    # Nothing was created in the parcel store (admin search sees nothing)
    found = httpx.get(f"{BASE}/courier/parcels/search", params={"q": code}, headers=admin, timeout=20).json()
    assert not [p for p in found if p["barcode"] == code]
    # unknown report without a barcode is allowed (unreadable label)
    rep = httpx.post(f"{BASE}/depot/exceptions", json={"type": "unreadable_label", "note": "label torn"}, headers=staff, timeout=20)
    assert rep.status_code == 200 and rep.json()["receipt"]["status"] == "exception"


def test_receiving_never_touches_deliveries_or_money(staff):
    # A parcel already allocated to a route / on a van cannot be "received" and nothing downstream changes.
    r = httpx.post(f"{BASE}/depot/receive", json={"barcode": "NLP100001"}, headers=staff, timeout=20).json()
    assert r["result"] in ("already_received", "not_receivable")
    assert r["parcel"]["status"] != "delivered"
    # No endpoints exist for this role to deliver, complete jobs or approve payouts
    for path in ("/courier/driver/parcels/PCL-X/deliver", "/admin/jobs/JOB-REVIEW003/payout/approve", "/admin/jobs/JOB-REVIEW003/complete"):
        assert httpx.post(f"{BASE}{path}", json={}, headers=staff, timeout=20).status_code in (401, 403)


# ---------------------------------------------------------------- server-side permission enforcement
@pytest.mark.parametrize("path", [
    "/admin/reporting", "/admin/payouts", "/admin/refunds", "/admin/disputes",            # money
    "/admin/drivers", "/courier/drivers", "/drivers/me", "/drivers/my-jobs",             # drivers
    "/admin/jobs", "/jobs/available", "/customers/me", "/customers/my-orders",           # jobs / bids / customers
    "/courier/batches", "/courier/rounds", "/courier/dispatch", "/courier/parcels/search?q=NLP",  # depot ops beyond receiving
    "/admin/depot-staff", "/admin/receiving", "/admin/alerts", "/bookings",              # admin / other depots
])
def test_depot_token_blocked_everywhere_else(staff, path):
    r = httpx.get(f"{BASE}{path}", headers=staff, timeout=20)
    assert r.status_code in (401, 403), f"{path} → {r.status_code}"


def test_staff_cannot_change_role_depot_or_records(staff):
    me = httpx.get(f"{BASE}/depot/me", headers=staff, timeout=20).json()
    # No self-service PATCH exists
    assert httpx.patch(f"{BASE}/depot/me", json={"depotId": "DEP-OTHER", "role": "staff"}, headers=staff, timeout=20).status_code in (404, 405)
    assert httpx.patch(f"{BASE}/admin/depot-staff/{me['id']}", json={"depotId": "DEP-OTHER"}, headers=staff, timeout=20).status_code in (401, 403)
    # Cannot void / delete receipts
    day = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()
    if day["items"]:
        rid = day["items"][0]["id"]
        assert httpx.post(f"{BASE}/admin/receiving/{rid}/void", json={"reason": "x"}, headers=staff, timeout=20).status_code in (401, 403)
        assert httpx.delete(f"{BASE}/depot/received/{rid}", headers=staff, timeout=20).status_code in (401, 403, 404, 405)
    assert httpx.get(f"{BASE}/depot/me", headers=staff, timeout=20).json()["depotId"] == me["depotId"]


def test_other_roles_cannot_use_depot_endpoints(admin):
    assert httpx.get(f"{BASE}/depot/home", headers=admin, timeout=20).status_code == 403
    assert httpx.post(f"{BASE}/depot/receive", json={"barcode": "X"}, headers=admin, timeout=20).status_code == 403
    assert httpx.get(f"{BASE}/depot/home", timeout=20).status_code == 401


# ---------------------------------------------------------------- admin management + audit
def test_admin_manages_accounts_and_voids_with_audit(admin, batch):
    email = f"rcv_{batch['tag'].lower()}@example.com"
    c = httpx.post(f"{BASE}/admin/depot-staff", json={"name": "Temp Receiver", "email": email, "password": "Receiver123", "depotId": "DEP-DUNDEE"}, headers=admin, timeout=20)
    assert c.status_code == 200, c.text
    acc = c.json()
    assert "password_hash" not in acc and acc["status"] == "active"
    assert httpx.post(f"{BASE}/admin/depot-staff", json={"name": "Dup", "email": email, "password": "Receiver123", "depotId": "DEP-DUNDEE"}, headers=admin, timeout=20).status_code == 409
    # new account can log in and is scoped to its depot
    tok = _h(httpx.post(f"{BASE}/depot/login", json={"email": email, "password": "Receiver123"}, timeout=20).json()["token"])
    assert httpx.get(f"{BASE}/depot/home", headers=tok, timeout=20).json()["depot"]["id"] == "DEP-DUNDEE"
    # disable → immediately locked out (not at token expiry)
    p = httpx.patch(f"{BASE}/admin/depot-staff/{acc['id']}", json={"status": "disabled"}, headers=admin, timeout=20)
    assert p.status_code == 200 and p.json()["status"] == "disabled"
    assert httpx.get(f"{BASE}/depot/home", headers=tok, timeout=20).status_code == 401
    assert httpx.post(f"{BASE}/depot/login", json={"email": email, "password": "Receiver123"}, timeout=20).status_code == 401
    lst = httpx.get(f"{BASE}/admin/depot-staff", headers=admin, timeout=20).json()
    row = next(s for s in lst["staff"] if s["id"] == acc["id"])
    assert any("status → disabled" in ch for a in row["audit"] for ch in a.get("changes", []))

    # supervisor void of a confirmed receipt keeps history and reverts the parcel to expected
    log = httpx.get(f"{BASE}/admin/receiving", headers=admin, timeout=20).json()
    rec = next(i for i in log["items"] if i["barcode"] == batch["codes"][0] and i["status"] == "received")
    assert httpx.post(f"{BASE}/admin/receiving/{rec['id']}/void", json={"reason": "x"}, headers=admin, timeout=20).status_code == 422  # reason too short
    v = httpx.post(f"{BASE}/admin/receiving/{rec['id']}/void", json={"reason": "Wrong parcel scanned"}, headers=admin, timeout=20)
    assert v.status_code == 200, v.text
    assert v.json()["status"] == "voided" and v.json()["corrections"][0]["reason"] == "Wrong parcel scanned" and v.json()["corrections"][0]["by"]
    assert httpx.post(f"{BASE}/admin/receiving/{rec['id']}/void", json={"reason": "again"}, headers=admin, timeout=20).status_code == 400
    look = httpx.get(f"{BASE}/depot/lookup", params={"barcode": batch["codes"][0]}, headers=_h(httpx.post(f"{BASE}/depot/login", json=DEPOT, timeout=20).json()["token"]), timeout=20).json()
    assert look["result"] == "receivable"
    summary = next(s for s in log["summary"] if s["depotId"] == "DEP-DUNDEE")
    assert {"received", "exceptions", "staff", "voided", "sorted"} <= set(summary.keys())


# ---------------------------------------------------------------- sort scan · expected list · shift report
def test_sort_scan_receives_and_sorts_in_one(staff, admin, batch):
    """A sort scan on an 'expected' parcel receives + sorts it; a second sort scan says Already sorted; bays update live."""
    tag = uuid.uuid4().hex[:6].upper()
    bid = httpx.post(f"{BASE}/courier/batches", json={"partnerId": httpx.get(f"{BASE}/courier/partners", headers=admin).json()[0]["id"], "depotId": "DEP-DUNDEE", "deliveryDate": "2026-12-02", "reference": f"SRT-{tag}"}, headers=admin, timeout=20).json()["id"]
    codes = [f"SRT{tag}01", f"SRT{tag}02"]
    httpx.post(f"{BASE}/courier/batches/{bid}/parcels/import", json={"csvText": "barcode,recipient,address,postcode\n" + "\n".join(f"{c},T,1 St,DD2 1AA" for c in codes)}, headers=admin, timeout=20)
    try:
        bays0 = httpx.get(f"{BASE}/depot/bays", headers=staff, timeout=20).json()
        bay0 = next(b for b in bays0["bays"] if b["id"] == "AREA-DUNDEE")
        # expected → sort scan receives AND sorts
        r = httpx.post(f"{BASE}/depot/sort", json={"barcode": codes[0], "clientRef": f"s-{tag}-1", "action": "sort"}, headers=staff, timeout=20).json()
        assert r["result"] == "received_sorted" and r["bay"]["id"] == "AREA-DUNDEE" and r["parcel"]["status"] == "sorted"
        assert r["receipt"]["staffId"] and r["receipt"]["depotId"] == "DEP-DUNDEE" and r["receipt"]["sortingBay"] == r["bay"]["name"]
        # received → sort scan sorts only
        assert httpx.post(f"{BASE}/depot/receive", json={"barcode": codes[1]}, headers=staff, timeout=20).json()["result"] == "received"
        r2 = httpx.post(f"{BASE}/depot/sort", json={"barcode": codes[1], "action": "sort"}, headers=staff, timeout=20).json()
        assert r2["result"] == "sorted"
        # duplicates: sort again → already_sorted w/ original time; receive again → already_received
        again = httpx.post(f"{BASE}/depot/sort", json={"barcode": codes[0], "action": "sort"}, headers=staff, timeout=20).json()
        assert again["result"] == "already_sorted" and again["originalAt"] and again["bay"]["name"] == r["bay"]["name"]
        assert httpx.post(f"{BASE}/depot/receive", json={"barcode": codes[0]}, headers=staff, timeout=20).json()["result"] == "already_received"
        # idempotent offline replay of the sort scan (same clientRef)
        rep = httpx.post(f"{BASE}/depot/receive/sync", json={"scans": [{"barcode": codes[0], "clientRef": f"s-{tag}-1", "action": "sort"}]}, headers=staff, timeout=20).json()
        assert rep["results"][0]["result"] == "already_sorted"
        # live bay board moved both parcels into the bay; daily counts have sorted figures
        bays1 = httpx.get(f"{BASE}/depot/bays", headers=staff, timeout=20).json()
        bay1 = next(b for b in bays1["bays"] if b["id"] == "AREA-DUNDEE")
        assert bay1["sorted"] == bay0["sorted"] + 2 and bay1["awaiting"] == bay0["awaiting"]
        day = httpx.get(f"{BASE}/depot/received", headers=staff, timeout=20).json()
        assert day["sortedByMe"] >= 2 and day["sortedTotal"] >= day["sortedByMe"]
        assert day["receivedByMe"] == day["depotTotal"] or day["receivedByMe"] <= day["depotTotal"]
        # a parcel already on a route can't be sorted
        assert httpx.post(f"{BASE}/depot/sort", json={"barcode": "NLP100001", "action": "sort"}, headers=staff, timeout=20).json()["result"] in ("not_sortable", "already_received")
        # sorting is a receiving-stage action only — admin token can't use it, depot token can't touch admin sort tools
        assert httpx.post(f"{BASE}/depot/sort", json={"barcode": codes[0]}, headers=admin, timeout=20).status_code == 403
    finally:
        import asyncio
        import motor.motor_asyncio as m
        from dotenv import load_dotenv
        load_dotenv("/app/backend/.env")

        async def _clean():
            db = m.AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
            await db.courier_parcels.delete_many({"batchId": bid})
            await db.courier_receipts.delete_many({"batchId": bid})
            await db.courier_events.delete_many({"batchId": bid})
            await db.courier_batches.delete_one({"id": bid})
        asyncio.run(_clean())


def test_expected_list_tracks_manifest_completion(staff, batch):
    exp = httpx.get(f"{BASE}/depot/expected", headers=staff, timeout=20).json()
    assert {"date", "depot", "manifests", "totals"} <= set(exp.keys())
    for mf in exp["manifests"]:
        assert {"batchId", "reference", "partnerName", "expected", "received", "remaining", "complete"} <= set(mf.keys())
        assert mf["received"] + mf["remaining"] == mf["expected"]
        assert mf["complete"] == (mf["expected"] > 0 and mf["remaining"] == 0)
    home = httpx.get(f"{BASE}/depot/home", headers=staff, timeout=20).json()
    assert home["expected"]["totals"] == exp["totals"] and "sortedByMe" in home


def test_admin_shift_report_text(admin, staff):
    r = httpx.get(f"{BASE}/admin/receiving/report", headers=admin, timeout=20)
    assert r.status_code == 200, r.text
    rep = r.json()
    assert rep["date"] and isinstance(rep["depots"], list) and rep["text"].startswith("StreamVans — Depot receiving report")
    dundee = next(d for d in rep["depots"] if d["depotId"] == "DEP-DUNDEE")
    assert {"received", "sorted", "exceptions", "voided", "staff", "manifests"} <= set(dundee.keys())
    assert "DUNDEE HUB" in rep["text"] and "Received " in rep["text"] and "Sorted " in rep["text"]
    for s in dundee["staff"]:
        assert s["staffName"] and "firstAt" in s and "lastAt" in s
        assert s["staffName"] in rep["text"]
    # no money / customer fields anywhere in the report payload
    assert not any(k in rep["text"].lower() for k in ("£", "payout", "commission", "recipient"))
    # receiving staff cannot pull the report
    assert httpx.get(f"{BASE}/admin/receiving/report", headers=staff, timeout=20).status_code in (401, 403)
