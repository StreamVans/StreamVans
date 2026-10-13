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
import uuid
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Dict, List, Optional

import httpx

import pricing

logger = logging.getLogger(__name__)

# Set by server.py: awaited with the stored alert whenever a price/time-slot change is detected
# (fans out push + SMS/WhatsApp to staff). Kept as a hook to avoid a circular import.
on_price_change: Optional[Callable[[Dict[str, Any]], Awaitable[None]]] = None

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
            # Price / time-slot change alert for staff (Alerts tab) — only after the first real sync.
            if state.get("lastSyncAt"):
                alert = {
                    "id": f"ALT-{uuid.uuid4().hex[:8].upper()}", "kind": "price_change", "severity": "warning",
                    "title": f"Website pricing changed ({len(changes)} change{'s' if len(changes) != 1 else ''})",
                    "body": "; ".join(changes[:6]) + (" …" if len(changes) > 6 else ""),
                    "items": changes[:30], "url": "/(admin)/alerts", "at": now, "read": False,
                }
                await db.alerts.insert_one(dict(alert))
                if on_price_change:
                    try:
                        await on_price_change(alert)
                    except Exception as e:  # noqa: BLE001 — alert delivery must never break the sync
                        logger.warning("price-change fan-out failed: %s", e)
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
    out["content"] = {**content_state, "serviceCount": len(CONTENT.get("services") or []),
                      "areaCount": len(CONTENT.get("areas") or {}),
                      "faqCount": len((CONTENT.get("faqs") or {}).get("default") or []),
                      "hiddenSections": CONTENT.get("hiddenSections") or []}
    return out


async def sync_loop(db) -> None:
    while True:
        await run_sync(db)
        await sync_content(db)
        await asyncio.sleep(INTERVAL_SEC)


# ---------------------------------------------------------------------------
# Website CONTENT sync — services, areas-covered text and FAQs.
# The live site is a React SPA whose copy lives inside its JS bundle, so we
# locate the bundle from index.html (its name carries a content hash — we only
# re-download when it changes), pull the data literals out and convert them to
# JSON. CMS "hidden" flags come from the public /api/site-content endpoint.
# ---------------------------------------------------------------------------
CONTENT_KEY = "website_content"
content_state: Dict[str, Any] = {"bundle": None, "syncedAt": None, "status": "never", "error": None}
CONTENT: Dict[str, Any] = {}   # in-memory copy served by GET /api/content


def _match_bracket(s: str, i: int) -> int:
    """Index of the bracket closing the one at s[i] (string-aware)."""
    close = {"[": "]", "{": "}"}[s[i]]
    depth, j, instr = 0, i, None
    while j < len(s):
        c = s[j]
        if instr:
            if c == "\\":
                j += 2
                continue
            if c == instr:
                instr = None
        elif c in "\"'`":
            instr = c
        elif c == s[i]:
            depth += 1
        elif c == close:
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return -1


def js_literal_to_json(src: str) -> str:
    """Convert a minified JS object/array literal into JSON text.
    Quotes bare keys, turns bare identifier values and `...spread` into null,
    normalises single-quoted strings and \\xHH escapes."""
    out: List[str] = []
    i, n = 0, len(src)
    while i < n:
        c = src[i]
        if c in "\"'":
            j, buf = i + 1, []
            while j < n and src[j] != c:
                if src[j] == "\\":
                    esc = src[j:j + 2]
                    if esc == "\\x":
                        buf.append("\\u00" + src[j + 2:j + 4])
                        j += 4
                        continue
                    if esc == "\\'":
                        buf.append("'")
                        j += 2
                        continue
                    buf.append(esc)
                    j += 2
                    continue
                buf.append('\\"' if (c == "'" and src[j] == '"') else src[j])
                j += 1
            out.append('"' + "".join(buf) + '"')
            i = j + 1
            continue
        if src.startswith("...", i):
            j = i + 3
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            out.append("null")
            i = j
            continue
        if c.isalpha() or c in "_$":
            j = i
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            ident = src[i:j]
            k = j
            while k < n and src[k] in " \t\n":
                k += 1
            if k < n and src[k] == ":":
                out.append('"' + ident + '"')
            else:
                out.append(ident if ident in ("true", "false", "null") else "null")
            i = j
            continue
        out.append(c)
        i += 1
    return "".join(out)


