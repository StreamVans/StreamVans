"""Google Calendar integration (server-side, OAuth2 offline).

The business owner connects their Google account once from the Staff portal.
We store the long-lived refresh token and use it to auto-create a calendar
event for every booking. Credentials are read from environment only.
"""
import os
import base64
import logging
from urllib.parse import urlencode

import requests
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

logger = logging.getLogger("gcal")

CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID")
CLIENT_SECRET = os.environ.get("GOOGLE_CLIENT_SECRET")

SCOPES = ["https://www.googleapis.com/auth/calendar"]
TZ = "Europe/London"
AUTH_URI = "https://accounts.google.com/o/oauth2/auth"
TOKEN_URI = "https://oauth2.googleapis.com/token"
USERINFO_URI = "https://www.googleapis.com/oauth2/v2/userinfo"
SETTINGS_KEY = "google_calendar"
CALLBACK_PATH = "/api/oauth/calendar/callback"

# Time-slot label prefix -> (start_hour, start_min, end_hour, end_min)
SLOT_TIMES = {
    "Morning": (8, 0, 12, 0),
    "Afternoon": (12, 0, 17, 0),
    "Evening": (17, 0, 21, 0),
    "Full Day": (8, 0, 18, 0),
}


def configured() -> bool:
    return bool(CLIENT_ID and CLIENT_SECRET)


def _redirect_uri(origin: str) -> str:
    return origin.rstrip("/") + CALLBACK_PATH


def encode_state(origin: str) -> str:
    return base64.urlsafe_b64encode(origin.encode()).decode()


def decode_state(state: str) -> str:
    try:
        return base64.urlsafe_b64decode(state.encode()).decode()
    except Exception:
        return ""


def auth_url(origin: str) -> str:
    params = {
        "client_id": CLIENT_ID,
        "redirect_uri": _redirect_uri(origin),
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": encode_state(origin),
    }
    return f"{AUTH_URI}?{urlencode(params)}"


def exchange_code(code: str, origin: str) -> dict:
    resp = requests.post(TOKEN_URI, data={
        "code": code,
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "redirect_uri": _redirect_uri(origin),
        "grant_type": "authorization_code",
    }, timeout=20)
    resp.raise_for_status()
    return resp.json()


def get_email(access_token: str) -> str:
    try:
        r = requests.get(USERINFO_URI, headers={"Authorization": f"Bearer {access_token}"}, timeout=15)
        return r.json().get("email", "")
    except Exception:
        return ""


def _refresh_access_token(refresh_token: str) -> str:
    resp = requests.post(TOKEN_URI, data={
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }, timeout=20)
    resp.raise_for_status()
    return resp.json()["access_token"]


def create_event(refresh_token: str, calendar_id: str, body: dict) -> dict:
    """Insert an event using a fresh access token derived from the refresh token. Blocking."""
    access_token = _refresh_access_token(refresh_token)
    creds = Credentials(
        token=access_token, refresh_token=refresh_token, token_uri=TOKEN_URI,
        client_id=CLIENT_ID, client_secret=CLIENT_SECRET, scopes=SCOPES,
    )
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    return service.events().insert(calendarId=calendar_id or "primary", body=body).execute()


def delete_event(refresh_token: str, calendar_id: str, event_id: str) -> None:
    access_token = _refresh_access_token(refresh_token)
    creds = Credentials(
        token=access_token, refresh_token=refresh_token, token_uri=TOKEN_URI,
        client_id=CLIENT_ID, client_secret=CLIENT_SECRET, scopes=SCOPES,
    )
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    service.events().delete(calendarId=calendar_id or "primary", eventId=event_id).execute()


def update_event(refresh_token: str, calendar_id: str, event_id: str, body: dict) -> dict:
    access_token = _refresh_access_token(refresh_token)
    creds = Credentials(
        token=access_token, refresh_token=refresh_token, token_uri=TOKEN_URI,
        client_id=CLIENT_ID, client_secret=CLIENT_SECRET, scopes=SCOPES,
    )
    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    return service.events().patch(calendarId=calendar_id or "primary", eventId=event_id, body=body).execute()
