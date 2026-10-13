## SESSION 3 UPDATE — Real Stripe SDK swap verified + live-data migration tooling (June 2026)

Replaced the Emergent Stripe proxy with the DIRECT `stripe` Python SDK using the merchant's REAL
Stripe TEST key (`STRIPE_SECRET_KEY` in backend/.env). Verified live against the merchant account:
Balance ✅, hosted Checkout Session create (booking deposit/full + marketplace accept-bid → real
`checkout.stripe.com` URLs) ✅, Express account + real `connect.stripe.com` onboarding link ✅,
`create_transfer` well-formed (fires only after a driver completes Connect onboarding →
`payoutsEnabled`; otherwise job.payoutStatus="due" for manual admin payout) ✅, refund ✅.
Escrow model = separate charges & transfers on the platform balance. testing_agent: **54/54 backend
PASS**, frontend smoke clean, no regressions. Removed the now-unused `emergentintegrations`
Stripe import from server.py. Confirmed admin driver verify (PATCH /admin/drivers/{id}/status) has
no null-document 500 in the current schema.

Live-data migration tooling added (schemas match since the website backend was adopted, so it's a
clean idempotent upsert): `backend/scripts/migrate_live_data.py` (upsert by `id`, --dry-run /
--wipe-demo / --only, auto-detects all source collections) + guide `/app/MIGRATION.md`. Verified:
dry-run, live upsert, and idempotent re-run. Customer logins link historical orders by email.

REMAINING: (1) User Publishes → point the React website's `REACT_APP_BACKEND_URL` at the deployed
backend (two deployments, one shared backend). (2) User runs the migration against production DB.

---

## SESSION 2 UPDATE — Monorepo backend adoption + full mobile rebuild (June 2026)

Decision (user-approved): The LIVE website is the source of truth. Its FastAPI backend was
**adopted into `/app/backend`** (real Stripe Checkout + Stripe Connect payouts, Google Calendar,
SendGrid email, Emergent object storage, authoritative package pricing). This guarantees true
2-way sync — mobile + website share ONE MongoDB with the SAME schema, so live-data migration is a
clean `mongodump`/`mongorestore`.

The mobile app (`/app/frontend`) was **fully rebuilt** to consume the website's API contract:
- Auth: `customers` (email+password, NEW additive layer), `drivers` (bcrypt), staff (env login).
- Customer portal: Home, Book (real packages + live quote + 30% deposit), Marketplace (post job +
  bids), Orders, Job detail (accept bid → real Stripe → track → review), Booking detail (pay).
- Driver portal: Jobs feed, Bid, My Bids, My Jobs (status flow), Earnings (Stripe Connect), Account
  (document upload + verification gate).
- Admin portal: Dashboard (reporting), Jobs, Drivers (verify/feature), Bookings, Finance
  (payouts/refunds/disputes).

Env added to backend/.env: JWT_SECRET, STAFF_EMAIL/PASSWORD, STRIPE_API_KEY (sk_test_emergent),
EMERGENT_LLM_KEY, PUBLIC_BASE_URL. DB_NAME set to `streamvans`. SENDGRID/GOOGLE keys blank (degrade).

REMAINING: (1) Bring the React web frontend into this repo / point live web + mobile at same deploy.
(2) Wire real SendGrid + Google Calendar keys. (3) Live MongoDB migration script for the user's dump.

---


# StreamVans — Product Requirements (living doc)

## Original problem statement
Build ONE platform with three role-based portals (Customer, Driver, Staff/Admin) for a UK
logistics & transport marketplace (StreamVans Ltd): removals, logistics, single-item, vehicle
transport, van hire, driving-school cars, and a driver marketplace. Flow: customer books/posts →
staff verifies/assigns driver → driver accepts/bids → customer pays 30% deposit → booking syncs to
info@streamvans.com calendar → WhatsApp/SMS/email updates → staff tracks everything. 5% commission
from drivers. Content/branding copied from streamvans.com (source of truth).

## User choices (locked)
- All three roles equal priority, in ONE Expo app, selected at login.
- JWT email/password auth with role selection (customer/driver self-register; staff seeded).
- Payments: full UI/flow but MOCKED (no real charge).
- Comms: WhatsApp via deep-links; email/SMS/Google-Calendar MOCKED into admin inbox.
- Quotes: simple deterministic formula (+ VAT 20%, 30% deposit).

