#!/usr/bin/env python3
"""
StreamVans — live data migration.

Because the mobile app adopted the LIVE website's FastAPI backend as the single source
of truth, the mobile + web platforms share ONE MongoDB with the SAME schema. Migrating
your live data is therefore a clean, idempotent copy: every document is UPSERTED into the
target database keyed by its stable `id` field (falling back to `_id`), so re-running the
script is safe and never creates duplicates.

Typical flow (see /app/MIGRATION.md for the full guide):
  1. `mongodump` your live DB  ->  BSON folder.
  2. `mongorestore` that folder into a *source* Mongo (a temp DB or a throwaway local one).
  3. Run this script pointing SOURCE_* at that restored DB and TARGET_* at this deployment.

Environment variables:
  SOURCE_MONGO_URL   (required)  e.g. mongodb://localhost:27017
  SOURCE_DB          (required)  the DB name your dump restored into, e.g. streamvans_live
  TARGET_MONGO_URL   (optional)  defaults to MONGO_URL from backend/.env
  TARGET_DB          (optional)  defaults to DB_NAME from backend/.env (streamvans)

Flags:
  --dry-run            report what would be migrated, write nothing
  --wipe-demo          remove the built-in demo seed rows from the target first
  --only a,b,c         migrate only these collections (comma separated)

Examples:
  SOURCE_MONGO_URL=mongodb://localhost:27017 SOURCE_DB=streamvans_live \
      python3 scripts/migrate_live_data.py --wipe-demo
  ... python3 scripts/migrate_live_data.py --dry-run
"""
import argparse
import asyncio
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ReplaceOne
from pymongo.errors import BulkWriteError

# Load this backend's .env so TARGET_* can default to the deployment DB.
ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

# Demo seed rows created by server.py `seed()` — removed by --wipe-demo.
DEMO_IDS = {
    "customers": ["CUS-DEMO0001"],
    "drivers": ["DRV-DEMO0001", "DRV-DEMO0002"],
    "jobs": ["JOB-DEMO0001", "JOB-DEMO0002"],
}


async def migrate() -> int:
    parser = argparse.ArgumentParser(description="Migrate StreamVans live data into this deployment.")
    parser.add_argument("--dry-run", action="store_true", help="report only, write nothing")
    parser.add_argument("--wipe-demo", action="store_true", help="delete built-in demo seed rows first")
    parser.add_argument("--only", default="", help="comma-separated subset of collections to migrate")
    args = parser.parse_args()

    source_url = os.environ.get("SOURCE_MONGO_URL")
    source_db_name = os.environ.get("SOURCE_DB")
    if not source_url or not source_db_name:
        print("ERROR: set SOURCE_MONGO_URL and SOURCE_DB env vars (the DB your dump restored into).")
        return 2

    target_url = os.environ.get("TARGET_MONGO_URL") or os.environ["MONGO_URL"]
    target_db_name = os.environ.get("TARGET_DB") or os.environ.get("DB_NAME", "streamvans")

    src = AsyncIOMotorClient(source_url)[source_db_name]
    dst = AsyncIOMotorClient(target_url)[target_db_name]

    print(f"SOURCE : {source_url}  db={source_db_name}")
    print(f"TARGET : {target_url}  db={target_db_name}")
    print(f"MODE   : {'DRY-RUN (no writes)' if args.dry_run else 'LIVE WRITE'}\n")

    collections = await src.list_collection_names()
    collections = [c for c in collections if not c.startswith("system.")]
    if args.only:
        wanted = {c.strip() for c in args.only.split(",") if c.strip()}
        collections = [c for c in collections if c in wanted]
    if not collections:
        print("No collections found in source. Nothing to do.")
        return 0

    # Optionally clear demo rows so real data reads cleanly.
    if args.wipe_demo and not args.dry_run:
        for coll, ids in DEMO_IDS.items():
            res = await dst[coll].delete_many({"id": {"$in": ids}})
            if res.deleted_count:
                print(f"  wiped {res.deleted_count} demo row(s) from {coll}")
        print()

    total_seen = total_written = 0
    for coll in sorted(collections):
        src_coll = src[coll]
        dst_coll = dst[coll]
        count = await src_coll.count_documents({})
        total_seen += count
        if count == 0:
            print(f"{coll:<22} 0 docs — skipped")
            continue
        if args.dry_run:
            print(f"{coll:<22} {count} docs — would upsert")
            continue

        ops, written, errors = [], 0, 0
        async for doc in src_coll.find({}):
            key = {"id": doc["id"]} if doc.get("id") is not None else {"_id": doc["_id"]}
            ops.append(ReplaceOne(key, doc, upsert=True))
            if len(ops) >= 500:
                written += await _flush(dst_coll, ops)
                ops = []
        if ops:
            written += await _flush(dst_coll, ops)
        total_written += written
        print(f"{coll:<22} {count} docs — upserted {written}")

    print(f"\nDone. Source docs seen: {total_seen}. Upserted into target: {total_written}.")
    if not args.dry_run:
        print("Note: existing customers can log in via the app by REGISTERING with their live email — "
              "their historical jobs/bookings link automatically (matched on email).")
    return 0


async def _flush(dst_coll, ops) -> int:
    try:
        res = await dst_coll.bulk_write(ops, ordered=False)
        return (res.upserted_count or 0) + (res.modified_count or 0)
    except BulkWriteError as bwe:
        # Report but keep going (e.g. unique-email clashes between two different ids).
        n = bwe.details.get("nUpserted", 0) + bwe.details.get("nModified", 0)
        print(f"    [warn] {len(bwe.details.get('writeErrors', []))} write error(s) in batch "
              f"(e.g. duplicate email); {n} applied")
        return n


if __name__ == "__main__":
    sys.exit(asyncio.run(migrate()))
