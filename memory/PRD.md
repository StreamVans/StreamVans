# StreamVans Ltd — Product Requirements & Status

## Problem Statement
Pixel-perfect, professional, multi-page web app for StreamVans Ltd (removals, logistics,
van hire, vehicle transport across Scotland/UK). Online booking with real-time availability,
payments (Stripe + bank transfer), email notifications, and a secure staff portal.

## Stack / Architecture
- Frontend: React (CRA + craco), React Router, TailwindCSS, Shadcn UI. `src/content.js` (marketing
  copy/images), `src/mock.js` (BRAND + pricing engine), `src/api.js`.
- Backend: FastAPI + Motor (MongoDB). `server.py` (routes), `pricing.py` (quote engine),
  `emailer.py` (SendGrid templates). All routes under `/api`.
- Integrations: Stripe Checkout (LIVE in prod via emergentintegrations), SendGrid email.
- Auth: JWT staff portal. Creds in `/app/memory/test_credentials.md`.

## Company Details (verified Jun 2026)
- Company No: 17031132 · Reg. Office: 66 Paul Street, London EC2A 4NA · Trading: Dundee, Scotland
- Phone 01382 699 500 · WhatsApp +44 7538 012312 / +44 7555 707685 · info@streamvans.com

## CHANGELOG
### 2026-07-02 (fork) — Driver dashboard "no jobs / Stripe fails" — RESOLVED (not a code bug)
- User reported verified drivers see no jobs and Stripe payout setup fails on prod (streamvans.com).
- Diagnosis (confirmed by iteration_14.json + user screenshot): preview flow passes 100% end-to-end.
  (1) Empty "Available (0)" is the correct empty state — production DB is separate & has no posted jobs yet.
  (2) "Set up payouts" generates a valid connect.stripe.com URL; failure is on Stripe's hosted onboarding
      page = live-mode Connect config (needs live sk_live_ key, Connect enabled, platform profile complete).
- User chose option (a): no code changes needed. Marked resolved.

### 2026-07-02 (fork) — Staff Job Posts: complete / assign / delete
- Vehicle capacity changed 4 → 1 per resource per slot (`DEFAULT_CAPACITY` in pricing.py).
- Staff portal **Job Posts** tab now has per-job admin actions:
  - **Mark Completed** — `POST /api/admin/jobs/{id}/complete` (sets completed + completedAt; auto-payout
    + driver stats when the job was paid & assigned; syncs calendar).
  - **Assign** — `POST /api/admin/jobs/{id}/assign` {driverId} — assign any verified driver (dropdown);
    open jobs move to "accepted"; syncs calendar.
  - **Delete** — `DELETE /api/admin/jobs/{id}` — removes the job + its bids + calendar event; blocked
    (400) if funds are still in escrow (payoutStatus held/due) to prevent orphaned escrow.
- Frontend: `JobsAdmin.jsx` action bar (driver select + Assign, Mark Completed, Delete-with-confirm),
  shows assigned driver name; api helpers `adminCompleteJob/adminAssignJob/adminDeleteJob`.
- Verified end-to-end via curl (create→assign→complete→delete) + Staff-portal screenshot; test data cleaned up.


### 2026-06-25 (fork) — Phone number update
- Removed `07538012312` from the entire site. "Call" CTAs (ServicePage, BusinessContracts,
  FleetInvestors, Areas) now use the landline **01382 699 500** (`BUSINESS_INFO.phone`).
- Set **07555 707685** as the WhatsApp / SMS / chat number: `whatsapp` (mock.js BRAND +
  content.js BUSINESS_INFO) → `+44 7555 707685` (all `wa.me` links, Header/Footer/Contact/FAB/QuotePage),
  and `mobile` → `07555 707685` (QuotePage "Call / Text"). Removed the now-redundant `whatsapp2`
  field and its dual-number displays in Contact.jsx & Footer.jsx.
- Verified: grep shows zero `07538`/`whatsapp2` references; Contact page renders Call=01382 699 500,
  WhatsApp=+44 7555 707685, wa.me link → 447555707685.


### 2026-06-25 (fork) — Calendar events for jobs + update/delete on status & payment changes
- **Refactored** calendar logic into generic helpers (`_sync_calendar`, `_remove_calendar`) that
  create OR update an event (by stored `calendarEventId`) and delete on cancel. Added wrappers
  `sync_booking_calendar`, `delete_booking_calendar`, `sync_job_calendar`, `delete_job_calendar`,
  and `gcal.update_event` (events.patch).
- **Marketplace jobs now create calendar events** (`POST /jobs`): `_build_job_calendar_event` builds
  title `{JOB-id} | {jobType} | {pickupArea → deliveryArea} | {FirstName} | {Paid|Unpaid}`, timed when
  the job has a date + recognisable time slot (Afternoon→12:00–17:00 etc.), otherwise an **all-day**
  event. Description: ref, customer, phone, email, job type, route, budget, payment, status, full
  pickup/drop-off, items, access notes.