## Source-of-truth facts (from streamvans.com)
StreamVans Ltd · ☎ 01382 699 500 · WhatsApp +44 7555 707685 · info@streamvans.com ·
Trading: Dundee · Reg. office: 66 Paul Street, London EC2A 4NA · Co. No. 17031132 ·
Brand: royal blue + navy (green=confirm, orange=driver). 5% commission / 95% driver. Deposit model.
Insurance: GIT £10,000, Cargo £15,000/load, Public Liability £5m.

## Architecture
- Frontend: Expo Router (React Native). Route groups: (auth), (customer), (driver), (admin) + shared /legal/[slug].
  AuthContext + token in secure storage. UI kit in src/components, theme in src/theme, content in src/constants.
- Backend: FastAPI + MongoDB (motor), JWT (argon2/pwdlib). All routes under /api. UUID ids, _id excluded.
- Collections: users, driver_profiles, bookings (type=direct|marketplace), bids, reviews, payments,
  support_messages, calendar_events.

## Personas
1. Customer — books/quotes/pays deposit/tracks, posts marketplace jobs, compares bids, reviews.
2. Driver — onboards (docs+DVLA+availability), bids/accepts jobs, POD, earnings (5%/95%).
3. Staff/Admin — dashboard, assign/manage bookings, verify drivers, payments/payouts, inbox+calendar, reports.

## Implemented — 2026-06-26 (MVP, all three roles)
- Auth: register/login, role-based redirect & route guards. Demo quick-login chips.
- Customer: home (services/fleet/how-it-works/trust/areas from website), instant quote (VAT/deposit),
  booking flow + mock deposit payment, tracking timeline, marketplace post + bids + accept (privacy unlock),
  reviews, contact (WhatsApp/call/email), legal pages, account with real company details.
- Driver: jobs feed (available + mine), bidding, accept direct jobs, start + complete with POD photos+signature,
  earnings dashboard (gross/commission/net/payout), verification (doc upload base64, DVLA, availability), pending banner.
- Admin: dashboard KPIs + reports + calendar preview, bookings management (assign/status), driver verification
  (per-doc approve/reject + overall), payments + mark payout + summary, inbox (messages + reply + calendar events).
- Mocked: Stripe deposit, email/SMS, Google Calendar, WhatsApp deep-links → all surfaced in admin.
- Tested: 25/26 backend pytest pass; admin-verify null-doc 500 FIXED; status whitelist added; register _id leak FIXED.

## Backlog
### P0 (next)
- Real Stripe Connect (live 30% deposit + 5% commission split + driver payouts) — replace mock PaymentSheet.
- Real Google Calendar API sync to info@streamvans.com (replace local calendar_events).
### P1
- Twilio WhatsApp Business + SMS, SendGrid email — true 2-way into admin inbox (webhooks).
- Live driver location tracking + map (native build) on the customer tracking screen.
- Right-to-work checks workflow; document expiry reminders.
### P2
- Multi-drop logistics legs; balance payment collection; refund/cancellation fee automation.
- Staff sub-roles (dispatcher/finance/customer-service) with scoped permissions.
- Admin-editable service content (CMS) to keep app ↔ website in sync.

## Next tasks
1. Integrate real Stripe Connect (needs keys) for deposits, commission and payouts.
2. Wire Google Calendar API for confirmed bookings.
3. Add Twilio/SendGrid for real WhatsApp/SMS/email into the admin inbox.

## Update — June 2026 (deploy-ready session)
- Apple App Review account: review@streamvans.com / Review123! works in ALL 3 portals (customer+driver seeded idempotently on startup via seed_review_account(); staff login also accepts it). Sample data: SV-REVIEW-0001 booking, JOB-REVIEW001 (open + £220 bid from Mike), JOB-REVIEW002 (paid/accepted, assigned to review driver), JOB-REVIEW003 (completed), BID-REVIEW004 (pending bid on JOB-DEMO0001). Docs: /app/APP_REVIEW.md.
- Deployment hardening (health check now PASS, warnings only): MONGO_URL/DB_NAME/JWT_SECRET are env-required (fail fast, no fallbacks; server.py + auth.py); STAFF creds have no hardcoded fallback (empty-safe guard in staff login); admin/demo passwords removed from client quick-fill buttons (now fill review account).
- Deploy & website sync guide: /app/DEPLOY_AND_SYNC.md (Publish → set website REACT_APP_BACKEND_URL to prod URL → run MIGRATION.md script → checklist incl. GCal redirect URI + Stripe live key swap).
- Known platform blocker: previous deploy failed at v3.InitialDeploy.MongoUserSetup (SCRAM-SHA-1) — platform-side; contact support@emergent.sh if it recurs.
- Store-readiness gap flagged by health check: no in-app account deletion (Apple 5.1.1(v)) — suggested as next feature.

