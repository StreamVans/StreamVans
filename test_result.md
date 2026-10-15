#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data.
# The testing data must be entered in yaml format Below is the data structure:
#
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
#
# Protocol rules preserved. DO NOT REMOVE.
#====================================================================================================
# END - Testing Protocol
#====================================================================================================

user_problem_statement: |
  Unified StreamVans platform. The mobile app was rebuilt to consume the LIVE website's backend/API
  (the website backend was adopted as the single source of truth so mobile + web share ONE MongoDB —
  true 2-way sync). Real integrations: Stripe Checkout + Stripe Connect payouts, Google Calendar,
  SendGrid email (keys blank in dev → degrade gracefully). Three role-based portals: Customer, Driver,
  Staff/Admin. A customer email+password account layer (`customers` collection) was added additively.

backend:
  - task: "Customer account auth (register/login/me/my-orders)"
    implemented: true
    working: "NA"
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Added additive /api/customers/register, /login, /me, /my-orders using bcrypt + customer JWT token. Verified via curl: login returns token; my-orders returns jobs+bookings."
  - task: "Staff & Driver auth (adopted from website backend)"
    implemented: true
    working: true
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
        -working: true
        -agent: "main"
        -comment: "curl verified: staff/login, drivers/login (badge Gold, verified), drivers/register work."
  - task: "Marketplace: quote, post job, bid, accept-bid (Stripe), manage, driver-status, admin actions"
    implemented: true
    working: "NA"
    file: "backend/server.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "curl verified quote (real package pricing), available jobs, submit bid, manage shows bids. Accept-bid returns Stripe session (not fully e2e tested). Seed creates 2 open jobs, verified+pending drivers, demo customer."
  - task: "Base64 upload endpoints (driver docs / job photos) via object storage"
    implemented: true
    working: "NA"
    file: "backend/server.py"
    stuck_count: 0
    priority: "medium"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Added /api/uploads/driver-doc-base64 and /api/uploads/job-photo-base64. Object storage initialized OK on startup."

frontend:
  - task: "Role selection + 3 auth flows (customer/driver/staff)"
    implemented: true
    working: "NA"
    file: "app/(auth)/*"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Welcome role chooser renders (smoke test passed). Demo-fill buttons for each role. Needs e2e login test."
  - task: "Customer portal: home, book (packages), marketplace post+bids, orders, job/booking detail, pay"
    implemented: true
    working: "NA"
    file: "app/(customer)/*"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Dynamic booking form with live quote; marketplace post job; orders list; job detail with accept-bid+Stripe (WebBrowser) + review; booking detail with deposit/full pay."
  - task: "Driver portal: jobs feed, bid, my-bids, my-jobs (status), earnings (Connect), account (docs)"
    implemented: true
    working: "NA"
    file: "app/(driver)/*"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Verification gate for pending drivers. Bid form, status flow buttons, Stripe Connect onboarding, doc upload."
  - task: "Admin portal: dashboard, jobs, drivers, bookings, finance (payouts/refunds/disputes)"
    implemented: true
    working: "NA"
    file: "app/(admin)/*"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
        -working: "NA"
        -agent: "main"
        -comment: "Reporting KPIs, driver verify/feature, job complete/delete, booking status, payout release / refund / dispute resolve."

metadata:
  created_by: "main_agent"
  version: "2.0"
  test_sequence: 0
  run_ui: false

test_plan:
  current_focus:
    - "Customer account auth (register/login/me/my-orders)"
    - "Marketplace: quote, post job, bid, accept-bid (Stripe), manage, driver-status, admin actions"
    - "Role selection + 3 auth flows (customer/driver/staff)"
    - "Customer portal booking + marketplace flows"
    - "Driver portal jobs + bid flow"
    - "Admin portal dashboard + management"
  stuck_tasks: []
  test_all: true
  test_priority: "high_first"

agent_communication:
    -agent: "main"
    -message: |
      SESSION 3 (fork): Replaced the Emergent Stripe proxy with the DIRECT `stripe` SDK using the
      merchant's REAL test key (STRIPE_SECRET_KEY in backend/.env). Verified the Stripe money layer
      directly via SDK: Balance ✅, Express account + real onboarding URL ✅, accept-bid Checkout
      Session (cs_test URL) ✅, refund ✅, create_transfer well-formed (blocked only until a driver
      completes Connect onboarding → payoutsEnabled; else job.payoutStatus="due" for manual payout).
      Focus this test run on the payment-touching endpoints + screens for regressions after the swap:
        BACKEND: POST /api/jobs/{id}/accept-bid (Stripe session), GET /api/payments/checkout/status/{sid}
        (graceful on unpaid/expired), POST /api/payments/checkout/session (booking deposit 30% + full),
        POST /api/drivers/connect/onboard (real URL), GET /api/drivers/connect/status, admin finance
        (payout release / refund / dispute resolve), full auth (customer/driver/staff).
        FRONTEND: 3 role logins, customer book→quote→deposit pay (opens Stripe in WebBrowser then polls),
        marketplace post→bid→accept-bid→Stripe, driver bid + Connect onboarding, admin finance actions.
      NOTE: hosted Stripe Checkout cannot be completed headlessly — verify the session/URL is created and
      the pre/post-payment UI + status polling behave; do NOT fail on inability to complete card entry.
      SendGrid LIVE ✅, Google Calendar configured ✅. Creds in /app/memory/test_credentials.md.
    -agent: "main"
    -message: |
      SESSION 5 (fork): server.py split into core.py + routes/*.py + seeds.py (thin server.py). Route table
      verified identical (194 pairs). testing_agent iteration 9 backend regression sweep: 57/57 PASS
      (tests/test_iter9_refactor_regression.py). theme.ts shadows migrated to boxShadow; tsc clean.
    -agent: "main"
    -message: |
      SESSION 5b: Google Play Photo/Video permissions compliance — READ_MEDIA_* removed + blockedPermissions,
      pickImage() uses Photo Picker without media-library permission, PhotoAttach shared component, optional photo
      on depot report + admin incident (backend depot_staff.py). versionCode 2 / 1.0.1. iteration_10 frontend PASS.