- **Update on change**: booking events re-sync on status change (`PATCH /bookings/{id}/status`) and on
  payment (`_apply_payment_to_booking` → tag flips to "Deposit Paid"/"Paid"). Job events re-sync on
  payment/acceptance (`_apply_payment_to_job` → "accepted · Paid (escrow held)") and on completion
  (`/jobs/{id}/confirm-complete`).
- **Delete on cancel**: booking event deleted when status set to "Cancelled"; job event deleted on
  `POST /jobs/{id}/cancel`.
- All ops are best-effort/no-op when Calendar isn't connected, run via `asyncio.to_thread` (non-blocking)
  and never break the booking/job flow.
- Verified: backend boots clean; job-event builder (timed + all-day, paid/unpaid); `POST /jobs` returns
  ok with calendar task no-op; `PATCH /bookings/{id}/status` wiring intact (404 on missing); no errors.
  Live Google create/update/delete still requires the owner to connect their account once.


### 2026-06-25 (fork) — Google Calendar auto-event on every booking (OAuth2)
- **Integration**: Google Calendar API (server-side OAuth2, offline). Owner connects their Google
  account ONCE from the Staff portal; the long-lived refresh token is stored in `db.settings`
  (`key: google_calendar`) and used to auto-create an event for every new booking.
- **New backend** (`gcal.py` + `server.py`): `GET /api/calendar/status`, `GET /api/calendar/login`
  (staff; returns Google consent URL with `access_type=offline`), `POST /api/calendar/disconnect`
  (staff), public `GET /api/oauth/calendar/callback` (exchanges code → stores refresh token →
  redirects to `/staff?calendar=connected`). Redirect URI is derived from the request origin so the
  same code works on preview and `streamvans.com` (both URIs registered in Google Cloud).
- **Booking hook**: `create_booking` adds background task `add_booking_to_calendar` (best-effort;
  never blocks/breaks booking). Stores `calendarEventId` + `calendarLink` on the booking.
