# StreamVans — Deploy & Sync Guide (do these in order)

Your mobile app and your website share **one backend and one database**. That IS the
2-way sync: anything created on the website instantly appears in the app, and
vice-versa. Nothing else needs to be "linked" — you only need to (A) deploy the
backend and (B) point the website at it.

---

## Automatic website sync (built in — nothing to do)

The backend pulls `https://www.streamvans.com/api/config` every 5 minutes and applies
the website's **services, packages, prices, vehicles, time slots and VAT** to the app's
pricing engine, caching the result in Mongo. Quotes/bookings in the app therefore always
match the website even before you redeploy. Status + "Sync now" live on the Admin
dashboard ("Website sync" card). Env overrides: `WEBSITE_URL`, `WEBSITE_SYNC_INTERVAL_SEC`.

---

## STEP 1 — Deploy (one click)

1. Click the **Publish** button (top-right of the Emergent workspace).
2. Follow the prompts. When it finishes you get a production URL like:
   `https://<your-app-name>.emergent.host`
3. **Copy that URL — you need it in Step 2.**

> ⚠️ If the deploy fails again with a `mongo_user_setup` / SCRAM-SHA-1 error:
> that is an **Emergent platform issue, not your code** (verified twice by the
> deployment health check). Email **support@emergent.sh** with your deployment
> logs and ask them to re-provision the deployment's MongoDB user. Your code is
> deployment-ready — do not change it for this error.

---

## STEP 2 — Sync the website (one env change)

In your live React website project, set the backend URL to the new production URL:

```
REACT_APP_BACKEND_URL=https://<your-app-name>.emergent.host
```

Then rebuild/redeploy the website. Done — website and mobile app are now in
full 2-way sync (same API, same database).

Notes:
- CORS is already open on the backend (`allow_origins=["*"]`), so the website
  can call it from `www.streamvans.com` with no extra config.
- All API routes are under `/api/...` — same paths your website already uses.

---

## STEP 3 — Bring your live data across (one script)

Follow **`/app/MIGRATION.md`** (already written for you). Short version:

```bash
# restore your live dump into a temp DB, then:
cd /app/backend
SOURCE_MONGO_URL="mongodb://localhost:27017" SOURCE_DB="streamvans_live" \
  python3 scripts/migrate_live_data.py --dry-run     # preview
SOURCE_MONGO_URL="mongodb://localhost:27017" SOURCE_DB="streamvans_live" \
  python3 scripts/migrate_live_data.py --wipe-demo   # migrate for real
```

The script is idempotent (safe to re-run, never duplicates).

---

## STEP 4 — Post-deploy checklist (5 minutes)

- [ ] Open `https://<your-app-name>.emergent.host/api/config` in a browser —
      you should see JSON with your packages (proves backend is live).
- [ ] Log in on the website admin with `admin@streamvans.com` / `StreamVans2026!`.
- [ ] Google Calendar: add the production redirect URI in Google Cloud Console:
      `https://<your-app-name>.emergent.host/api/oauth/calendar/callback`
      then connect Calendar from the staff page.
- [ ] Stripe: currently on **TEST** key. When ready for real money, replace
      `STRIPE_SECRET_KEY` in the deployment's environment with your **live**
      key (`sk_live_...`) and redeploy.
- [ ] Apple review login works in prod automatically:
      `review@streamvans.com` / `Review123!` (see `/app/APP_REVIEW.md`).

---

## Mobile app builds (App Store / Play Store)

Use the **Publish** flow in Emergent to generate the iOS/Android builds — no
external tools needed. The app already points at your deployed backend
automatically after publishing.
