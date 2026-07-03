# StreamVans — Live Data Migration Guide

Your mobile app adopted the **live website's backend as the single source of truth**, so the
mobile app and the website share **one MongoDB with the same schema**. Migrating your live data
is therefore a clean, **idempotent** copy — no schema transformation needed.

The script `backend/scripts/migrate_live_data.py` UPSERTS every document by its stable `id`
field, so it is safe to run more than once (re-running never creates duplicates).

---

## Step 1 — Dump your live database

On your live server (or wherever your live MongoDB is reachable):

```bash
mongodump --uri="<YOUR_LIVE_MONGO_URI>" --db=<YOUR_LIVE_DB_NAME> --out=./sv_dump
```

This produces `./sv_dump/<YOUR_LIVE_DB_NAME>/*.bson`. You said you already have this dump ready.

---

## Step 2 — Restore the dump into a *source* MongoDB

Restore into a throwaway/temp DB name (so we never touch the target while restoring). If you are
running the migration from inside this Emergent environment, use the local Mongo:

```bash
mongorestore --uri="mongodb://localhost:27017" \
  --nsFrom="<YOUR_LIVE_DB_NAME>.*" --nsTo="streamvans_live.*" \
  ./sv_dump/<YOUR_LIVE_DB_NAME>
```

Now your live data lives in a DB called `streamvans_live` (the *source*).

---

## Step 3 — Run the migration (upsert into the app DB)

```bash
cd /app/backend

# Preview first — writes nothing:
SOURCE_MONGO_URL="mongodb://localhost:27017" SOURCE_DB="streamvans_live" \
  python3 scripts/migrate_live_data.py --dry-run

# Then migrate for real (optionally clear the built-in demo rows):
SOURCE_MONGO_URL="mongodb://localhost:27017" SOURCE_DB="streamvans_live" \
  python3 scripts/migrate_live_data.py --wipe-demo
```

By default the **target** is this deployment's DB (`MONGO_URL` + `DB_NAME=streamvans` from
`backend/.env`). To target a different database, set `TARGET_MONGO_URL` and `TARGET_DB`.

Useful flags:
- `--dry-run` — report only, write nothing.
- `--wipe-demo` — remove the built-in demo rows (`CUS-DEMO0001`, `DRV-DEMO0001/2`, `JOB-DEMO0001/2`).
- `--only bookings,jobs,drivers` — migrate a subset of collections.

---

## Collections migrated

The script auto-detects and copies **every** collection in your source DB. The app uses:
`bookings`, `jobs`, `bids`, `drivers`, `customers`, `payment_transactions`, `quote_requests`,
`files`, `blocks`, `settings` (plus anything else present in your dump).

## About customer logins

The app's customer login uses a `customers` collection (email + password). Your live website
customers are matched on **email**, so an existing customer simply **registers once in the app
with their live email** and their historical jobs/bookings appear automatically (linked by email
via `/api/customers/my-orders`). No password migration is required.

---

## Doing this against PRODUCTION (after you Publish)

1. Click **Publish** (top-right) to deploy — this creates your production backend + its own MongoDB.
2. Point your website's `REACT_APP_BACKEND_URL` at the published backend URL so web + mobile share it.
3. Migrate into production by setting `TARGET_MONGO_URL`/`TARGET_DB` to the production database
   connection (from your deployment settings) and running the same command from Step 3.

> Tip: run `--dry-run` against production first to confirm counts before writing.