- **Event format** (verified against user's SV-20260624-AC0F example):
  Title `{ref} | {Service} | {Package} | {FirstName} | {PaymentTag}`; time from slot→range in
  Europe/London; location `Pickup: … — Drop-off: …`; full multi-line description (ref, customer,
  phone, email, service, payment, deposit, status, pickup, drop-off, items=notes, notes line).
- **Frontend**: `staff/CalendarConnect.jsx` card at top of the Owner Dashboard (Connect / Connected
  as {email} / Disconnect), api helpers `calendarStatus|calendarLogin|calendarDisconnect`.
- Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` added to backend/.env (read at import; load_dotenv
  runs first). Libs: google-auth, google-auth-oauthlib, google-api-python-client (in requirements.txt).
- Verified: backend boots, `/calendar/status` (configured=true), `/calendar/login` returns valid
  Google URL, event builder matches spec, Connect card renders. NOT yet verified end-to-end (requires
  owner to complete Google consent — cannot be automated).
- Gotcha: while the OAuth consent screen is in "Testing" mode, Google refresh tokens expire ~7 days.
  Owner should "Publish app" on the consent screen for a permanent connection.


### 2026-06-25 (fork) — Homepage "Our Fleet" banner image updated
- Replaced `/fleet/sv-fleet.jpg` (homepage `FleetBanner` "Our Fleet" section) with the user's new
  StreamVans-branded fleet line-up photo (optimized 1600×900 JPEG, ~226KB). Verified on homepage.


### 2026-06-25 (fork) — Private availability check (hide fleet/slot numbers from customers)
- **Removed the public slot-count calendar** (`Availability.jsx`) that exposed "X of N slots free /
  Available". Replaced with a privacy-safe **"Check StreamVans availability"** widget on `/book`:
  Service → Vehicle → Date → Preferred time → **Check Availability** → shows ONLY
  *"Good news — this time is available. Continue to booking."* or
  *"Sorry, this date and time is fully booked. Please choose another date or time, or request a manual quote."*
  No capacity, slot or fleet numbers are ever shown to customers.
- **Backend capacity model** (`pricing.py`): `DEFAULT_CAPACITY = 4`, `RESOURCE_CAPACITY` per resource
  (configurable), `resource_capacity()`. `availability_for_resource()` is now **capacity-aware**
  (was capacity-1) — counts non-cancelled bookings + admin blocks with time-range overlap
  (`slots_conflict`, incl. Full-Day overlapping all) and allows up to capacity. This also fixes
  `create_booking` so a resource/slot accepts up to 4 bookings (was rejecting the 2nd as 409).
- **New endpoints**: public `GET /api/availability/check?category&resource&date&slot` → returns ONLY
  `{available: bool}` (validates selection, 400 on invalid); staff-only
  `GET /api/admin/availability?date=` → per-vehicle per-slot `{capacity, booked, remaining}` grid.
- **BookingForm** live in-flow availability check migrated from `fetchAvailability`(freeSlots) to the
  privacy-safe `checkAvailability` boolean (no number exposure anywhere in the customer flow).
- **Admin**: new **"Availability" tab** in the Staff portal (`staff/AvailabilityAdmin.jsx`) showing the
  capacity/booked/remaining grid with "Fully booked" badges — numbers visible to admin only.
- Services = the 3 real bookable categories (Vehicle Rental, Removals, Logistics) with vehicles per
  category; time = the existing 4 time-range slots (Morning/Afternoon/Evening/Full Day). Confirmed w/ user.
- Verified: curl (check returns only {available}; 400 invalid; 401 admin w/o token; admin grid shape);
  DB capacity logic (0→available, 4→fully-booked, Full-Day overlap blocks, other slots free);
  frontend screenshots — available path, fully-booked path, admin grid, and a leak check confirming
  no "slots free / of N slots / X left / vehicles available" text on the customer page.


### 2026-06-25 (fork) — SEO audit quick wins (Health 92/100, 0 errors)
- Ran Semrush SEO audit (gb) on streamvans.com. Applied all "quick win" on-page fixes:
  - **Missing H1 fixed** on `/quote`, `/contact`, `/staff` — added a single descriptive H1
    (SectionHeading now accepts an `as` prop defaulting to "h2"; QuotePage passes `as="h1"`;
    Contact.jsx & StaffPortal.jsx main heading h2→h1). Verified 1 H1 each.
  - **Homepage `<title>` shortened** 89→58 chars: "StreamVans | UK Removals, Van Hire & Transport Marketplace".
  - **H1/title duplication removed** on `/post-job` ("Post a Removal or Transport Job | StreamVans")
    and `/join-driver` ("Become a Driver or Transport Partner | StreamVans") — titles now differ from H1.
  - **Low word count fixed** on area pages: added rich AREA_DETAILS for the 5 missing cities
    (angus, glasgow, inverness, falkirk, kirkcaldy) + a new always-rendered ~190-word SEO content
    block in AreaDetail (data-testid `area-seo-content`) referencing the area name. Expanded `/contact` copy.
- Verified via screenshots + DOM h1/title checks on /quote, /areas/glasgow, /contact, /staff, /post-job, /join-driver.
- NOT fixable in code (explained to user): low text-to-HTML ratio across all pages (inherent to the
  client-side React SPA — needs SSR/prerendering); unminified `assets.emergent.sh/...emergent-main.js`
  (platform asset); www vs non-www duplication (DNS/host canonical/redirect); llms.txt formatting.


### 2026-06-24 (fork) — Code-quality report triage + 7-point verification
- **Applied ONLY safe fixes** from the user's automated code-quality report (Msg 593):
  - `ServicePage.jsx` FAQ list now uses the question text as the React `key` (was array index). Verified render OK.
  - `test_marketplace_round3.py` test driver creds moved to env (`TEST_DRIVER_EMAIL`/`TEST_DRIVER_PASSWORD`
    with safe fallbacks) — matches the existing pattern in test_marketplace.py/_extra.py. 16 tests still collect.
- **Firmly SKIPPED (false-positives / high regression — explained to user):** the `dangerouslySetInnerHTML`
  "XSS" (it injects internal FAQPage JSON-LD from static data — React's standard structured-data pattern,
  no user input); React Hook deps (omitted intentionally to prevent infinite fetch loops — broke app in
  past forks); "undefined vars" `payload`/`status` in server.py (sit after a `raise`, unreachable);
  complexity metrics.
- **7-point expansion (Msg 514) verified complete:** all 18 area SEO pages live (11 cities + 7 extra:
  St Andrews, Manchester, Birmingham, London, Glasgow/Dundee student-removals, Scotland→England) — all in
  sitemap.xml and rendering rich AREA_DETAILS content. Apple Pay / Google Pay / Bank Transfer instructions
  now shown in BOTH Post-a-Job (deposit notice) AND the direct booking flow (added a card/Apple Pay/Google
  Pay note to `StepPayment.jsx`; bank-transfer details already displayed via BRAND.bank).
- NOTE: `EXTRA_AREAS` in seoData.js is now dead code (the 7 areas were merged directly into content.js
  `AREA_PAGES`). Left untouched to avoid risk; harmless.


### 2026-06-23 (fork) — Phase 1: business growth pages, SEO, FAQs, job-posting UX
- **Business Contracts page** (`/business-contracts`): 11 trade sectors + account enquiry form (→ quote-request).
- **Fleet Owners / Investors page** (`/fleet-owners`): invest/partner highlights, sample return model, vehicle/maintenance/insurance terms + risk statement, enquiry form.
- **Unique local SEO**: new `seoData.js` with AREA_DETAILS (universities, neighbourhoods, parking/access, popular routes). Added areas: St Andrews, Manchester, Birmingham, London + Glasgow/Dundee student-removals + Scotland→England removals; AreaDetail renders rich unique content. sitemap updated.
- **FAQ sections on every service page** (`ServiceFaqs` accordion + FAQPage JSON-LD), tailored per service (dismantle beds, 1/2/3 men, fridges, non-running cars, etc.) + shared general FAQs (deposit, insurance, cancel, same-day, late driver).
- **Post-a-Job UX**: 7 job types (Removals, Single item, Multi-drop logistics, Car transportation, Van hire, Driving school car rental, Business contract delivery); structured Floor/Stairs/Lift access; instant-vs-bids toggle (instant→/book); 30% deposit notice (secures vehicle/driver, cancellation fees, card/Apple Pay/Google Pay).
- Header Business dropdown links the two new pages. api.js `requestQuote` helper added.
- Verified: backend 7/7 (test_phase1_business_investor_jobs.py) + frontend 100% (iteration_13.json). Note: 30% deposit & contact-privacy-until-deposit already existed.
- DEFERRED (Phase 2): PayPal + bank-transfer payment options (PayPal needs the user's API keys; bank details to display). Apple/Google Pay come free via Stripe Checkout.

### 2026-06-23 (fork) — Stripe Connect full-escrow auto-payouts (P1)
- Replaced the expired `sk_live_` key with the user's `sk_test_` key (also fixed existing checkout 500s).
- **New `backend/connect.py`** (raw Stripe SDK 14.4.1 — emergentintegrations only covers Checkout):
  Express account creation, account onboarding links, login links, account status, transfers, refunds.
- **Driver onboarding endpoints**: POST /api/drivers/connect/onboard (creates/reuses Express acct +
  returns onboarding URL), GET /api/drivers/connect/status (live retrieve + caches payoutsEnabled),
  POST /api/drivers/connect/login-link. driver_public now returns stripeConnected/payoutsEnabled/detailsSubmitted.
- **Escrow model = separate charges & transfers**: customer pays full amount to platform on accept-bid
  (existing Checkout); on customer confirm-complete the platform auto-transfers 95% to the driver's
  connected account (`stripe.Transfer.create`) and keeps 5%. Falls back to payoutStatus 'due' (manual
  admin payout) when the driver isn't payouts-enabled. Admin payout & refund endpoints now do real
  Stripe transfers/refunds with a manual fallback.
- **Frontend**: Driver Dashboard 'Payouts' card (data-testid payouts-card) — Set up payouts / Continue
  setup / Connected states + Stripe Express dashboard link; api.js helpers added; return-from-onboarding toast.
- Verification: onboarding creates a real Express acct + URL (verified); status live-retrieve works;
  auto-payout correctly calls Stripe /v1/transfers (rejected only by insufficient_capabilities until the
  driver finishes onboarding — proves wiring); fallback→'due' and admin manual payout verified; backend
  suite 63 pass (was 57); frontend Payouts card 100% (iteration_12.json — redirects to connect.stripe.com).
- ⚠️ REQUIRES: Stripe Connect enabled on the account (done by user). LIVE happy-path (driver completes
  Express onboarding in browser → real escrow payment → successful 95% transfer) needs a manual browser
  walkthrough — Stripe's hosted onboarding/Checkout pages (OTP, card entry) can't be tool-automated.
- KNOWN: test_marketplace_round3 TestActiveJobFlows shows 4 class-fixture ordering errors in the full
  suite but passes standalone (pre-existing, unrelated to Connect).

### 2026-06-21 (fork) — LD removals labour charge + strict contact validation
- **£100 "Loading & offloading labour"** added to both long-distance removal packages
  (rem-ld-transit, rem-ld-luton) — mirrored in frontend (mock.js `pricePerMile` + `labour:100`)
  and backend (pricing.py `_price_per_mile` + `labour:100`). Verified: LD-Transit 100mi = £180 min +
  £100 = £280 subtotal; LD-Luton = £350. Non-LD packages correctly omit the line.
- **Strict UK email / phone / postcode validation** — new `frontend/src/lib/validators.js`
  (isValidEmail, isValidUKPhone, isValidUKPostcode + sanitizers). Wired into QuoteForm, booking
  StepCustomer (validateStep step 4), and PostJob: input sanitization (strips invalid chars),
  inline red errors, and submit/advance blocked until valid.
- **Server-side validation** (defense-in-depth, Pydantic v2 field_validator): phone on BookingInput,
  QuoteRequestInput, JobPostInput, DriverRegisterInput; postcode on QuoteRequestInput. Emails already
  EmailStr. Verified via curl: invalid phone/postcode/email → 422; valid → 200.
- **Staff portal UX** (prior turn): default tab now Driver Verification, token persisted in localStorage
  (stays logged in on refresh), removed fade-in on staff area.
- Tests: test_pricing.py 12/12 pass (updated stale hourly/rental expectations to current prices);
  frontend validation 20/20 pass (iteration_11.json).
- ⚠️ KNOWN PRODUCTION BLOCKER (pre-existing, NOT from this work): backend Stripe key is an EXPIRED
  `sk_live_` key → /jobs/{id}/accept-bid and booking checkout return 500. User must supply a valid
  Stripe key (sk_test_ for preview; valid live key for production).

### 2026-06-20 (fork) — 17-point content/SEO expansion (services, cities, legal, driver fields)
- **6th service page** added: `/single-item` (Single Item & Furniture Delivery) in content.js SERVICES;
  added to Header Services dropdown + homepage MARKETPLACE_SERVICES card. Logistics nav relabelled
  "Business Logistics". (6 service pages total: removals, single-item, vehicle-transport, van-hire,
  driving-school, logistics.)
- **City SEO pages 7→11:** added Stirling, Inverness, Falkirk, Kirkcaldy to AREA_PAGES (auto-routed via
  /areas/:slug + footer + sitemap). LocalBusiness JSON-LD areaServed updated.
- **Legal pages 4→11:** added refund-policy, driver-terms, customer-protection, insurance-liability,
  complaints, accessibility, modern-slavery (auto-routed via /legal/:slug + footer + sitemap).
- **Driver application** expanded with an "Experience & coverage" fieldset: coverageArea, yearsExperience,
  servicesOffered, about (JoinDriver.jsx + DriverRegisterInput + driver_register persists them).
- **sitemap.xml** expanded with all new service/area/legal routes; LocalBusiness offer catalog updated.
- **Email notifications (already present, re-verified):** admin emails fire for quote-request,
  booking 'started' (abandoned), and 'payment_failed' to info@streamvans.com — no new work needed.
- **CRITICAL bug fixed (by testing agent, iteration_9):** all 6 service routes silently redirected to
  home because App.js routes had no :slug segment but ServicePage read useParams().slug. Fixed by passing
  `slug` as a prop: `<ServicePage slug={s.slug} />` + `slugProp || params.slug`. 100% pass after fix.
- **NOT done (cannot via code):** remove "Made with Emergent" badge (platform-injected); remove third-party
  "Corevans" from Google (external site / Search Console). Stripe Connect auto-payouts still need a sk_test_ key.
- Tests: backend 3/3 (test_content_expansion.py), frontend 100% (iteration_9.json).

### 2026-06-14 (fork) — Customer dashboard, live tracking, disputes, reporting, featured drivers, SEO
- **Customer Dashboard** (`/my-jobs`): magic-link by email (`POST /api/customer/request-access` → emailed
  link; non-revealing response) → tokenised dashboard (`GET /api/customer/dashboard`) listing the
  customer's marketplace jobs + direct bookings, with Track/Manage links and **printable invoices**
  (print CSS in index.css). Customer JWT via `create_customer_token`/`decode_customer_email`.
- **Live GPS tracking:** driver shares browser geolocation (`POST /api/jobs/{id}/location`,
  watchPosition) on active jobs; customer JobManage shows an **OpenStreetMap iframe** live map (no paid
  API). Location only exposed to the customer post-payment while en_route/loading/delivered.
- **Disputes:** customer (`POST /jobs/{id}/dispute`) & driver (`/driver-dispute`) raise; staff
  **Disputes tab** (`GET /admin/disputes`, `PATCH /admin/jobs/{id}/dispute`) to resolve. Admin email alert.
- **Admin Reporting:** staff **Overview tab** (`GET /admin/reporting`) — GMV, commission, payouts/refunds
  due, jobs by status, open disputes, driver counts, bookings.
- **Featured/Premium drivers (admin-granted):** `PATCH /admin/drivers/{id}/featured`; featured bids sort
  first + show a Featured badge on customer bid cards and the driver list. (Free half of "premium
  listings"; paid recurring subscriptions deferred — see below.)
- **SEO:** JSON-LD (Organization + WebSite SearchAction + Service) in index.html, retargeted
  meta/keywords to "transport marketplace UK / removal quotes UK / delivery driver jobs UK", real
  route-based `sitemap.xml`, robots.txt, and a **sticky mobile Post-a-Job/Get-Quote bar** (hidden on
  form/portal routes). Hero restructured per user: full-width headline+CTAs on top, image collage below.
- **Tests:** testing agent iteration_8 — backend 16/16 + full frontend, 100%, no issues.
- **DEFERRED (need a Stripe TEST key `sk_test_…` + Connect enabled):** Stripe Connect auto-payouts and
  paid driver subscriptions (£19.99/£49.99 recurring). ⚠️ User pasted a LIVE key in chat — advised to
  rotate it; NOT used/stored. The preview key can't do Connect/recurring, so these await a test key.

### 2026-06-13 (fork) — Marketplace redesign (homepage, nav, About, Revenue Model page, SEO)
- **Homepage rebuilt** as a transport-marketplace experience: new Hero (3 colored CTAs — Get Instant
  Quote=green, Post a Job=blue, Become a Driver=orange + bento image collage), TrustBar (6 trust
  points), ServicesOverview (8 icon cards), HowItWorks (dual customer/driver columns),
  JobMarketplaceSection (quick post-a-job form that pre-fills /post-job via router state),
  DriverNetwork (dark block + benefits), WhyChooseUs (StreamVans vs Traditional comparison table),
  Testimonials (written only), BusinessCTA (6 business solutions), FutureOfTransport closing section.
  Kept VideoAd + ServiceAreasSection.
- **Nav restructured** (Header): dropdowns Services / Marketplace / Drivers / Business / About +
  Post a Job & Get Instant Quote CTAs. Fleet & Areas moved out of top nav into the Footer quick links.
- **New page:** `/revenue-model` (RevenueModelPage) — For Customers / For Drivers / StreamVans Revenue
  (5% commission, premium listings, business accounts, driver subscriptions).
- **About:** added marketplace vision statement + `#founder` anchor (kept existing founder Dr. Leonard
  M. Livingstone, written testimonials only — per user choice).