## Update — June 2026 (4 features shipped, iteration_3: backend 11/11 PASS, frontend PASS after fix)
1. Account deletion (Apple 5.1.1(v)): DELETE /api/customers/me (anonymises jobs/bookings, cancels open jobs, blocked while paid job in progress) + DELETE /api/drivers/me (withdraws open bids, blocked while assigned job active). UI: DeleteAccountCard (two-step inline confirm, web-safe) on both Account tabs.
2. Stripe live-key switch panel: GET /api/admin/stripe-status (staff) → mode/keyValid/charges/payouts/accountName; Admin dashboard "Payments (Stripe)" card with TEST/LIVE badge + go-live instructions.
3. Live driver tracking: driver my-jobs "Share live location" switch (expo-location foreground watch → POST /api/jobs/{id}/location every 15s/30m; permissions contract w/ Open Settings). Customer job screen polls every 12s while en_route/loading/delivered and renders DriverMap (react-native-maps native / DriverMap.web.tsx fallback with Open live map). app.json: location permissions added. Background tracking needs native build (not Expo Go).
4. Day-before reminders: hourly asyncio loop (_reminder_loop on startup) → send_booking_reminder/send_job_reminder (SendGrid), idempotent via reminderSent atomic claim.
- BUG FIXED: infinite render loop on customer job screen (useFocusEffect on web) → single useEffect [load, tracking].
- JOB-REVIEW002 now en_route with driverLocation set — intentional, gives Apple reviewer instant live-tracking demo.
- New packages: expo-location, react-native-maps. Test files: /app/backend/tests/test_new_features.py.

## Update — June 2026 (website spec sync, iteration_4: 13/13 backend + all frontend PASS)
User uploaded full spec docx (match streamvans.com look/feel + missing MVP features). Shipped:
1. Re-theme to live site palette (sampled streamvans.com): brand #075AA5, brandBright #0277D6, success/CTA green #059669, orange #F97316, navy #12213A, bg #F8F9FA; Inter fonts (assets/fonts/Inter-*.ttf); real site logo (assets/images/logo.png) in Logo component; customer home = 3 stacked site-style CTAs (Book Now blue / Get Instant Quotes green / Post a Job bright blue).
2. In-app chat per booked job: GET/POST /api/jobs/{id}/chat (customer via job token, assigned driver via bearer), JobChat component, routes (customer)/chat/[jobId] + (driver)/chat/[jobId]; entry via customer job screen "Chat" + driver my-jobs "Chat".
3. Notifications centre: notify() helper (db.notifications + push) wired into bid/payment/status/complete/payout/verification/chat events; GET /api/notifications + POST /api/notifications/read; NotificationBell (unread badge) on both home screens; NotificationsPanel screens.
4. Driver availability toggle: PATCH /api/drivers/availability, Switch on driver home, offline hides feed.
5. Navigate buttons (maps deep link) on active driver jobs (utils/maps.ts openMaps).
6. Help & Support FAQ screens both portals (SupportContent) + Account links.
7. Emergent managed push: backend/push.py (POST /api/register-push relay + send_push), EMERGENT_PUSH_KEY=placeholder in .env (deployer injects real key — NEVER edit), _layout.tsx module-scope handler + android channel + tap handlers + weekly denied-nudge, registerForPush on login (customer email / driver id as user_id), expo-notifications plugin in app.json. PENDING FROM USER: google-services.json (Firebase) → save as frontend/google-services.json + set expo.android.googleServicesFile. Push only works on real builds after deploy (not Expo Go).
- Tests: /app/backend/tests/test_iter4_chat_notifs_push.py (13/13).

## Update — June 2026 (Saved Addresses)
- Backend: GET/POST/DELETE /api/customers/addresses (max 10, stored on customer doc as savedAddresses[]); review account seeded with Home + Office (also patched into dev DB).
- Frontend: src/components/SavedAddresses.tsx — AddressPicker chips (quick-fill) under pickup/drop-off in Post-a-Job (marketplace.tsx) and Book flow (book.tsx); SavedAddressesCard manager on customer Account tab. Verified via curl + screenshot (chips fill fields).
- STILL PENDING FROM USER: google-services.json for Android push; deployment via Publish button.

## Update — June 2026 (Firebase wired)
- User provided google-services.json (Firebase project streamvans-1, package com.emergent.streamvansplatform.yp0zdh — verified match). Saved to /app/frontend/google-services.json and wired via expo.android.googleServicesFile in app.json. Android push is now fully configured; delivery works on real builds after deploy (EMERGENT_PUSH_KEY injected by deployer). At build generation user will also be prompted for a Google service account JSON + APNs .p8 key (guides shown in build UI).

