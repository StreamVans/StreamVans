"""Price-change alerts: website sync detects a change → db.alerts + push fan-out + SMS/WhatsApp log.
Run: cd /app/backend && python -m pytest tests/test_price_alerts.py -q
"""
import asyncio
import copy
import os
import sys

import httpx
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

BASE = (os.environ.get("TEST_BASE_URL") or "http://localhost:8001").rstrip("/") + "/api"
STAFF = {"email": "admin@streamvans.com", "password": "StreamVans2026!"}


@pytest.fixture(scope="module")
def staff_headers():
    r = httpx.post(f"{BASE}/auth/staff/login", json=STAFF, timeout=20)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_alert_settings_roundtrip(staff_headers):
    r = httpx.get(f"{BASE}/admin/alert-settings", headers=staff_headers, timeout=20)
    assert r.status_code == 200
    original = r.json()
    assert "twilioConfigured" in original

    def restore():
        httpx.put(f"{BASE}/admin/alert-settings", headers=staff_headers,
                  json={"phone": original.get("phone", ""), "channel": original.get("channel", "auto"),
                        "smsEnabled": original.get("smsEnabled", True), "pushEnabled": original.get("pushEnabled", True)}, timeout=20)

    try:
        bad = httpx.put(f"{BASE}/admin/alert-settings", headers=staff_headers, json={"phone": "12", "channel": "sms"}, timeout=20)
        assert bad.status_code == 400
        bad2 = httpx.put(f"{BASE}/admin/alert-settings", headers=staff_headers, json={"phone": "", "channel": "pigeon"}, timeout=20)
        assert bad2.status_code == 400

        ok = httpx.put(f"{BASE}/admin/alert-settings", headers=staff_headers,
                       json={"phone": "07555 707685", "channel": "whatsapp", "smsEnabled": False, "pushEnabled": True}, timeout=20)
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["phone"] == "07555 707685" and body["phoneNormalised"] == "+447555707685"
        assert body["channel"] == "whatsapp" and body["smsEnabled"] is False and body["pushEnabled"] is True

        # Test send with SMS disabled → push only (attempted to every staff account), no message record, no error.
        t = httpx.post(f"{BASE}/admin/alert-settings/test", headers=staff_headers, timeout=30)
        assert t.status_code == 200, t.text
        assert t.json()["message"] is None and t.json()["push"] >= 1
    finally:
        restore()


def test_website_sync_status_counts_unread(staff_headers):
    r = httpx.get(f"{BASE}/admin/website-sync", headers=staff_headers, timeout=20)
    assert r.status_code == 200
    assert isinstance(r.json().get("unreadPriceAlerts"), int)


def test_sync_change_creates_alert_and_fans_out():
    """Drive website_sync.run_sync in-process with a patched fetch that bumps one price."""
    from motor.motor_asyncio import AsyncIOMotorClient
    from dotenv import load_dotenv
    load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))
    import pricing
    import website_sync

    async def run():
        client = AsyncIOMotorClient(os.environ["MONGO_URL"])
        db = client[os.environ["DB_NAME"]]
        await website_sync.load_cached(db)  # start from the REAL synced config, never the built-in defaults
        cfg = copy.deepcopy(pricing.current_config())
        cat, pkgs = next((c, p) for c, p in cfg["packages"].items() if p)
        rates = pkgs[0].get("rates") or {}
        rate_key = next(iter(rates), None)
        assert rate_key, f"no rates in package: {list(pkgs[0].keys())}"
        rates[rate_key] = (rates[rate_key] or 0) + 7

        received = {}

        async def fake_fetch():
            return cfg

        async def hook(alert):
            received.update(alert)

        orig_fetch, orig_hook, orig_last = website_sync.fetch_website_config, website_sync.on_price_change, website_sync.state.get("lastSyncAt")
        snapshot = copy.deepcopy(pricing.current_config())
        website_sync.fetch_website_config = fake_fetch
        website_sync.on_price_change = hook
        website_sync.state["lastSyncAt"] = website_sync.state.get("lastSyncAt") or website_sync._now()
        before = await db.alerts.count_documents({"kind": "price_change"})
        try:
            st = await website_sync.run_sync(db)
            assert st["status"] == "ok", st
            assert st["lastChanges"], "diff should report the bumped price"
            after = await db.alerts.count_documents({"kind": "price_change"})
            assert after == before + 1
            assert received.get("kind") == "price_change" and received.get("url") == "/(admin)/alerts"
            assert received["items"] and received["title"].startswith("Website pricing changed")
            stored = await db.alerts.find_one({"id": received["id"]}, {"_id": 0})
            assert stored and stored["read"] is False
        finally:
            # restore pricing tables + cache exactly as they were, remove the synthetic alert
            website_sync.fetch_website_config, website_sync.on_price_change = orig_fetch, orig_hook
            pricing.apply_website_config(snapshot)
            await db.settings.update_one({"key": website_sync.SETTINGS_KEY},
                                         {"$set": {"config": {k: snapshot.get(k) for k in website_sync.SYNCED_KEYS}}})
            if received.get("id"):
                await db.alerts.delete_one({"id": received["id"]})
            website_sync.state["lastSyncAt"] = orig_last
            client.close()

    asyncio.run(run())
