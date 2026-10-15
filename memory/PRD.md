## SESSION 5b — Google Play Photo & Video Permissions compliance (June 2026)

- `app.json`: `READ_MEDIA_IMAGES` removed from `android.permissions`; `android.blockedPermissions` = READ_MEDIA_IMAGES,
  READ_MEDIA_VIDEO, READ_MEDIA_VISUAL_USER_SELECTED (→ `tools:node="remove"` in the generated manifest, so the merge strips
  them even if a library adds them); `expo-image-picker` plugin `microphonePermission:false` + `expo-camera`
  `recordAudioAndroid:false` (RECORD_AUDIO also removed — app never records audio/video). **versionCode 2 · version 1.0.1 ·
  ios.buildNumber 2**. Verified via `npx expo config --type introspect`: only INTERNET, SYSTEM_ALERT_WINDOW, VIBRATE,
  READ/WRITE_EXTERNAL_STORAGE (maxSdk 32, from expo-image-picker — not in the policy), CAMERA, COARSE/FINE_LOCATION remain.
  No dependency manifest/plugin declares READ_MEDIA_* (scanned node_modules).
- `src/utils/pickImage.ts`: no more `requestMediaLibraryPermissionsAsync` — `launchImageLibraryAsync` IS the Android Photo
  Picker (PickVisualMedia) / iOS PHPicker, permission-free. Camera permission still asked on tap only.
- New shared `src/components/PhotoAttach.tsx` (Camera tile native-only + Library tile + thumbnails/remove) used by PodSheet
  (POD), depot `ReportProblemSheet` (NEW optional photo → `/depot/exceptions` + receive-with-exception `photo`), admin parcel
  incident sheet (NEW optional photo → `/courier/parcels/{id}/incident`). Backend `depot_staff.py`: `_exception()` stores the
  photo via `courier._store_data_url` → `receipt.exception.photoId`, `courier_incidents.photo`; staff-only via `/api/files`
  (depot staff/anon → 403). Admin receiving log (`ReceiptRow photoToken`) + admin parcel Incidents show thumbnails.
- `frontend/scripts/check_aab_permissions.py <file.aab|apk>` — scans the merged manifest inside a built artifact for the
  blocked permissions (no SDK needed). AAB itself must be produced via Emergent **Publish → Android build** (cannot build here).
- Tests: backend `test_depot_staff.py` + `test_iter9_refactor_regression.py` 90/90; testing_agent iteration_10 frontend
  flows (depot report±receive w/ photo, admin log thumbnails, admin incident w/ photo, customer job photo, driver docs) all PASS.

---

## SESSION 5 UPDATE — Backend split into routers + boxShadow migration (June 2026)

- `server.py` (3,656 lines) → thin entry point (~90 lines: app, router mounting, bind() calls, CORS, startup/shutdown).
  Shared config / Mongo client / pydantic models / auth deps / helpers → `backend/core.py` (no routes).
  Endpoints → `backend/routes/{public,gcalendar,bookings,payments,drivers,uploads,jobs,customers,admin}.py`
  (each `from core import *`, `router = APIRouter(prefix="/api")`). Seeds, demo tagging, verification backfill,
  reminder loop → `backend/seeds.py`. courier.py / depot_staff.py / push.py / messaging.py unchanged.
  Verified route table identical pre/post (194 path+method pairs, no shadowing); testing_agent 57/57 regression PASS
  (`tests/test_iter9_refactor_regression.py` — re-run after any server change). `server.db` / `server.now_iso` /
  `server._send_day_before_reminders` re-exported for in-process tests.
- Known pytest drift (not regressions): 3 tests in test_streamvans_api / test_new_features use the real admin login
  which hides demo rows; test_create_booking_success uses a fixed 2026-09-05 slot already occupied in the dev DB.
- Frontend: `src/theme/theme.ts` `shadow.{card,soft,lifted}` now use CSS `boxShadow` strings (RN 0.76+/web) instead of
  deprecated shadow*/elevation props; removed unsupported `backgroundColor` from expo-status-bar in `_layout.tsx` → `tsc` clean.

---

## SESSION 4 UPDATE — Parcel Receiving Staff role (June 2026)

New restricted role for warehouse staff who scan incoming parcels and record receipt at ONE assigned depot.
- Backend `backend/depot_staff.py` (mounted from server.py; bind(db, require_staff, staff_scope)). Collections
  `depot_staff` (admin-created accounts, bcrypt, status active|disabled, depotId, audit[]) and `courier_receipts`
  (one row per scan: result received|already_received|unknown|other_depot|exception, status received|voided|exception,
  staffId/staffName/depotId/at/localDate (Europe/London depot-local date), sortingBay, exception, clientRef, corrections[]).
- JWT role `depot_staff` accepted ONLY by `require_depot_staff` (live DB status check → disable = immediate lockout);
  `require_staff`/driver/customer deps reject it (401/403) so money, drivers, bids, customers, routes, other depots are
  blocked at the API, not just hidden.
