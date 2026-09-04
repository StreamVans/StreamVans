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
