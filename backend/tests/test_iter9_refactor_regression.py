"""Iter 9 regression sweep after the backend was split into routes/*.py modules.

Goal: hit one representative endpoint per router group plus the still-mounted courier /
depot_staff / push / messaging modules to verify nothing broke after the module split.
Also exercises the shared cross-portal auth guards (admin requires staff, drivers vs
customers tokens must not cross).
"""
import io
import os
import base64
import datetime as dt
import requests
import pytest

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL")
if not BASE_URL:
    # Fall back to reading frontend/.env (dev-only convenience).
    env_path = "/app/frontend/.env"
    if os.path.exists(env_path):
        for line in open(env_path):
            if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().strip('"')
                break
assert BASE_URL, "EXPO_PUBLIC_BACKEND_URL missing"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

TINY_PNG_B64 = (
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
)
TINY_PNG_DATAURL = "data:image/png;base64," + TINY_PNG_B64

# ---------------- Fixtures ----------------

@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/staff/login", json={
        "email": "admin@streamvans.com", "password": "StreamVans2026!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    tok = r.json().get("token") or r.json().get("access_token")
    assert tok
    return tok

@pytest.fixture(scope="session")
def review_staff_token():
    r = requests.post(f"{API}/auth/staff/login", json={
        "email": "review@streamvans.com", "password": "Review123!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("access_token")

@pytest.fixture(scope="session")
def driver_token():
    r = requests.post(f"{API}/drivers/login", json={
        "email": "driver@streamvans.com", "password": "Driver123!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("access_token")

@pytest.fixture(scope="session")
def review_driver_token():
    r = requests.post(f"{API}/drivers/login", json={
        "email": "review@streamvans.com", "password": "Review123!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("access_token")

@pytest.fixture(scope="session")
def customer_token():
    r = requests.post(f"{API}/customers/login", json={
        "email": "customer@streamvans.com", "password": "Customer123!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("access_token")

@pytest.fixture(scope="session")
def depot_token():
    r = requests.post(f"{API}/depot/login", json={
        "email": "depot@streamvans.com", "password": "Depot123!"
    }, timeout=20)
    assert r.status_code == 200, r.text
    return r.json().get("token") or r.json().get("access_token")


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------------- routes/public.py ----------------

class TestPublic:
    def test_health(self):
        r = requests.get(f"{API}/health", timeout=20)
        assert r.status_code == 200
        assert r.json().get("status") in ("ok", "healthy", "up") or r.json()

    def test_config(self):
        r = requests.get(f"{API}/config", timeout=20)
        assert r.status_code == 200
        data = r.json()
        for k in ("packages", "timeSlots", "stripeMode"):
            assert k in data, f"config missing {k}"

    def test_content(self):
        r = requests.get(f"{API}/content", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), dict)

    def test_staff_login(self, admin_token):
        assert admin_token

    def test_quote(self):
        cfg = requests.get(f"{API}/config", timeout=20).json()
        # Pick first package from first category that has packages
        pkgs = cfg.get("packages", {})
        cat = None; pid = None
        for c, items in pkgs.items():
            if items:
                cat = c; pid = items[0]["id"]; break
        assert cat and pid, "no package found in /config"
        r = requests.post(f"{API}/quote", json={
            "category": cat, "packageId": pid, "fields": {}
        }, timeout=20)
        assert r.status_code == 200, r.text
        q = r.json()
        assert "total" in q and "breakdown" in q

    def test_availability_date(self):
        r = requests.get(f"{API}/availability", params={"date": "2026-12-10"}, timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_availability_check(self):
        cfg = requests.get(f"{API}/config", timeout=20).json()
        slot = cfg.get("timeSlots", [None])[0]
        # Pick a package resource
        res = None
        for items in cfg.get("packages", {}).values():
            if items:
                res = items[0].get("resource"); break
        if not slot or not res:
            pytest.skip("missing slot/resource")
        # Need the category too — walk packages to find one with the resource
        cat = None
        for c, items in cfg.get("packages", {}).items():
            for p in items:
                if p.get("resource") == res:
                    cat = c; break
            if cat: break
        r = requests.get(f"{API}/availability/check", params={
            "date": "2027-05-15", "slot": slot, "resource": res, "category": cat,
        }, timeout=20)
        assert r.status_code == 200, r.text


# ---------------- routes/gcalendar.py ----------------

class TestGCalendar:
    def test_status(self, admin_token):
        r = requests.get(f"{API}/calendar/status", headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200, r.text
        j = r.json()
        assert "configured" in j and "connected" in j


# ---------------- routes/bookings.py ----------------

class TestBookings:
    created_booking_id = None

    def test_list_bookings_staff(self, admin_token):
        r = requests.get(f"{API}/bookings", headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_get_review_booking_unauth_redacted(self):
        r = requests.get(f"{API}/bookings/SV-REVIEW-0001", timeout=20)
        assert r.status_code == 200
        j = r.json()
        email = j.get("email", "")
        # redacted email form: r***@... (contains '*' or just missing full address)
        assert "*" in email or email == "", f"expected redacted email, got {email!r}"

    def test_get_review_booking_staff_full(self, admin_token):
        r = requests.get(f"{API}/bookings/SV-REVIEW-0001", headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200
        j = r.json()
        assert "@" in j.get("email", "") and "*" not in j.get("email", "")

    def test_create_booking_then_patch_cancel(self, admin_token):
        cfg = requests.get(f"{API}/config", timeout=20).json()
        slot = cfg.get("timeSlots", [None])[0]
        cat = None; pid = None
        for c, items in cfg.get("packages", {}).items():
            if items:
                cat = c; pid = items[0]["id"]; break
        far_date = "2027-03-11"
        payload = {
            "customerName": "TEST Regression",
            "email": "TEST_regression@example.com",
            "phone": "07700900123",
            "createdBy": "Customer online",
            "category": cat,
            "packageId": pid,
            "bookingDate": far_date,
            "timeSlot": slot,
            "pickup": "1 Pickup St, London E1 6AN",
            "dropoff": "2 Dropoff Rd, London W1A 1AA",
            "stops": [],
            "notes": "",
            "details": {},
            "fields": {},
            "paymentChoice": "Pay online",
            "termsAccepted": True,
            "privacyAccepted": True,
            "insuranceAccepted": True,
            "accuracyAccepted": True,
        }
        r = requests.post(f"{API}/bookings", json=payload, timeout=30)
        assert r.status_code == 200, r.text
        booking = r.json()
        bid = booking.get("id")
        assert bid
        TestBookings.created_booking_id = bid

        # GET to verify persistence
        g = requests.get(f"{API}/bookings/{bid}", headers=_hdr(admin_token), timeout=20)
        assert g.status_code == 200
        assert g.json().get("email") == payload["email"]

        # PATCH status Cancelled to cleanup
        p = requests.patch(f"{API}/bookings/{bid}/status",
                           headers=_hdr(admin_token), json={"status": "Cancelled"}, timeout=20)
        assert p.status_code == 200, p.text

    def test_blocks_crud(self, admin_token):
        # list
        r = requests.get(f"{API}/blocks", headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200
        # create
        body = {"resource": "van_small", "date": "2027-04-01", "slot": "08:00-12:00", "note": "TEST block"}
        c = requests.post(f"{API}/blocks", headers=_hdr(admin_token), json=body, timeout=20)
        assert c.status_code == 200, c.text
        block = c.json()
        bid = block.get("id") or block.get("_id") or block.get("blockId")
        if not bid:
            # try to find in list
            lst = requests.get(f"{API}/blocks", headers=_hdr(admin_token), timeout=20).json()
            for b in lst:
                if b.get("note") == "TEST block":
                    bid = b.get("id"); break
        assert bid, f"no block id returned: {block}"
        # delete
        d = requests.delete(f"{API}/blocks/{bid}", headers=_hdr(admin_token), timeout=20)
        assert d.status_code == 200, d.text


# ---------------- routes/payments.py ----------------

class TestPayments:
    def test_checkout_session_and_status(self, admin_token):
        # Reuse existing SV-REVIEW-0001 booking (do NOT use the created booking that
        # was already cancelled above). Pull totals from the staff view.
        g = requests.get(f"{API}/bookings/SV-REVIEW-0001", headers=_hdr(admin_token), timeout=20)
        assert g.status_code == 200
        total = float(g.json().get("total") or 100)
        deposit = round(total * 0.30, 2)
        body = {
            "bookingId": "SV-REVIEW-0001",
            "origin_url": "https://streamvans.com",
            "amount": deposit,
            "paymentType": "deposit",
        }
        r = requests.post(f"{API}/payments/checkout/session", json=body, timeout=30)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j.get("url", "").startswith("http"), f"no url in {j}"
        sid = j.get("session_id")
        assert sid
        s = requests.get(f"{API}/payments/checkout/status/{sid}", timeout=30)
        assert s.status_code == 200, s.text
        assert "status" in s.json()


# ---------------- routes/drivers.py ----------------

class TestDrivers:
    def test_driver_logins(self, driver_token, review_driver_token):
        assert driver_token and review_driver_token

    def test_me(self, review_driver_token):
        r = requests.get(f"{API}/drivers/me", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200, r.text
        assert r.json().get("email")

    def test_jobs_available_review_sees_demo(self, review_driver_token):
        r = requests.get(f"{API}/jobs/available", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200
        ids = [j.get("id") for j in r.json()]
        # Demo jobs should be visible to review driver
        assert any(i and i.startswith("JOB-DEMO") for i in ids), f"review driver missing demo jobs: {ids}"

    def test_my_bids(self, review_driver_token):
        r = requests.get(f"{API}/drivers/my-bids", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_my_jobs_review_has_jobreview002(self, review_driver_token):
        r = requests.get(f"{API}/drivers/my-jobs", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200
        ids = [j.get("id") for j in r.json()]
        assert "JOB-REVIEW002" in ids, f"JOB-REVIEW002 missing: {ids}"

    def test_stats(self, review_driver_token):
        r = requests.get(f"{API}/drivers/stats", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200

    def test_connect_status(self, review_driver_token):
        r = requests.get(f"{API}/drivers/connect/status", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200

    def test_availability_patch(self, review_driver_token):
        r = requests.patch(f"{API}/drivers/availability", headers=_hdr(review_driver_token),
                           json={"online": True}, timeout=20)
        assert r.status_code == 200

    def test_shift(self, review_driver_token):
        r = requests.get(f"{API}/drivers/shift", headers=_hdr(review_driver_token), timeout=20)
        assert r.status_code == 200

    def test_public_reviews(self, admin_token):
        # Find any driver id from admin list
        ad = requests.get(f"{API}/admin/drivers", headers=_hdr(admin_token), timeout=20).json()
        if not ad:
            pytest.skip("no drivers")
        did = ad[0].get("id")
        r = requests.get(f"{API}/drivers/{did}/reviews", timeout=20)
        assert r.status_code == 200, r.text


# ---------------- routes/uploads.py ----------------

class TestUploads:
    file_id = None

    def test_upload_photo_base64(self, admin_token):
        r = requests.post(f"{API}/uploads/job-photo-base64",
                          headers=_hdr(admin_token),
                          json={"dataUrl": TINY_PNG_DATAURL, "filename": "test.png"},
                          timeout=30)
        assert r.status_code in (200, 201), r.text
        j = r.json()
        fid = j.get("fileId") or j.get("id")
        assert fid, j
        TestUploads.file_id = fid

    def test_get_file_with_auth(self, admin_token):
        if not TestUploads.file_id:
            pytest.skip("no file uploaded")
        r = requests.get(f"{API}/files/{TestUploads.file_id}",
                         headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/") or len(r.content) > 0

    def test_get_file_no_auth(self):
        if not TestUploads.file_id:
            pytest.skip("no file uploaded")
        r = requests.get(f"{API}/files/{TestUploads.file_id}", timeout=20)
        assert r.status_code in (401, 403), f"expected 401/403 got {r.status_code}"


# ---------------- routes/jobs.py ----------------

class TestJobs:
    created_job_id = None
    created_token = None

    def test_customer_post_job(self):
        payload = {
            "customerName": "TEST Regression Customer",
            "customerEmail": "customer@streamvans.com",
            "customerPhone": "07700900123",
            "jobType": "single_item",
            "pickupArea": "London E1",
            "pickupFull": "1 Pickup St, London E1 6AN",
            "deliveryArea": "London W1",
            "deliveryFull": "2 Dropoff Rd, London W1A 1AA",
            "date": "2027-05-20",
            "timePreference": "Any",
            "itemDescription": "Small box",
            "accessNotes": "regression test, please ignore",
            "budget": "",
            "photoFileIds": [],
            "originUrl": "https://streamvans.com",
        }
        r = requests.post(f"{API}/jobs", json=payload, timeout=30)
        assert r.status_code in (200, 201), r.text
        j = r.json()
        jid = j.get("id") or j.get("jobId")
        tok = j.get("token") or j.get("customerToken")
        assert jid and tok, j
        TestJobs.created_job_id = jid
        TestJobs.created_token = tok
        # manageUrl may be absent in some shapes — only assert if present
        if "manageUrl" in j:
            assert isinstance(j["manageUrl"], str)

    def test_manage(self):
        if not TestJobs.created_job_id:
            pytest.skip("job not created")
        r = requests.get(f"{API}/jobs/{TestJobs.created_job_id}/manage",
                         params={"token": TestJobs.created_token}, timeout=20)
        assert r.status_code == 200, r.text

    def test_chat_review(self):
        r = requests.get(f"{API}/jobs/JOB-REVIEW002/chat",
                         params={"token": "reviewtoken0002"}, timeout=20)
        assert r.status_code == 200, r.text

    def test_cancel_cleanup(self):
        if not TestJobs.created_job_id:
            pytest.skip("job not created")
        r = requests.post(f"{API}/jobs/{TestJobs.created_job_id}/cancel",
                          params={"token": TestJobs.created_token}, timeout=20)
        assert r.status_code in (200, 204), r.text


# ---------------- routes/customers.py ----------------

class TestCustomers:
    def test_login(self, customer_token):
        assert customer_token

    def test_me(self, customer_token):
        r = requests.get(f"{API}/customers/me", headers=_hdr(customer_token), timeout=20)
        assert r.status_code == 200
        assert r.json().get("email")

    def test_my_orders(self, customer_token):
        r = requests.get(f"{API}/customers/my-orders", headers=_hdr(customer_token), timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json(), (list, dict))

    def test_addresses_crud(self, customer_token):
        g = requests.get(f"{API}/customers/addresses", headers=_hdr(customer_token), timeout=20)
        assert g.status_code == 200
        body = {"label": "TEST", "address": "1 Test St, London E1 6AN"}
        c = requests.post(f"{API}/customers/addresses", headers=_hdr(customer_token), json=body, timeout=20)
        assert c.status_code in (200, 201), c.text
        aid = c.json().get("id") or c.json().get("_id") or c.json().get("addressId")
        if aid:
            d = requests.delete(f"{API}/customers/addresses/{aid}", headers=_hdr(customer_token), timeout=20)
            assert d.status_code in (200, 204)

    def test_notifications(self, customer_token):
        r = requests.get(f"{API}/notifications", headers=_hdr(customer_token), timeout=20)
        assert r.status_code == 200
        p = requests.post(f"{API}/notifications/read", headers=_hdr(customer_token),
                          json={"ids": []}, timeout=20)
        assert p.status_code == 200


# ---------------- routes/admin.py ----------------

class TestAdmin:
    @pytest.mark.parametrize("path", [
        "/admin/drivers", "/admin/jobs", "/admin/payouts", "/admin/refunds",
        "/admin/disputes", "/admin/reporting", "/admin/stripe-status",
        "/admin/website-sync", "/admin/alert-settings", "/admin/alerts",
        "/admin/shifts", "/admin/messages",
    ])
    def test_admin_endpoints_ok(self, admin_token, path):
        r = requests.get(f"{API}{path}", headers=_hdr(admin_token), timeout=30)
        assert r.status_code == 200, f"{path} → {r.status_code} {r.text[:200]}"

    def test_review_staff_sees_demo_jobs(self, review_staff_token):
        r = requests.get(f"{API}/admin/jobs", headers=_hdr(review_staff_token), timeout=30)
        assert r.status_code == 200
        ids = [j.get("id") for j in r.json()]
        assert "JOB-DEMO0001" in ids, f"review staff missing demo jobs: {ids[:10]}"

    def test_reactivation_check(self, review_staff_token):
        r = requests.get(f"{API}/admin/jobs/JOB-REVIEW003/reactivation-check",
                         headers=_hdr(review_staff_token), timeout=20)
        assert r.status_code == 200, r.text
        j = r.json()
        assert "eligible" in j or "canReactivate" in j or isinstance(j, dict)


# ---------------- Still-mounted modules ----------------

class TestStillMounted:
    def test_courier_settings_staff(self, admin_token):
        r = requests.get(f"{API}/courier/settings", headers=_hdr(admin_token), timeout=20)
        assert r.status_code == 200

    def test_depot_login_and_home(self, depot_token):
        r = requests.get(f"{API}/depot/home", headers=_hdr(depot_token), timeout=20)
        assert r.status_code == 200

    def test_depot_token_rejected_on_admin_jobs(self, depot_token):
        r = requests.get(f"{API}/admin/jobs", headers=_hdr(depot_token), timeout=20)
        assert r.status_code in (401, 403), r.status_code

    def test_depot_token_rejected_on_driver_me(self, depot_token):
        r = requests.get(f"{API}/drivers/me", headers=_hdr(depot_token), timeout=20)
        assert r.status_code in (401, 403), r.status_code


# ---------------- Cross-portal auth guards ----------------

class TestAuthGuards:
    def test_admin_jobs_no_token(self):
        r = requests.get(f"{API}/admin/jobs", timeout=20)
        assert r.status_code == 401, r.status_code

    def test_driver_token_on_admin(self, driver_token):
        r = requests.get(f"{API}/admin/jobs", headers=_hdr(driver_token), timeout=20)
        assert r.status_code in (401, 403), r.status_code

    def test_customer_token_on_drivers_me(self, customer_token):
        r = requests.get(f"{API}/drivers/me", headers=_hdr(customer_token), timeout=20)
        assert r.status_code in (401, 403), r.status_code
