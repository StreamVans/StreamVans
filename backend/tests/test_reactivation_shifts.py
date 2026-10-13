"""Job reactivation (§5) + driver shifts smoke. Run: python3 backend/tests/test_reactivation_shifts.py"""
import os
import sys
import requests

BASE = os.environ.get("BASE", "http://localhost:8001/api")


def login(path, email, pw):
    r = requests.post(f"{BASE}/{path}", json={"email": email, "password": pw}); r.raise_for_status()
    return {"Authorization": f"Bearer {r.json()['token']}"}


def main():
    staff = login("auth/staff/login", "review@streamvans.com", "Review123!")
    cust = login("customers/login", "review@streamvans.com", "Review123!")
    drv = login("drivers/login", "review@streamvans.com", "Review123!")

    # Create + cancel a job as the review customer (demo scope → demo drivers get notified)
    j = requests.post(f"{BASE}/jobs", json={"jobType": "Single Item Delivery", "pickupAddress": "1 Perth Road, Dundee", "pickupPostcode": "DD1 4JS", "deliveryAddress": "10 High St, Perth", "deliveryPostcode": "PH1 5TJ", "date": "2026-11-01", "timeSlot": "Morning", "budget": "£80", "description": "test", "customerName": "Review Tester", "customerEmail": "review@streamvans.com", "customerPhone": "07700900000"}, headers=cust)
    assert j.ok, j.text
    job = j.json(); jid = job.get("id") or job.get("job", {}).get("id"); token = job.get("customerToken") or job.get("token") or job.get("job", {}).get("customerToken")
    assert jid and token, job
    assert requests.post(f"{BASE}/jobs/{jid}/cancel?token={token}", headers=cust).ok
    chk = requests.get(f"{BASE}/admin/jobs/{jid}/reactivation-check", headers=staff).json(); assert chk["eligible"], chk
    # must confirm authorisation + valid date
    assert requests.post(f"{BASE}/admin/jobs/{jid}/reactivate", json={"date": "2026-11-05", "customerAuthorised": False}, headers=staff).status_code == 400
    assert requests.post(f"{BASE}/admin/jobs/{jid}/reactivate", json={"date": "2020-01-01", "customerAuthorised": True}, headers=staff).status_code == 400
    r = requests.post(f"{BASE}/admin/jobs/{jid}/reactivate", json={"date": "2026-11-05", "note": "ok", "customerAuthorised": True}, headers=staff).json()
    assert r["ok"] and r["job"]["status"] == "open" and r["job"]["reactivated"] and r["notifiedDrivers"] >= 1, r
    # visible in driver feed with reactivated flag; completed/open-again job can't be reactivated twice
    feed = requests.get(f"{BASE}/jobs/available", headers=drv).json(); assert any(x["id"] == jid and x.get("reactivated") for x in feed), "not in feed"
    assert requests.get(f"{BASE}/admin/jobs/{jid}/reactivation-check", headers=staff).json()["eligible"] is False
    # driver notification exists with deep link
    notes = requests.get(f"{BASE}/notifications", headers=drv).json()
    items = notes if isinstance(notes, list) else notes.get("items") or notes.get("notifications") or []
    assert any(n.get("title") == "Job Reactivated: Available Now" and n.get("url") == f"/(driver)/job/{jid}" for n in items), items[:2]
    # admin list carries expired flag
    aj = requests.get(f"{BASE}/admin/jobs", headers=staff).json(); assert all("expired" in x for x in aj)

    # shifts
    assert requests.post(f"{BASE}/drivers/shift/check-in", headers=drv).json()["onShift"] is True
    assert requests.post(f"{BASE}/drivers/shift/check-in", headers=drv).json()["onShift"] is True  # idempotent
    sh = requests.get(f"{BASE}/admin/shifts", headers=staff).json(); assert sh["working"] >= 1 and any(d["shift"] == "on" for d in sh["drivers"]), sh
    assert requests.post(f"{BASE}/drivers/shift/check-out", headers=drv).json()["onShift"] is False
    assert requests.post(f"{BASE}/drivers/shift/check-out", headers=drv).status_code == 400
    assert requests.get(f"{BASE}/admin/shifts", headers=drv).status_code in (401, 403)

    # cleanup
    requests.delete(f"{BASE}/admin/jobs/{jid}", headers=staff)
    print("REACTIVATION+SHIFTS OK")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as e:
        print("FAIL:", e); sys.exit(1)