- Endpoints: POST /api/depot/login · GET /depot/me · GET /depot/home · GET /depot/lookup?barcode · POST /depot/receive
  {barcode, clientRef?, exception?} · POST /depot/receive/sync {scans[]} (idempotent via clientRef) · POST /depot/exceptions
  · GET /depot/received?date. Receiving sets parcel status expected→received ONLY (never delivered/jobs/payouts);
  exceptions (damaged/unreadable_label/discrepancy) create an open courier_incident (source=receiving) for admins.
  Unknown / other-depot barcodes → exception rows, never a parcel record. Duplicate scans → "Already received" + original time.
- Admin (require_staff): GET/POST /api/admin/depot-staff, PATCH /admin/depot-staff/{id} (name/depot/status/password, audited),
  GET /admin/receiving?date&depotId (per-depot summary + log), POST /admin/receiving/{id}/void {reason} (audit kept, parcel → expected).
- Frontend: route group `app/(depot)/` — tabs Scan (index: name/depot/date, big Scan & Receive, by-me vs depot-total KPIs,
  result cards ready/done/issue/queued, recent activity, report-problem sheet), Received Today (counts, queued-offline section
  + Sync now, filters All/By me/Exceptions), Account (read-only depot/role, sign out). Staff sign-in screen now has a
  segmented Admin / Parcel receiving mode. Admin → More → "Depot receiving staff" (`(admin)/depot-staff.tsx`): accounts +
  receiving log with void. Offline queue `src/utils/offlineReceipts.ts` (AsyncStorage, clientRef idempotency).
- Seed: depot@streamvans.com / Depot123! (Jamie Patel, Dundee Hub) + review@streamvans.com; demo manifest BT-REVIEW002
  with expected parcels NLP200001–05 (reset to expected on restart).
- Tests: `backend/tests/test_depot_staff.py` (30/30) — all §8 acceptance checks.

---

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
Insurance: GIT £20,000 (removals), Cargo £15,000/load, Public Liability £5m, Employers' Liability £10m.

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

## Update — June 2026 (Bug: "hidden/deleted on website still shows in app")
Root cause: app DB ≠ website DB (separate backends until unified) + seeded demo/Apple-review rows visible to everyone + static content constants.
Fixes:
1. Demo scoping: seeded rows tagged demo=True (startup _tag_demo_rows, idempotent; also tags new jobs/bookings/bids created by demo/review logins). staff_scope()/driver_scope() hide demo rows from real staff & drivers across /jobs/available, /admin/jobs, /admin/drivers, /bookings, /admin/payouts, /admin/refunds, /admin/disputes, /admin/reporting. Review/demo logins still see everything (Apple review intact). Expired demo open-job dates auto-roll forward.
2. Website content sync (website_sync.sync_content): finds the site's JS bundle from index.html (hash-named → only re-downloads on change), extracts services/areas/FAQs literals (js_literal_to_json), reads CMS hidden flags from /api/site-content, caches in settings `website_content`; GET /api/content. Frontend hook src/hooks/use-site-content.ts → customer home services + Help & Support FAQs (grouped General + per service) now come from streamvans.com. Sync card shows services/FAQs/areas counts.
Still true: live jobs/bookings/drivers only match the website once both run on ONE backend (Publish + point website, or adopt website backend).

## Update — June 2026 (v2.0 spec Phase 1 batch A: courier ops + §13 navigation)
User supplied the "Mobile App Integration and Operations System Upgrade v2.0" spec; approved Phase 1 scope + order; "just mirror the website". Shipped:
- **Navigation (§13)**: Customer = Home | Book | Track | Bookings | Messages | Account (marketplace now hidden route from Home CTA). Driver = Dashboard | Jobs | My Routes | Scan | Earnings | Profile (bids/my-jobs hidden, reached from dashboard). Admin = Overview | Jobs | Parcels | Routes | Drivers | Alerts(badge) | More (bookings/finance/courier settings under More). Files moved: (driver)/index→jobs.tsx (+new dashboard index), (admin)/more→finance.tsx (+new More menu), (admin)/courier→parcels.tsx.
- **Courier Settings** (`/api/courier/settings`, partners PATCH/DELETE, depots & areas CRUD) + setup checklist; `POST /courier/batches` is GATED on partner+depot+area (website message) and requires a real partner. Build-routes groups by delivery-area zone (postcode prefix match) and leaves no-postcode parcels unallocated (`skippedNoAddress`).
- **Dispatch board** `GET /courier/dispatch?date=` (awaiting/assigned/active/done, late flag, uncovered, available drivers); assign/reassign with `reason` → audit event + push to new & previous driver; verified-only. `GET /courier/rounds/{id}/events`.
- **Driver**: `POST /courier/driver/rounds/{id}/scan` (pre-departure load scan: loaded|duplicate|not_in_round|done, loadedCount on round), `GET /courier/driver/scan-lookup?barcode=` (Scan tab: finds parcel across my routes + allowed actions). Screens: dashboard, scan.tsx, route load-scan step.
- **Incidents**: `POST /courier/parcels/{id}/incident` (damaged|missing|other → courier_incidents + status), `GET /courier/incidents`, `POST /courier/incidents/{id}/resolve`. Parcel detail returns events+incidents+trackingToken. PATCH parcel audited; `email` field (CSV alias) → recipient emails on out_for_delivery/delivered/failed via SendGrid (best-effort, tracking link).
- **Alerts**: `GET /api/admin/alerts` (persisted db.alerts price-change alerts from website_sync + pending drivers, disputes, payouts/refunds due, parcel exceptions, late/uncovered rounds, open incidents), `POST /admin/alerts/{id|all}/read`. Tab badge polls every 30s.
- **Customer**: Track tab (barcode/token entry, recent codes) + public `/track/[token]` deep link via TrackingView; Messages tab (job chats + support channels); DriverReviewsSheet on bid cards (tap rating → distribution + recent reviews).
- Admin screens added: courier/round/[id] (assign, stops, add-by-scan, remove, audit), courier/parcel/[id] (POD w/ signature+photos, edit, incident, reattempt/return, share tracking link), courier/settings. Overview has "Courier today" KPIs.
- Test: `backend/tests/test_courier_e2e.py` (full admin→driver→tracking→returns flow) PASS.