## Update — June 2026 (Driver Stats + Recurring Bookings)
1. Driver stats: GET /api/drivers/stats (bid win rate, avg response mins job-posted→bid, ratingTrend last 10 rated jobs, monthly completed+earnings last 6mo). UI: Performance/Rating trend/Monthly history sections on driver Earnings tab (bars via Views, no chart lib). Review driver seeded with 2 rated history jobs JOB-REVIEW004 (5★) / JOB-REVIEW005 (4★) in seed_review_account + patched into dev DB → 80% win rate demo.
2. Recurring bookings: POST /api/bookings/{id}/repeat {frequency: weekly|biweekly|monthly, count ≤12} (customer bearer, email must match). Clones package/addresses/slot; availability-checked per date (skips conflicts); clones linked via seriesId + recurrence{frequency,index}; status Confirmed or Awaiting Payment (pay-online clones payable individually from booking page); calendar-synced; in-app notification. UI: "Repeat this booking" card on customer booking detail (Segmented freq + Stepper count + green CTA; shows series badge on clones).
- Verified: curl (stats 80%/trend/monthly; repeat created 2 weekly clones SV-20260904-*; invalid freq 400) + UI screenshots (stats dashboard, repeat card on clone showing "repeat #2").

## Update — June 2026 (App-wide auto-refresh)
- New hook src/hooks/use-polling.ts (usePolling(fn, ms)): fires on focus + every ms while screen focused AND app foregrounded; fn kept in ref (loop-safe on web).
- Applied: customer orders (12s), driver feed (12s), driver my-jobs (12s), driver my-bids (15s), admin dashboard/bookings/jobs (15s), admin drivers/finance (20s), NotificationBell (15s). Customer job detail: always polls (15s, 8s during live tracking). Chat already 4s.
- E2E verified: posted job via API while driver feed open → appeared automatically in ~15s without interaction (test job cleaned up after).

## Update — June 2026 (Automatic website sync)
- Found live drift: streamvans.com/api/config had a new "Half Day (up to 4 hours)" slot + `mileLabel` fields the app lacked.
- New backend/website_sync.py: pulls {WEBSITE_URL|PUBLIC_BASE_URL}/api/config every WEBSITE_SYNC_INTERVAL_SEC (300) via httpx, validates, diffs, applies in-place to pricing tables (pricing.apply_website_config / current_config), caches in db.settings key `website_sync` (restored on startup). Website down ⇒ keeps last-known config, status=error.
- Endpoints: GET /api/admin/website-sync (status/diff), POST /api/admin/website-sync/run (force). /api/config now serves synced tables + websiteSyncedAt.
- UI: src/components/WebsiteSyncCard.tsx on Admin dashboard (IN SYNC / UNREACHABLE badge, last synced, interval, counts, last changes, "Sync now"). book.tsx uses pkg.mileLabel.
- Verified: cache restore log, quote with synced tables, availability/check accepts Half Day slot, UI badge + Sync now; pytest 78/78 pass.

## Update — June 2026 (Expo SDK 54 → 57 upgrade)
- expo 57.0.28 / RN 0.86.3 / react 19.2.3 via `yarn expo install expo@^57` + `--fix`. expo-doctor 20/20, tsc clean.
- @expo/vector-icons removed → `@react-native-vector-icons/ionicons` (34 files, default import; fonts load via expo-font automatically). Deleted src/hooks/use-icon-fonts.ts and its _layout usage.
- app.json: removed newArchEnabled + android.edgeToEdgeEnabled (mandatory in SDK 56+).
- SDK breaking fixes: expo-notifications handler now returns shouldShowBanner/shouldShowList; StyleSheet.absoluteFillObject (removed in RN 0.86) replaced in Sheet.tsx.
- expo-constants kept as explicit dep (required peer of expo-router).
- DISCOVERED (pending): live website has a full courier/parcel module (/api/courier/* ~120 endpoints: batches, manifest import, barcode scanning, rounds, driver deliver/fail POD, tracking) that this backend lacks. User wants parity "especially courier operation and scanning system".

## Update — June 2026 (Push re-verified on SDK 57)
- Emergent managed push already fully wired (push.py relay + send_push in notify(), registerForPush on login/app open, _layout handlers, expo-notifications plugin, google-services.json). Playbook re-check: added billing-refusal handling (insufficient_credits / integration_disabled / daily_limit_reached → log + no retry) and idempotency_key_in_progress retry (3×3s) to send_push. Local relay returns 500 "key missing" by design (placeholder key; deployer injects real key).