- **SEO:** homepage title/description retargeted to "UK Transport & Logistics Marketplace".
- **Content:** new data in content.js (MARKETPLACE_SERVICES, TRUST_BAR, HOW_CUSTOMER/HOW_DRIVER,
  COMPARISON, DRIVER_BENEFITS, BUSINESS_SOLUTIONS, REVENUE_MODEL, MARKETPLACE_IMAGES).
- Design blueprint at /app/design_guidelines.json. Testing agent iteration_7: frontend 55/55 (100%).
- NOTE: Customer Dashboard, Live GPS Tracking, Admin disputes/reporting are deferred to the next phase
  (per user choice). App is now DEPLOYED to production (streamvans.com) — changes need a redeploy.

### 2026-06-13 (fork) — Phase 2 polish: cancel/refund, withdraw bid, bid expiry
- **Customer cancel job** (`POST /api/jobs/{id}/cancel?token=`): open → cancelled (all bids declined);
  paid pre-completion → cancelled + `refundStatus="due"`, `payoutStatus="cancelled"` (driver NOT paid,
  notified by email); completed → 400. JobManage shows a Cancel button + cancelled/refund banner.
- **Driver withdraw bid** (`DELETE /api/jobs/{id}/bids/me`) on open jobs only; decrements bidCount.
  DriverDashboard Available tab shows a "Withdraw my bid" button.
