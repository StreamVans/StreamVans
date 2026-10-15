"""
Iteration 5 — demo/review scoping, driver feed scoping, new-row tagging, /api/content, /api/config.

Verifies:
1. Real staff admin sees NO demo/review rows across admin endpoints.
2. Review staff login SEES demo/review rows.
3. Review driver sees JOB-REVIEW001 and JOB-DEMO0001 in /jobs/available.
4. A brand-new real pending driver gets 403; after verification, sees ZERO demo jobs.
5. A new job created by the review customer is NOT visible to the real admin, but IS visible to the review admin.
6. /api/content (public) shape & /api/config shape.
7. /api/admin/website-sync status.
"""
import os
import re
import uuid
import time
import pytest
import requests
from pathlib import Path

# load EXPO_PUBLIC_BACKEND_URL from frontend/.env (per review-request spec)
_env_file = Path("/app/frontend/.env")
if _env_file.exists():
    for line in _env_file.read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            os.environ.setdefault(
                "EXPO_PUBLIC_BACKEND_URL",
                line.split("=", 1)[1].strip().strip('"'),
            )
            break

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "EXPO_PUBLIC_BACKEND_URL unavailable"
API = f"{BASE_URL}/api"

DEMO_ID_RE = re.compile(r"^(?:CUS|DRV|JOB|BID)-(?:DEMO|REVIEW)", re.IGNORECASE)
SV_REVIEW_RE = re.compile(r"^SV-REVIEW", re.IGNORECASE)
DEMO_EMAILS = {"customer@streamvans.com", "review@streamvans.com"}


def _looks_like_demo(item: dict) -> tuple[bool, str]:
    """Return (is_demo, reason) using id/email heuristics applied in the review request."""
    for key in ("id", "jobId", "bookingId", "driverId", "customerId", "bidId", "_id"):
        v = item.get(key)
        if isinstance(v, str) and (DEMO_ID_RE.match(v) or SV_REVIEW_RE.match(v)):
            return True, f"id-match {key}={v}"
    for key in ("customerEmail", "email"):
        v = item.get(key)
        if isinstance(v, str) and v.lower() in DEMO_EMAILS:
            return True, f"email-match {key}={v}"
    return False, ""