## Update — June 2026 (Phase 1 batch B — iteration_7 all PASS)
- **Job reactivation (§5)**: `GET /admin/jobs/{id}/reactivation-check` (eligible = cancelled/paused/withdrawn or expired-open; blockers: assigned driver, refund due, open dispute; warnings: past date, prior payment, no email) + `POST /admin/jobs/{id}/reactivate {date, note, customerAuthorised}` → status open, new date, accepted bid/payment cleared, old bids declined ("job reactivated"), `reactivations[]` history, push+in-app "Job Reactivated: Available Now" to eligible verified online drivers (deep link `/(driver)/job/{id}`; job screen shows current status if no longer open), customer notified. `/admin/jobs` adds `expired`; `_job_public` adds `reactivated`. UI: ReactivateJobSheet from Admin → Jobs "Reactivate"; "Reactivated"/"Expired" badges (admin + driver feed).
- **Driver shifts**: `GET /drivers/shift`, `POST /drivers/shift/check-in|check-out` (db.shifts, idempotent, minutes), `GET /admin/shifts?date` (on/finished/absent per verified driver, routes count, uncovered). UI: check-in card on Driver Dashboard; Routes dispatch board "Drivers on shift" KPI + attendance roster.
- **Offline scan queue (lite)**: `src/utils/offlineScans.ts` — load scans queue in AsyncStorage on network failure (deduped per round+barcode), replay on route load / "Sync N offline scan(s)" button; server idempotent (duplicate). `api()` errors now carry `.status` to tell server rejections from network loss. Verified via Playwright route-abort.
- **Web fix**: `src/utils/confirm.ts` (window.confirm on web, Alert.alert native) used for all destructive admin confirms.
- Tab bars: fontSize 10 / no item padding so 6–7 labels fit. Demo route RND-REVIEW001 reset to `driver_accepted` (shows load-scan → start flow for App Review).
- Tests: `backend/tests/test_reactivation_shifts.py`, `test_courier_e2e.py`, `test_iter6_extras.py` all PASS; iteration_6/7 reports.
Phase 1 remaining: none from the approved list. Phase 2 (not started): staff MFA, advanced claims, business customer dashboards.
DROPPED BY USER (do not suggest or build): driver pay reconciliation, partner invoicing/margins engine, route optimisation.

## Update — June 2026 (Price Change Alerts — complete)
- `website_sync.on_price_change` hook → `server.price_change_fanout(alert)`: push to every staff account (`staff:<email>` push ids — staff devices now register for push in AuthContext; `db.staff_logins` tracks who has signed in) + SMS/WhatsApp to the admin phone via Twilio (`kind=admin_price_change`, logged in Admin → Messages). Alert `url` is `/(admin)/alerts` (push tap deep-links there).
- Settings: `GET/PUT /api/admin/alert-settings` (db.settings key `alert_prefs`: phone, channel auto|sms|whatsapp, smsEnabled, pushEnabled; `ADMIN_ALERT_PHONE` env = default phone), `POST /api/admin/alert-settings/test` sends a sample alert through the configured channels. `/admin/website-sync` now returns `unreadPriceAlerts`.
- UI: `PriceChangeBanner` on Admin Overview (amber, "Website pricing changed · N unread · Review" → Alerts tab; hidden when none unread); `PriceAlertSettingsCard` at the bottom of Admin → Alerts (push/SMS toggles, admin mobile, channel segmented, Save, Send test alert). Alerts screen now uses KeyboardAwareScrollView.
- ADMIN PHONE NOT YET SET (user did not supply one) — enter it in Admin → Alerts → Alert delivery. Push delivery only works on real builds after Publish (placeholder push key locally → "push unavailable until deployed").
- Tests: `backend/tests/test_price_alerts.py` (3/3: settings round-trip + validation, unread count, in-process sync diff → alert + hook). Full suite 102/105; the 3 failures are pre-existing test drift (tests use the real admin login, which no longer sees demo drivers/jobs since demo scoping) — not regressions.