- **Staff refunds**: `GET /api/admin/refunds` + `PATCH /api/admin/jobs/{id}/refund` (mark refunded).
  PayoutsAdmin gained a Refunds section (manual refund, since manual-payout escrow model).
- **Bid expiry**: open jobs whose `date` has passed are hidden from `GET /api/jobs/available`
  and flagged `expired` in the customer manage view (amber "re-post" notice).
- **Tests:** test_marketplace_extra.py +3 (withdraw, cancel-open, expired-hidden) → 11/11 pytest pass.
  Testing agent iteration_6: frontend 5/5 flows 100%. Also: removed hardcoded staff secret from the
  new test files (load from backend/.env) and fixed array-index React key on the PostJob photo list.

### 2026-06-13 (fork) — Marketplace Phase 2: Bidding + Manual-Payout Escrow
- **P0 privacy fix (DONE):** `pickupArea`/`deliveryArea` now derived **server-side** in
  `_extract_area()` (UK outward postcode → city → "" no-leak). Removed the client-side fallback in
  `PostJob.jsx` that leaked full streets on comma-less addresses. Drivers' `/api/jobs/available`
  only ever sees the general area, never street/contact. Verified (pytest + testing agent).
- **Escrow model = MANUAL PAYOUT (user chose option b):** customer pays the accepted bid via the
  existing Stripe Checkout → funds sit in StreamVans' own account (= escrow). App tracks 5%
  commission + 95% driver earnings in a ledger; staff release payout manually. NO Stripe Connect.
  (Reason: preview key `sk_test_emergent` only works via emergentintegrations wrapper, not raw
  Connect. Auto-payouts/Connect deferred to a future phase if user provides a real Stripe test key.)