# -------------------- fixtures --------------------
@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def admin_token(session):
    r = session.post(
        f"{API}/auth/staff/login",
        json={"email": "admin@streamvans.com", "password": "StreamVans2026!"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def review_staff_token(session):
    r = session.post(
        f"{API}/auth/staff/login",
        json={"email": "review@streamvans.com", "password": "Review123!"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def review_driver_token(session):
    r = session.post(
        f"{API}/drivers/login",
        json={"email": "review@streamvans.com", "password": "Review123!"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def review_customer_token(session):
    r = session.post(
        f"{API}/customers/login",
        json={"email": "review@streamvans.com", "password": "Review123!"},
    )
    assert r.status_code == 200, r.text
    return r.json()["token"]


# -------------------- 1. Real admin — demo/review hidden --------------------
ADMIN_ENDPOINTS = [
    "/admin/jobs",
    "/admin/drivers",
    "/bookings",
    "/admin/payouts",
    "/admin/refunds",
    "/admin/disputes",
    "/admin/reporting",
]


@pytest.mark.parametrize("path", ADMIN_ENDPOINTS)
def test_real_admin_hides_demo_rows(session, admin_token, path):
    r = session.get(f"{API}{path}", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code in (200, 404), f"{path} => {r.status_code} {r.text[:200]}"
    if r.status_code == 404:
        pytest.skip(f"{path} not implemented")
    body = r.json()
    # Accept list OR dict-of-lists OR dict with array-valued fields
    rows: list[dict] = []
    if isinstance(body, list):
        rows = [x for x in body if isinstance(x, dict)]
    elif isinstance(body, dict):
        for v in body.values():
            if isinstance(v, list):
                rows += [x for x in v if isinstance(x, dict)]
    hits = []
    for row in rows:
        is_demo, why = _looks_like_demo(row)
        if is_demo:
            hits.append(why)
    assert not hits, f"{path} leaked demo rows: {hits[:5]} (total {len(hits)})"


# -------------------- 2. Review staff — SEES demo/review rows --------------------
def test_review_admin_sees_review_rows_in_jobs(session, review_staff_token):
    r = session.get(
        f"{API}/admin/jobs", headers={"Authorization": f"Bearer {review_staff_token}"}
    )
    assert r.status_code == 200, r.text
    body = r.json()
    rows = body if isinstance(body, list) else body.get("jobs") or body.get("items") or []
    ids = {str(j.get("id", "")) for j in rows if isinstance(j, dict)}
    assert any(i.startswith("JOB-REVIEW") for i in ids), f"no JOB-REVIEW in {sorted(ids)[:10]}"


def test_review_admin_sees_review_rows_in_drivers(session, review_staff_token):
    r = session.get(
        f"{API}/admin/drivers",
        headers={"Authorization": f"Bearer {review_staff_token}"},
    )
    assert r.status_code == 200
    body = r.json()
    rows = body if isinstance(body, list) else body.get("drivers") or body.get("items") or []
    ids = {str(d.get("id", "")) for d in rows if isinstance(d, dict)}
    assert any(
        i.startswith("DRV-REVIEW") or i.startswith("DRV-DEMO") for i in ids
    ), f"no DRV-REVIEW/DEMO in {sorted(ids)[:10]}"


def test_review_admin_sees_review_bookings(session, review_staff_token):
    r = session.get(
        f"{API}/bookings", headers={"Authorization": f"Bearer {review_staff_token}"}
    )
    assert r.status_code == 200
    body = r.json()
    rows = body if isinstance(body, list) else body.get("bookings") or body.get("items") or []
    ids = {str(b.get("id", "") or b.get("bookingId", "")) for b in rows if isinstance(b, dict)}
    assert any("SV-REVIEW" in i for i in ids), f"no SV-REVIEW in {sorted(ids)[:10]}"


# -------------------- 3. Review driver /jobs/available --------------------
def test_review_driver_sees_demo_open_jobs(session, review_driver_token):
    r = session.get(
        f"{API}/jobs/available",
        headers={"Authorization": f"Bearer {review_driver_token}"},
    )
    assert r.status_code == 200, r.text
    rows = r.json() if isinstance(r.json(), list) else r.json().get("jobs", [])
    ids = {str(j.get("id", "")) for j in rows if isinstance(j, dict)}
    assert "JOB-REVIEW001" in ids, f"missing JOB-REVIEW001; got {sorted(ids)[:15]}"
    assert "JOB-DEMO0001" in ids, f"missing JOB-DEMO0001; got {sorted(ids)[:15]}"


# -------------------- 4. New REAL driver flow --------------------
@pytest.fixture(scope="module")
def new_driver(session, admin_token):
    unique = uuid.uuid4().hex[:8]
    email = f"test_driver_{unique}@streamvans-test.co.uk"
    payload = {
        "name": f"TEST Driver {unique}",
        "email": email,
        "password": "DriverTest123!",
        "phone": "07700900123",
        "vehicleType": "Luton Van",
    }
    r = session.post(f"{API}/drivers/register", json=payload)
    assert r.status_code in (200, 201), r.text
    data = r.json()
    token = data.get("token")
    driver_id = data.get("driver", {}).get("id") or data.get("id") or data.get("driverId")
    if not driver_id:
        # fetch from admin list
        rr = session.get(
            f"{API}/admin/drivers", headers={"Authorization": f"Bearer {admin_token}"}
        )
        for d in rr.json() if isinstance(rr.json(), list) else rr.json().get("drivers", []):
            if d.get("email") == email:
                driver_id = d.get("id")
                break
    yield {"email": email, "token": token, "id": driver_id}
    # best-effort cleanup
    try:
        if token:
            session.delete(
                f"{API}/drivers/me", headers={"Authorization": f"Bearer {token}"}
            )
    except Exception:
        pass


def test_new_driver_pending_is_403_on_available(session, new_driver):
    assert new_driver["token"], "no driver token returned on register"
    r = session.get(
        f"{API}/jobs/available",
        headers={"Authorization": f"Bearer {new_driver['token']}"},
    )
    assert r.status_code == 403, f"expected 403 for pending driver, got {r.status_code} {r.text[:200]}"


def test_verified_new_driver_sees_no_demo_jobs(session, admin_token, new_driver):
    assert new_driver["id"], "no driver id resolved"
    r = session.patch(
        f"{API}/admin/drivers/{new_driver['id']}/status",
        json={"status": "verified", "override": True, "note": "test: manual exception"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert r.status_code in (200, 204), r.text
    time.sleep(0.3)
    r2 = session.get(
        f"{API}/jobs/available",
        headers={"Authorization": f"Bearer {new_driver['token']}"},
    )
    assert r2.status_code == 200, r2.text
    rows = r2.json() if isinstance(r2.json(), list) else r2.json().get("jobs", [])
    bad = []
    for j in rows:
        if not isinstance(j, dict):
            continue
        jid = str(j.get("id", ""))
        if DEMO_ID_RE.match(jid) or SV_REVIEW_RE.match(jid):
            bad.append(jid)
        elif str(j.get("customerEmail", "")).lower() in DEMO_EMAILS:
            bad.append(f"{jid}:{j.get('customerEmail')}")
    assert not bad, f"verified new driver sees demo jobs: {bad}"


# -------------------- 5. New review-customer job scoping --------------------
@pytest.fixture(scope="module")
def created_review_job(session, review_customer_token):
    future_date = time.strftime("%Y-%m-%d", time.localtime(time.time() + 7 * 86400))
    payload = {
        "jobType": "Single Item Delivery",
        "pickupFull": "10 Downing St, London SW1A 2AA",
        "deliveryFull": "221B Baker St, London NW1 6XE",
        "date": future_date,
        "timePreference": "Morning",
        "itemDescription": "TEST iter5 single armchair",
        "budget": "85",
        "customerName": "Review Tester",
        "customerEmail": "review@streamvans.com",
        "customerPhone": "07700900100",
    }
    r = session.post(
        f"{API}/jobs",
        json=payload,
        headers={"Authorization": f"Bearer {review_customer_token}"},
    )
    assert r.status_code in (200, 201), r.text
    j = r.json()
    jid = j.get("id") or j.get("jobId") or j.get("job", {}).get("id")
    yield jid


def test_new_review_job_hidden_from_real_admin(session, admin_token, created_review_job):
    assert created_review_job, "no job id"
    r = session.get(f"{API}/admin/jobs", headers={"Authorization": f"Bearer {admin_token}"})
    assert r.status_code == 200
    body = r.json()
    rows = body if isinstance(body, list) else body.get("jobs", [])
    ids = {str(j.get("id", "")) for j in rows if isinstance(j, dict)}
    assert created_review_job not in ids, (
        f"new review-customer job {created_review_job} leaked to real admin"
    )


def test_new_review_job_visible_to_review_admin(session, review_staff_token, created_review_job):
    r = session.get(
        f"{API}/admin/jobs", headers={"Authorization": f"Bearer {review_staff_token}"}
    )
    assert r.status_code == 200
    body = r.json()
    rows = body if isinstance(body, list) else body.get("jobs", [])
    ids = {str(j.get("id", "")) for j in rows if isinstance(j, dict)}
    assert created_review_job in ids, (
        f"new review-customer job {created_review_job} not visible to review admin"
    )


# -------------------- 6. /api/content shape --------------------
def test_public_content_shape(session):
    r = session.get(f"{API}/content")
    assert r.status_code == 200, r.text
    data = r.json()
    # services (6, specific slugs)
    services = data.get("services")
    assert isinstance(services, list) and len(services) == 6, (
        f"services should have 6 items, got {len(services) if isinstance(services, list) else services!r}"
    )
    slugs = {s.get("slug") for s in services if isinstance(s, dict)}
    expected = {
        "removals",
        "single-item",
        "logistics",
        "van-hire",
        "driving-school",
        "vehicle-transport",
    }
    assert slugs == expected, f"service slugs mismatch: {slugs} vs {expected}"
    for s in services:
        for k in ("nav", "tagline", "intro", "offerings", "priceHint"):
            assert k in s, f"service {s.get('slug')} missing {k}"
        assert isinstance(s["offerings"], list), f"offerings not list for {s.get('slug')}"

    # faqs
    faqs = data.get("faqs") or {}
    default = faqs.get("default")
    assert isinstance(default, list) and len(default) >= 5, (
        f"faqs.default should have >=5, got {len(default) if isinstance(default, list) else default!r}"
    )
    by_service = faqs.get("byService") or {}
    for slug in expected:
        assert slug in by_service, f"faqs.byService missing {slug}"

    # areas
    areas = data.get("areas") or {}
    assert isinstance(areas, dict) and len(areas) >= 14, f"areas should have >=14 keys, got {len(areas)}"
    assert "dundee" in areas, f"areas missing 'dundee'; keys={list(areas.keys())[:20]}"

    # syncedAt non-null + hiddenSections array
    assert data.get("syncedAt"), "syncedAt null/missing"
    hidden = data.get("hiddenSections")
    assert isinstance(hidden, list), f"hiddenSections not an array: {type(hidden).__name__}"


# -------------------- 7. /api/config --------------------
def test_config_shape(session):
    r = session.get(f"{API}/config")
    assert r.status_code == 200
    data = r.json()
    for k in ("categories", "packages", "resources", "timeSlots"):
        assert k in data, f"/api/config missing {k}"
    slots = data["timeSlots"]
    assert isinstance(slots, list) and len(slots) == 5, f"timeSlots count {len(slots)}"
    joined = " | ".join(
        s if isinstance(s, str) else (s.get("label") or s.get("name") or "")
        for s in slots
    )
    assert "Half Day" in joined and "up to 4 hours" in joined, (
        f"missing 'Half Day (up to 4 hours)' slot; got {joined}"
    )


# -------------------- 8. /api/admin/website-sync --------------------
def test_admin_website_sync_ok(session, admin_token):
    r = session.get(
        f"{API}/admin/website-sync", headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert r.status_code == 200, r.text
    data = r.json()
    assert data.get("status") == "ok", f"status={data.get('status')}"
    content = data.get("content") or {}
    assert content.get("serviceCount") == 6, (
        f"serviceCount={content.get('serviceCount')}"
    )
