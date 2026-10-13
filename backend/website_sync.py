"""StreamVans — automatic sync with the live website (streamvans.com).

The live website is the source of truth for services, packages, prices, vehicles and
time slots. This module pulls the website's public ``/api/config`` on a schedule,
applies it to the in-process pricing engine (so quotes, bookings and availability use
the SAME numbers the website shows) and caches it in Mongo so a restart never boots on
stale prices even if the website is temporarily unreachable.

Environment:
  WEBSITE_URL                 origin of the live site (defaults to PUBLIC_BASE_URL)
  WEBSITE_SYNC_INTERVAL_SEC   how often to re-sync (default 300 = 5 minutes)
"""
import asyncio
import logging
import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx

import pricing

logger = logging.getLogger(__name__)

SETTINGS_KEY = "website_sync"
WEBSITE_URL = (os.environ.get("WEBSITE_URL") or os.environ.get("PUBLIC_BASE_URL")
               or "https://www.streamvans.com").rstrip("/")
INTERVAL_SEC = int(os.environ.get("WEBSITE_SYNC_INTERVAL_SEC", "300"))
SYNCED_KEYS = ("categories", "packages", "resources", "timeSlots", "vatRate")

# In-memory status surfaced to the admin "Website sync" panel.
state: Dict[str, Any] = {
    "websiteUrl": WEBSITE_URL,
    "intervalSec": INTERVAL_SEC,
    "lastAttemptAt": None,
    "lastSyncAt": None,
    "status": "never",          # never | ok | error
    "error": None,
    "lastChanges": [],          # human-readable list from the most recent sync that changed something
    "lastChangedAt": None,
    "running": False,
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate(cfg: Any) -> Optional[str]:
    """Return an error string if the payload is not a usable website config."""
    if not isinstance(cfg, dict):
        return "Website response was not JSON config."
    if not isinstance(cfg.get("categories"), list) or not cfg["categories"]:
        return "Missing categories."
    if not isinstance(cfg.get("packages"), dict) or not cfg["packages"]:
        return "Missing packages."
    for cat, pkgs in cfg["packages"].items():
        if not isinstance(pkgs, list):
            return f"Packages for {cat} malformed."
        for p in pkgs:
            if not isinstance(p, dict) or not p.get("id") or not p.get("resource") or not p.get("type"):
                return f"Package in {cat} is missing id/resource/type."
    if not isinstance(cfg.get("resources"), list) or not cfg["resources"]:
        return "Missing resources."
    if not isinstance(cfg.get("timeSlots"), list) or not cfg["timeSlots"]:
        return "Missing time slots."
    if not isinstance(cfg.get("vatRate"), (int, float)):
        return "Missing VAT rate."
    return None


def _flatten(d: Any, prefix: str = "") -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    if isinstance(d, dict):
        for k, v in d.items():
            out.update(_flatten(v, f"{prefix}.{k}" if prefix else str(k)))
    elif isinstance(d, list):
        # Packages / resources are keyed by their stable id so moves aren't reported as changes.
        if d and all(isinstance(x, dict) and x.get("id") for x in d):
            for x in d:
                out.update(_flatten(x, f"{prefix}[{x['id']}]"))
        else:
            out[prefix] = list(d)
    else:
        out[prefix] = d
    return out


def diff(old: Dict[str, Any], new: Dict[str, Any]) -> List[str]:
    """Human-readable list of what changed between two configs (synced keys only)."""
    changes: List[str] = []
    fo = _flatten({k: old.get(k) for k in SYNCED_KEYS})
    fn = _flatten({k: new.get(k) for k in SYNCED_KEYS})
    for key in sorted(set(fo) | set(fn)):
        a, b = fo.get(key), fn.get(key)
        if a == b:
            continue
        if isinstance(a, list) or isinstance(b, list):
            added = [x for x in (b or []) if x not in (a or [])]
            removed = [x for x in (a or []) if x not in (b or [])]
            for x in added:
                changes.append(f"{key}: added \"{x}\"")
            for x in removed:
                changes.append(f"{key}: removed \"{x}\"")
        elif a is None:
            changes.append(f"{key}: added ({b})")
        elif b is None:
            changes.append(f"{key}: removed")
        else:
            changes.append(f"{key}: {a} → {b}")
    return changes


async def fetch_website_config() -> Dict[str, Any]:
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True,
                                 headers={"Accept": "application/json",
                                          "User-Agent": "StreamVans-App-Sync/1.0"}) as client:
        r = await client.get(f"{WEBSITE_URL}/api/config")
    r.raise_for_status()
    if "json" not in (r.headers.get("content-type") or ""):
        raise ValueError("Website did not return JSON (is /api served there?).")
    return r.json()


async def load_cached(db) -> None:
    """Apply the last synced website config from Mongo (called on startup)."""
    doc = await db.settings.find_one({"key": SETTINGS_KEY}, {"_id": 0})
    if not doc or validate(doc.get("config")):
        return
    pricing.apply_website_config(doc["config"])
    state.update({"lastSyncAt": doc.get("syncedAt"), "status": "ok",
                  "lastChanges": doc.get("lastChanges", []), "lastChangedAt": doc.get("lastChangedAt")})
    logger.info("Website config restored from cache (synced %s)", doc.get("syncedAt"))


async def run_sync(db) -> Dict[str, Any]:
    """Fetch → validate → diff → apply → cache. Never raises; result is in `state`."""
    if state["running"]:
        return status()
    state["running"] = True
    state["lastAttemptAt"] = _now()
    try:
        cfg = await fetch_website_config()
        err = validate(cfg)
        if err:
            raise ValueError(err)
        changes = diff(pricing.current_config(), cfg)
        pricing.apply_website_config(cfg)
        now = _now()
        update: Dict[str, Any] = {"key": SETTINGS_KEY, "websiteUrl": WEBSITE_URL,
                                  "config": {k: cfg.get(k) for k in SYNCED_KEYS}, "syncedAt": now}
        if changes:
            update["lastChanges"] = changes[:30]
            update["lastChangedAt"] = now
            state.update({"lastChanges": changes[:30], "lastChangedAt": now})
            logger.info("Website sync applied %d change(s): %s", len(changes), "; ".join(changes[:5]))
        await db.settings.update_one({"key": SETTINGS_KEY}, {"$set": update}, upsert=True)
        state.update({"lastSyncAt": now, "status": "ok", "error": None})
    except Exception as e:  # noqa: BLE001 — website down must never break the app
        msg = str(e)[:200] or e.__class__.__name__
        state.update({"status": "error", "error": msg})
        logger.warning("Website sync failed (%s): %s", WEBSITE_URL, msg)
    finally:
        state["running"] = False
    return status()


def status() -> Dict[str, Any]:
    out = dict(state)
    out["pricingSource"] = "website" if state["lastSyncAt"] else "built-in"
    out["packageCount"] = sum(len(v) for v in pricing.PACKAGES.values())
    out["timeSlotCount"] = len(pricing.TIME_SLOTS)
    out["resourceCount"] = len(pricing.RESOURCES)
    return out


async def sync_loop(db) -> None:
    while True:
        await run_sync(db)
        await asyncio.sleep(INTERVAL_SEC)