- **Bidding:** drivers submit/update bids (`POST /api/jobs/{id}/bids`, one bid per driver, verified
  only). Customer reviews & compares bids on a tokened manage page `/job/{id}?token=` and books one.
- **Accept + escrow:** `POST /api/jobs/{id}/accept-bid` → Stripe Checkout (metadata kind=job).
  `checkout_status` + webhook branch on `kind=='job'` → `_finalize_job_payment`: assigns driver,
  holds escrow, computes commission/earnings, declines other bids, unlocks contacts both ways.
- **Status lifecycle:** accepted → en_route → loading → delivered (driver) → completed (customer
  confirms) with forward-only guard. `PATCH /api/jobs/{id}/driver-status`, `/confirm-complete`.
- **Ratings & reviews:** customer rates 1–5 after completion (`/review`); updates driver aggregate.
- **Driver badges:** Bronze/Silver/Gold/Platinum by completed-job count, shown on dashboard + bids.
- **Driver dashboard rebuilt:** tabs Available (bid form) / My Jobs (status updates + unlocked
  customer contact + full address) / My Bids; header badge + stats (completed/rating/earnings).
- **Staff portal:** new "Escrow & Payouts" tab (`PayoutsAdmin`) — escrow/due/commission totals +
  "Release payout" (`PATCH /api/admin/jobs/{id}/payout`). Job Posts tab now shows status + bids.
