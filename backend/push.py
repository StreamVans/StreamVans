"""Emergent managed push notifications (SuprSend relay).

Backend-only relay: the frontend registers device tokens through
POST /api/register-push and the server triggers pushes via send_push().
EMERGENT_PUSH_KEY is a placeholder locally — the deployment pipeline
injects the real key at build time. NEVER edit it manually.
"""
import asyncio
import logging
import os

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

logger = logging.getLogger(__name__)

PUSH_BASE_URL = "https://integrations.emergentagent.com"
PUSH_KEY = os.environ.get("EMERGENT_PUSH_KEY", "placeholder")

_client = httpx.AsyncClient(
    base_url=PUSH_BASE_URL,
    headers={"X-Push-Key": PUSH_KEY},
    timeout=10.0,
)

push_router = APIRouter(prefix="/api")


class RegisterPushBody(BaseModel):
    user_id: str
    platform: str  # "android" | "ios"
    device_token: str


@push_router.post("/register-push", status_code=201)
async def register_push(body: RegisterPushBody):
    resp = await _client.post("/api/v1/push/users/register", json=body.model_dump())
    if resp.status_code == 401:
        raise HTTPException(500, "EMERGENT_PUSH_KEY missing or invalid")
    if resp.status_code >= 500:
        raise HTTPException(502, "Push provider unavailable")
    resp.raise_for_status()
    return {"status": "registered"}


async def send_push(recipients: list, data: dict, idempotency_key: str | None = None, _attempt: int = 0) -> None:
    """Trigger a push to user IDs previously registered via /register-push.
    data must include title + message; optional action_url for tap-to-navigate."""
    if not recipients:
        return
    if len(recipients) > 100:
        raise ValueError("max 100 recipients per /trigger call; chunk before sending")
    if "title" not in data or "message" not in data:
        raise ValueError("data must include title and message")
    payload: dict = {"recipients": recipients, "data": data}
    if idempotency_key:
        payload["$idempotency_key"] = idempotency_key
    resp = await _client.post("/api/v1/push/trigger", json=payload)
    if resp.status_code == 401:
        raise HTTPException(500, "EMERGENT_PUSH_KEY missing or invalid")
    is_json = resp.headers.get("content-type", "").startswith("application/json")
    code = resp.json().get("code", "") if is_json else ""
    if code == "idempotency_key_in_progress" and idempotency_key and _attempt < 3:
        # First trigger with this key is still being sent; retrying the same key is free once it finishes.
        await asyncio.sleep(3)
        return await send_push(recipients, data, idempotency_key=idempotency_key, _attempt=_attempt + 1)
    if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
        # Billing state on the app owner's Emergent account (402/403/409) — not transient, don't retry.
        logger.warning("Push paused: %s (%s): %s", code, resp.status_code, resp.json().get("message", ""))
        return
    if resp.status_code >= 500:
        raise HTTPException(502, "Push provider unavailable")
    resp.raise_for_status()
