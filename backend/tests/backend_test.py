"""StreamVans backend regression + new endpoint validation.
Covers: health, quote, bookings (create/validation), bookings/started,
availability, staff auth, status update (with admin email side-effects)."""
import os
from pathlib import Path
import pytest
import requests
from dotenv import load_dotenv

# Load config from .env files — never hardcode secrets in source.
load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")  # REACT_APP_BACKEND_URL
load_dotenv(Path(__file__).resolve().parents[1] / ".env")               # STAFF_EMAIL / STAFF_PASSWORD

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001").rstrip("/")
API = f"{BASE_URL}/api"

STAFF_EMAIL = os.environ.get("STAFF_EMAIL", "staff@streamvans.com")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD")
if not STAFF_PASSWORD:
    raise RuntimeError("STAFF_PASSWORD not set — provide it via backend/.env or the environment.")

FUTURE_DATE = "2026-10-20"
TIME_SLOT = "Morning 08:00\u201312:00"  # en-dash


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def staff_token(session):
    r = session.post(f"{API}/auth/staff/login", json={"email": STAFF_EMAIL, "password": STAFF_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"Staff login failed: {r.status_code} {r.text}"
    data = r.json()
    assert "token" in data and isinstance(data["token"], str) and len(data["token"]) > 0
    return data["token"]


@pytest.fixture(scope="session")
def staff_session(session, staff_token):
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {staff_token}"})
    return s


# --- Health ---
def test_health(session):
    r = session.get(f"{API}/health", timeout=15)
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


# --- Quote ---
def test_quote_removals(session):
    payload = {"category": "Removals", "packageId": "rem-1man", "fields": {"hours": 3}}
    r = session.post(f"{API}/quote", json=payload, timeout=15)
    assert r.status_code == 200, r.text
    q = r.json()
    for k in ("subtotal", "vat", "total", "breakdown"):
        assert k in q, f"missing {k}: {q}"
    assert float(q["total"]) > 0
    # Sanity: total ~= subtotal + vat (allow 1p rounding)
    assert abs(float(q["total"]) - (float(q["subtotal"]) + float(q["vat"]))) < 0.02


# --- Availability ---
def test_availability(session):
    r = session.get(f"{API}/availability", params={"date": FUTURE_DATE}, timeout=15)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list) and len(data) > 0
    for res in data:
        assert "freeSlots" in res
        assert isinstance(res["freeSlots"], list)


# --- Staff auth (invalid creds) ---
def test_staff_login_invalid(session):
    r = session.post(f"{API}/auth/staff/login", json={"email": STAFF_EMAIL, "password": "wrong"}, timeout=15)
    assert r.status_code == 401


def test_staff_login_valid(staff_token):
    assert staff_token


# --- Bookings/started (new abandoned-cart endpoint) ---
def test_booking_started_minimal(session):
    payload = {
        "customerName": "TEST Cart Abandoner",
        "email": "test_cart@example.com",
        "phone": "07000000000",
        "category": "Removals",
        "packageId": "rem-1man",
        "fields": {"hours": 3},
        "bookingDate": FUTURE_DATE,
        "timeSlot": TIME_SLOT,
        "paymentChoice": "Pay online",
    }
    r = session.post(f"{API}/bookings/started", json=payload, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json() == {"ok": True}


def test_booking_started_empty_payload(session):
    # Even fully empty body should not crash (all fields optional)
    r = session.post(f"{API}/bookings/started", json={}, timeout=15)
    assert r.status_code == 200
    assert r.json() == {"ok": True}


# --- Bookings: validation failures ---
def test_create_booking_invalid_package(session):
    payload = {
        "customerName": "TEST Bad Pkg",
        "email": "test_badpkg@example.com",
        "phone": "07000000000",
        "category": "Removals",
        "packageId": "does-not-exist",
        "fields": {"hours": 3, "stairs": 1},
        "bookingDate": FUTURE_DATE,
        "timeSlot": TIME_SLOT,
        "paymentChoice": "Pay online",
        "termsAccepted": True, "privacyAccepted": True,
        "insuranceAccepted": True, "accuracyAccepted": True,
    }
    r = session.post(f"{API}/bookings", json=payload, timeout=20)
    assert r.status_code == 400
    assert "Invalid package" in r.text


def test_create_booking_missing_policy(session):
    payload = {
        "customerName": "TEST No Policy",
        "email": "test_nopolicy@example.com",
        "phone": "07000000000",
        "category": "Removals",
        "packageId": "rem-1man",
        "fields": {"hours": 3, "stairs": 1},
        "bookingDate": FUTURE_DATE,
        "timeSlot": TIME_SLOT,
        "paymentChoice": "Pay online",
        "termsAccepted": True, "privacyAccepted": True,
        "insuranceAccepted": False, "accuracyAccepted": True,
    }
    r = session.post(f"{API}/bookings", json=payload, timeout=20)
    assert r.status_code == 400


# --- Bookings: full create + status updates ---
@pytest.fixture(scope="module")
def created_booking(session):
    # Use a unique slot date so availability doesn't collide
    payload = {
        "customerName": "TEST Regression Booking",
        "email": "test_regression@example.com",
        "phone": "07000000000",
        "category": "Removals",
        "packageId": "rem-1man",
        "fields": {"hours": 3, "stairs": 1},
        "bookingDate": "2026-11-15",
        "timeSlot": TIME_SLOT,
        "pickup": "1 Test St, Dundee",
        "dropoff": "2 Test St, Dundee",
        "paymentChoice": "Pay online",
        "termsAccepted": True, "privacyAccepted": True,
        "insuranceAccepted": True, "accuracyAccepted": True,
    }
    r = session.post(f"{API}/bookings", json=payload, timeout=30)
    assert r.status_code == 200, f"create failed: {r.status_code} {r.text}"
    b = r.json()
    assert b["id"].startswith("SV-")
    assert b["status"] == "Awaiting Payment"
    assert b["paymentStatus"] == "unpaid"
    assert float(b["total"]) > 0
    return b


def test_created_booking_persisted(session, created_booking):
    r = session.get(f"{API}/bookings/{created_booking['id']}", timeout=15)
    assert r.status_code == 200
    fetched = r.json()
    assert fetched["id"] == created_booking["id"]
    assert fetched["status"] == "Awaiting Payment"
    assert "_id" not in fetched  # ObjectId must be stripped


def test_patch_status_confirmed(staff_session, created_booking):
    r = staff_session.patch(f"{API}/bookings/{created_booking['id']}/status",
                            json={"status": "Confirmed"}, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json() == {"ok": True}


def test_patch_status_cancelled_and_verify(staff_session, created_booking):
    bid = created_booking["id"]
    r = staff_session.patch(f"{API}/bookings/{bid}/status",
                            json={"status": "Cancelled"}, timeout=15)
    assert r.status_code == 200, r.text
    assert r.json() == {"ok": True}

    # Verify via staff list
    lst = staff_session.get(f"{API}/bookings", timeout=15)
    assert lst.status_code == 200
    bookings = lst.json()
    target = next((b for b in bookings if b["id"] == bid), None)
    assert target is not None, "Newly created booking missing from staff list"
    assert target["status"] == "Cancelled"


def test_patch_status_unauth(session, created_booking):
    r = session.patch(f"{API}/bookings/{created_booking['id']}/status",
                      json={"status": "Confirmed"}, timeout=15)
    assert r.status_code == 401


def test_list_bookings_requires_auth(session):
    r = session.get(f"{API}/bookings", timeout=15)
    assert r.status_code == 401


def test_patch_status_unknown_booking(staff_session):
    r = staff_session.patch(f"{API}/bookings/SV-99999999-XXXX/status",
                            json={"status": "Cancelled"}, timeout=15)
    assert r.status_code == 404
