"""Google Calendar connection (staff) + OAuth callback."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.get("/calendar/status")
async def calendar_status(_: dict = Depends(require_staff)):
    s = await db.settings.find_one({"key": gcal.SETTINGS_KEY}, {"_id": 0})
    return {
        "configured": gcal.configured(),
        "connected": bool(s and s.get("refresh_token")),
        "email": (s or {}).get("email", ""),
        "connectedAt": (s or {}).get("connectedAt", ""),
    }


@router.get("/calendar/login")
async def calendar_login(origin_url: str, _: dict = Depends(require_staff)):
    if not gcal.configured():
        raise HTTPException(status_code=400, detail="Google Calendar is not configured on the server.")
    return {"authorization_url": gcal.auth_url(origin_url)}


@router.post("/calendar/disconnect")
async def calendar_disconnect(_: dict = Depends(require_staff)):
    await db.settings.delete_one({"key": gcal.SETTINGS_KEY})
    return {"ok": True}


@router.get("/oauth/calendar/callback")
async def calendar_callback(code: str = None, state: str = None, error: str = None):
    origin = gcal.decode_state(state) if state else ""
    if error or not code or not origin:
        return RedirectResponse(f"{origin}/staff?calendar=error")
    try:
        tokens = await asyncio.to_thread(gcal.exchange_code, code, origin)
        access = tokens.get("access_token", "")
        email = await asyncio.to_thread(gcal.get_email, access) if access else ""
        existing = await db.settings.find_one({"key": gcal.SETTINGS_KEY})
        refresh = tokens.get("refresh_token") or (existing or {}).get("refresh_token")
        if not refresh:
            return RedirectResponse(f"{origin}/staff?calendar=error")
        await db.settings.update_one(
            {"key": gcal.SETTINGS_KEY},
            {"$set": {
                "key": gcal.SETTINGS_KEY,
                "refresh_token": refresh,
                "email": email,
                "calendarId": (existing or {}).get("calendarId", "primary"),
                "connectedAt": now_iso(),
            }},
            upsert=True,
        )
        return RedirectResponse(f"{origin}/staff?calendar=connected")
    except Exception as e:
        logger.warning("Calendar OAuth callback failed: %s", e)
        return RedirectResponse(f"{origin}/staff?calendar=error")
