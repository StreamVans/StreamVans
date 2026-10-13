"""E2E smoke for the courier pipeline (admin → driver → public tracking). Run: python3 backend/tests/test_courier_e2e.py"""
import os
import sys
import requests

BASE = os.environ.get("BASE", "http://localhost:8001/api")


def login(path, email, pw):
    r = requests.post(f"{BASE}/{path}", json={"email": email, "password": pw}); r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['token']}"}


def main():
    staff = login("auth/staff/login", "review@streamvans.com", "Review123!")   # review login sees demo scope
    driver = login("drivers/login", "review@streamvans.com", "Review123!")
    did = requests.get(f"{BASE}/drivers/me", headers=driver).json()["id"]

    st = requests.get(f"{BASE}/courier/settings", headers=staff).json()
    assert st["checklist"]["ready"], st["checklist"]
    partner = st["partners"][0]
    # settings CRUD
    a = requests.post(f"{BASE}/courier/areas", json={"name": "Perth", "postcodes": ["PH1", "PH2"], "depotId": st["depots"][0]["id"]}, headers=staff); assert a.ok, a.text
    assert requests.delete(f"{BASE}/courier/areas/{a.json()['id']}", headers=staff).ok

    # batch + import (with email column) + scans
    b = requests.post(f"{BASE}/courier/batches", json={"partnerId": partner["id"], "deliveryDate": "2026-10-14", "reference": "E2E-TEST"}, headers=staff); assert b.ok, b.text
    bid = b.json()["id"]
    csv = "tracking,name,address,postcode,phone,email,notes\nE2E0001,Ann Test,1 High St,DD1 1AA,07700000001,ann@example.com,porch\nE2E0002,Bob Test,2 High St,DD1 1AB,07700000002,,\nE2E0003,Cat Test,9 Ferry Rd,DD5 2ZZ,,,"
    imp = requests.post(f"{BASE}/courier/batches/{bid}/parcels/import", json={"csvText": csv}, headers=staff).json(); assert imp["imported"] == 3, imp
    for code in ["E2E0001", "E2E0002", "E2E0003", "E2E9999"]:
        r = requests.post(f"{BASE}/courier/batches/{bid}/parcels/scan", json={"barcode": code, "mode": "receive"}, headers=staff).json()
        assert r["result"] in ("received", "unexpected"), r
    assert requests.post(f"{BASE}/courier/batches/{bid}/parcels/scan", json={"barcode": "E2E0001", "mode": "receive"}, headers=staff).json()["result"] == "duplicate"
    assert requests.post(f"{BASE}/courier/batches/{bid}/parcels/scan", json={"barcode": "E2E0001", "mode": "sort"}, headers=staff).json()["result"] == "sorted"
    # unauthorised access
    assert requests.get(f"{BASE}/courier/batches", headers=driver).status_code in (401, 403)

    # routes (zone grouping: DD1+DD5 both in "Dundee & Broughty Ferry" → 1 round)
    br = requests.post(f"{BASE}/courier/batches/{bid}/build-routes", json={"maxParcelsPerRound": 40}, headers=staff).json()
    assert br["created"] == 1 and br["rounds"][0]["zoneName"] and br["skippedNoAddress"] == 1, {k: v for k, v in br.items() if k != "rounds"}
    rid = br["rounds"][0]["id"]
    # dispatch + assign
    d = requests.get(f"{BASE}/courier/dispatch?date=2026-10-14", headers=staff).json(); assert any(r["id"] == rid for r in d["awaiting"]), d
    pr = requests.patch(f"{BASE}/courier/rounds/{rid}", json={"driverId": did, "reason": "e2e"}, headers=staff); assert pr.ok, pr.text
    assert pr.json()["dispatchStage"] == "driver_accepted"
    ev = requests.get(f"{BASE}/courier/rounds/{rid}/events", headers=staff).json(); assert any(e["kind"] == "assign" for e in ev)

    # driver: routes → load scans → start → deliver / fail → complete
    routes = requests.get(f"{BASE}/courier/driver/routes", headers=driver).json()["routes"]; assert any(r["id"] == rid for r in routes)
    ls = requests.post(f"{BASE}/courier/driver/rounds/{rid}/scan", json={"barcode": "E2E0001"}, headers=driver).json(); assert ls["result"] == "loaded", ls
    assert requests.post(f"{BASE}/courier/driver/rounds/{rid}/scan", json={"barcode": "E2E0001"}, headers=driver).json()["result"] == "duplicate"
    assert requests.post(f"{BASE}/courier/driver/rounds/{rid}/scan", json={"barcode": "NOPE"}, headers=driver).json()["result"] == "not_in_round"
    lk = requests.get(f"{BASE}/courier/driver/scan-lookup?barcode=E2E0002", headers=driver).json(); assert lk["actions"] == ["load"], lk
    rd = requests.post(f"{BASE}/courier/driver/rounds/{rid}/start", headers=driver).json(); assert rd["dispatchStage"] == "dispatched"
    lk = requests.get(f"{BASE}/courier/driver/scan-lookup?barcode=E2E0002", headers=driver).json(); assert lk["actions"] == ["deliver", "fail"], lk
    pids = {p["barcode"]: p["id"] for s in rd["stops"] for p in s["parcels"]}
    # photo POD requires a photo
    assert requests.post(f"{BASE}/courier/driver/parcels/{pids['E2E0001']}/deliver", json={"podType": "photo"}, headers=driver).status_code == 400
    dv = requests.post(f"{BASE}/courier/driver/parcels/{pids['E2E0001']}/deliver", json={"podType": "signature", "signedBy": "Ann", "signaturePaths": ["M1 1 L50 50"], "lat": 56.46, "lng": -2.97}, headers=driver); assert dv.ok and dv.json()["status"] == "delivered", dv.text
    dv2 = requests.post(f"{BASE}/courier/driver/parcels/{pids['E2E0002']}/deliver", json={"podType": "safe_place", "note": "behind bin"}, headers=driver); assert dv2.ok
    fl = requests.post(f"{BASE}/courier/driver/parcels/{pids['E2E0003']}/fail", json={"reason": "no_answer", "note": "card left"}, headers=driver); assert fl.ok and fl.json()["status"] == "failed"
    assert requests.post(f"{BASE}/courier/driver/parcels/{pids['E2E0003']}/fail", json={"reason": "no_answer"}, headers=driver).status_code == 400  # duplicate outcome blocked
    cp = requests.post(f"{BASE}/courier/driver/rounds/{rid}/complete", headers=driver).json(); assert cp["dispatchStage"] == "returns_pending", cp

    # public tracking (token + barcode) incl. POD signature
    tl = requests.get(f"{BASE}/courier/parcels/{pids['E2E0001']}/tracking-link", headers=staff).json()
    t = requests.get(f"{BASE}/courier/track/{tl['token']}").json(); assert t["status"] == "delivered" and t["pod"]["signaturePaths"], t
    t2 = requests.get(f"{BASE}/courier/track/E2E0003").json(); assert t2["status"] == "failed" and t2["failReason"] == "No answer"
    assert requests.get(f"{BASE}/courier/track/UNKNOWN123").status_code == 404

    # returns + incidents + alerts
    rt = requests.post(f"{BASE}/courier/batches/{bid}/parcels/scan", json={"barcode": "E2E0003", "mode": "return"}, headers=staff).json(); assert rt["result"] == "returned", rt
    inc = requests.post(f"{BASE}/courier/parcels/{pids['E2E0003']}/incident", json={"type": "damaged", "note": "crushed"}, headers=staff).json(); assert inc["status"] == "damaged" and inc["incident"]["id"]
    al = requests.get(f"{BASE}/admin/alerts", headers=staff).json(); assert any(i["id"] == inc["incident"]["id"] for i in al["incidents"])
    assert requests.post(f"{BASE}/courier/incidents/{inc['incident']['id']}/resolve", json={"status": "resolved", "note": "partner informed"}, headers=staff).json()["status"] == "resolved"
    ra = requests.post(f"{BASE}/courier/parcels/{pids['E2E0003']}/reattempt", headers=staff).json(); assert ra["status"] == "sorted"
    pd = requests.get(f"{BASE}/courier/parcels/{pids['E2E0003']}", headers=staff).json(); assert pd["incidents"] and pd["events"]
    dash = requests.get(f"{BASE}/courier/dashboard?date=2026-10-14", headers=staff).json(); assert dash["parcels"]["delivered"] >= 2, dash

    # cleanup
    import pymongo
    db = pymongo.MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))[os.environ.get("DB_NAME", "streamvans")]
    for c in ("courier_parcels", "courier_rounds", "courier_events", "courier_incidents"):
        db[c].delete_many({"batchId": bid})
    db.courier_batches.delete_one({"id": bid})
    print("COURIER E2E OK")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("FAIL:", e); sys.exit(1)