def _strip_nulls(v: Any) -> Any:
    if isinstance(v, list):
        return [_strip_nulls(x) for x in v if x is not None]
    if isinstance(v, dict):
        return {k: _strip_nulls(x) for k, x in v.items()}
    return v


def _extract(bundle: str, anchor: str, opener: str) -> Any:
    import json
    import re
    m = re.search(anchor, bundle)
    if not m:
        return None
    start = bundle.index(opener, m.start())
    end = _match_bracket(bundle, start)
    if end < 0:
        return None
    return _strip_nulls(json.loads(js_literal_to_json(bundle[start:end + 1])))


def parse_bundle(bundle: str) -> Dict[str, Any]:
    services = _extract(bundle, r'=\[\{slug:"[a-z-]+",nav:"', "[") or []
    areas = _extract(bundle, r'=\{[a-z]+:\{intro:"', "{") or {}
    default_faqs = _extract(bundle, r'=\[\{q:"', "[") or []
    by_service = _extract(bundle, r'=\{"?[a-z-]+"?:\[\{q:"', "{") or {}
    # The site spreads the default FAQs onto the end of every service list.
    for slug, items in by_service.items():
        by_service[slug] = list(items) + [f for f in default_faqs if f not in items]
    for svc in services:
        svc.pop("image", None)
        svc["offerings"] = svc.get("offerings") or []
    return {"services": services, "areas": areas,
            "faqs": {"default": default_faqs, "byService": by_service}}


async def _fetch_text(client: httpx.AsyncClient, path: str) -> str:
    r = await client.get(f"{WEBSITE_URL}{path}")
    r.raise_for_status()
    return r.text


async def load_cached_content(db) -> None:
    doc = await db.settings.find_one({"key": CONTENT_KEY}, {"_id": 0})
    if doc and doc.get("content"):
        CONTENT.update(doc["content"])
        content_state.update({"bundle": doc.get("bundle"), "syncedAt": doc.get("syncedAt"), "status": "ok"})


async def sync_content(db) -> Dict[str, Any]:
    import re
    try:
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=True,
                                     headers={"User-Agent": "StreamVans-App-Sync/1.0"}) as client:
            html = await _fetch_text(client, "/")
            m = re.search(r'src="(/static/js/main\.[a-z0-9]+\.js)"', html)
            if not m:
                raise ValueError("Could not find the website's main bundle.")
            bundle_path = m.group(1)
            parsed = None
            if bundle_path != content_state.get("bundle") or not CONTENT.get("services"):
                parsed = parse_bundle(await _fetch_text(client, bundle_path))
                if not parsed["services"]:
                    raise ValueError("No services found in website bundle (layout changed?).")
            # CMS visibility flags (sections hidden by the website admin).
            hidden: List[str] = []
            try:
                sc = await client.get(f"{WEBSITE_URL}/api/site-content")
                if sc.status_code == 200 and "json" in (sc.headers.get("content-type") or ""):
                    sections = (sc.json() or {}).get("sections") or {}
                    hidden = sorted(k for k, v in sections.items() if isinstance(v, dict) and v.get("hidden"))
            except Exception:  # noqa: BLE001 — optional endpoint
                pass
        now = _now()
        if parsed:
            CONTENT.update(parsed)
        CONTENT["hiddenSections"] = hidden
        CONTENT["syncedAt"] = now
        await db.settings.update_one({"key": CONTENT_KEY}, {"$set": {
            "key": CONTENT_KEY, "bundle": bundle_path, "syncedAt": now, "content": dict(CONTENT)}}, upsert=True)
        content_state.update({"bundle": bundle_path, "syncedAt": now, "status": "ok", "error": None})
        if parsed:
            logger.info("Website content synced from %s: %d services, %d areas, %d FAQ groups",
                        bundle_path, len(parsed["services"]), len(parsed["areas"]), len(parsed["faqs"]["byService"]))
    except Exception as e:  # noqa: BLE001
        content_state.update({"status": "error", "error": str(e)[:200]})
        logger.warning("Website content sync failed: %s", e)
    return dict(content_state)