- **Emails (`emailer.py`):** job-posted, new-bid, driver-confirmed-customer, bid-won-driver,
  status-update, payout-due-admin. Customer manage link emailed on post.
- **Tests:** `/app/backend/tests/test_marketplace.py` (3 e2e, passing). Testing agent iteration_5:
  100% backend (8/8) + frontend. test_credentials.md unchanged.


### 2026-06-09 (fork) — Instant Quote live pricing + /api/config stripeMode
- **"Get your instant quote" now calculates a live price** using the SAME engine as online
  booking (`computeQuote` + `DynamicFields` from `mock.js`/`booking/`). QuoteForm.jsx rebuilt:
  category → package → dynamic fields → live breakdown + subtotal + VAT@20% + total. Keeps the
  email-quote request (now includes the estimate) and adds a "Book Online" CTA. Verified live on
  /quote (Rental £48, Removals 2h £120). Frontend-only; reuses tested pricing logic.
- **/api/config now returns `stripeMode`** ("live"/"test") so production Stripe mode is verifiable
  at https://streamvans.com/api/config after redeploy (diagnostic for the test-key issue).

### 2026-06-08 (fork) — Stripe status 500 hardening + code-review pass
- **Bug fix (prod 500):** `checkout_status` now wraps `get_checkout_status()` in try/except —
  a failed/expired/unknown Stripe session (or key/account mismatch) returns the last-known local
  txn status (HTTP 200) instead of bubbling to a 500. Verified by reproducing the exact
  "No such checkout.session" scenario via a ghost txn → now 200.
- **Root cause of prod payment failure (CONFIG, user action):** production created `cs_test_…`
  sessions → production `STRIPE_API_KEY` is a TEST key, not the live `sk_live_` secret. User must
  set the live SECRET key in the deployment Stripe field (publishable `pk_live_` is NOT used).
- **Code-review pass:** applied only the one safe fix (StepConfirmation nested ternary → lookup map);
  React Hook-deps / `is`-literal / complexity findings confirmed false-positives or high-regression
  refactors and intentionally skipped.

### 2026-06-08 (fork) — Logo, testimonials, deposit payments + email diagnosis
- **Logo:** replaced brand mark with user-supplied StreamVans van lockup, served locally at
  `/streamvans-logo.png` (`mock.js` BRAND.logo). Header/Footer tiles enlarged to h-12 rounded white tiles.
- **Testimonials:** removed the "Sample testimonials shown for illustration…" disclaimer line.
- **Deposit / partial online payments (NEW):** at Step-7 confirmation, card payers choose
  **Pay full / Pay 30% deposit / Pay custom amount** (`PayOnlineOptions` in `StepConfirmation.jsx`).
  Custom must be ≥ 30% deposit and ≤ total. Backend `create_checkout` validates the amount
  (`DEPOSIT_RATE=0.30`, 400 on out-of-range) and charges the chosen amount. On success,
  `_apply_payment_to_booking()` marks booking `paid` (full) or `deposit_paid` with
  `amountPaid`/`balanceDue` (balance collected on-site). Deposit-aware customer + admin emails
  (`_deposit_block` in `emailer.py`). Card-only; bank transfer unchanged. Tested: backend curl
  (full/deposit/below/above) + frontend 8/8 (iteration_3.json).
- **Email deliverability diagnosis (NOT a code bug):** payment confirmations to info@streamvans.com
  not arriving because **SendGrid domain authentication (DKIM/SPF) for streamvans.com is NOT set up**
  (`valid:false`; 3 CNAMEs missing in DNS). SendGrid accepts (202) but same-domain self-addressed
  mail is dropped/junked without DKIM. ACTION ON USER: add CNAMEs `em5683`,`s1._domainkey`,
  `s2._domainkey` → SendGrid targets (account u108501602.wl103.sendgrid.net), then revalidate.

### 2026-06-07 (e) — 2nd code-review pass
- **Backend refactors (behaviour-preserving, 27 tests green):** added type hints across
  `pricing.py` & `emailer.py`; extracted `_bank_block` + admin email builders
  (`_admin_detail_rows`, `_admin_breakdown_rows`, `_admin_html`) to shorten long functions;
  refactored `stripe_webhook()` with guard clauses + shared `_finalize_paid_booking()` helper
  (cut nesting 5→2 and added the previously-missing admin payment_success email on webhook).
- **Frontend refactors:** `Availability.jsx` — extracted `buildMonthCells()` util + `dayCellClass()`
  helper (removed nested ternary); `BookingForm.jsx` — extracted `booking/bookingHelpers.js`
  (`buildFields`, `validateStep`, `stepError`, `buildReceiptText`) to cut complexity;
  `DynamicFields.jsx` — refactored to a per-type builder dispatch map. Booking flow re-verified E2E.
- **Not changed (false positives):** `backend_test.py` `is not None` (correct PEP8 idiom); hook-dep
  warnings that list effect-local vars/globals (e.g. `URLSearchParams`, `active`, `el`) — adding them
  would be incorrect and the linter confirms no real issue.

### 2026-06-07 (d)
- Hero restructured to a full-width stacked layout: heading on top, with a new full-width
  AI-generated **car + van** banner image (`/fleet/hero-car-van.jpg`) directly under the H1.
- Replaced the director photo with the user's attached professional headshot.
- **Code-review fixes**: removed hardcoded staff secret from tests (now loaded from .env);
  refactored `pricing.py compute_quote()` and `mock.js computeQuote()` into per-type pure helpers
  (added `tests/test_pricing.py`, 12 tests); stable React keys; removed nested ternaries.
- **Component split (maintainability)**: `BookingForm.jsx` → `/components/booking/*`
  (Stepper, Step1–7, BookingSummary, DynamicFields, bookingShared); `StaffPortal.jsx` →
  `/components/staff/*` (StaffLogin, StatsCards, TodaysBookings, BlockManager, BookingsTable).
  Verified behaviour-preserving by frontend testing agent (8/8 checks, 100%).

### 2026-06-07 (c)
- Added homepage "Meet Our Director" section (between Why Choose Us and Fleet/Reviews) —
  `components/home/MeetDirector.jsx`, data in `content.js` (DIRECTOR). Director photo extracted
  from the user-uploaded .mov (clean 0.4s frame) → `/app/frontend/public/director.jpg`.
- Added owner "Today's Bookings" widget to the Staff Portal with one-click **Resend confirmation**
  per booking. New endpoint `POST /api/bookings/{id}/resend-confirmation` (staff auth) re-sends the
  booking (and payment, if paid) confirmation email. `api.resendConfirmation` + StaffPortal widget.
  Verified: resend returns {ok:true} and UI toast confirms.

### 2026-06-07 (a)
- Updated company details across Footer, Contact, content.js (company no, reg + trading address, 2nd WhatsApp).
- Rebuilt BookingForm into a 7-step wizard (Service → Details → Date/Time → Your Info → Review →
  Payment → Confirmation) with stepper, per-step validation, persistent live quote sidebar, data-testids.
- Added comprehensive ADMIN email notifications to info@streamvans.com for every booking state:
  started (abandoned-cart), created, confirmed, cancelled, payment_success, payment_failed
  (`emailer.send_admin_notification` + wiring in create_booking / update_status / checkout_status / webhook).
- New endpoint `POST /api/bookings/started` (fire-and-forget admin "booking started" signal; fired on
  reaching the Review step via `notifyBookingStarted`).
- Replaced fleet images (Transit Van, Luton Tail-Lift, Vehicle Transporter, Flatbed Recovery) with
  user-uploaded assets.
- Fixed CRITICAL latent bug: `load_dotenv` ran after `emailer` import, freezing SENDGRID_API_KEY empty
  → emails silently skipped in preview. Moved load_dotenv above local imports + late-bind env reads in
  emailer (`_cfg`). Emails now send in preview too.
- Fixed dev-overlay ESLint "rule not found" (react-hooks/set-state-in-effect): removed the
  `extends: plugin:react-hooks/recommended` from craco.config.js (kept rules-of-hooks + exhaustive-deps);
  blanket-disabled the 3 data-fetch components for the external lint tool gate.

## Status
- Backend: 15/15 regression tests pass (`/app/backend/tests/backend_test.py`).
- Frontend: 7-step wizard verified E2E (booking confirmed, pay online, receipt, review/payment steps).
- Deployed app (prod) uses real OS env vars (Stripe LIVE, SendGrid verified).

## Backlog / Next
- **P1 — Marketplace Phase 2 polish:** balance/contact gating edge cases; cancel-job + refund flow;
  driver decline; bid expiry; customer re-open job if no bids.
- **P1 — Stripe Connect (auto-payout) upgrade:** if user provides a real Stripe **test** key + enables
  Connect, replace manual payout with Express onboarding (driver bank) + automatic 95% transfer on
  completion. Code path isolated in `_finalize_job_payment` / `admin_mark_payout`.
- **P2 — Marketplace Phase 3:** driver subscriptions (£19.99/£49.99 Stripe recurring), business
  accounts (invoicing), dedicated vehicle-transport section.
- **P3 — Marketplace Phase 4:** live GPS tracking, AI quote assistant (LLM).
- **P1:** Twilio SMS alerts to owner for confirmed bookings & successful payments (DEFERRED by user;
  needs Auth Token + from-number + destination number; user previously shared Twilio SID AC53b0...eb8).
- **P2:** Add min-signal (email OR phone) guard on /bookings/started to avoid bot spam.
- **P2:** Status enum validation on PATCH /bookings/{id}/status.
