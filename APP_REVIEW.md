# App Review Information (App Store Connect)

Paste this into **App Store Connect → App Review Information**.

## Sign-in required: YES

| Field | Value |
|---|---|
| User name | `review@streamvans.com` |
| Password | `Review123!` |

This is a **dedicated review account** (not a personal account). The single
login works in **all three portals** of the app and is pre-loaded with sample
data so no screen is empty.

## Notes for the reviewer (paste into the "Notes" field)

```
StreamVans has 3 portals selectable from the app's start screen. The SAME
credentials (review@streamvans.com / Review123!) work in all three:

1. CUSTOMER portal — log in to see a confirmed booking and an active removal
   job ("House Removal", JOB-REVIEW001) that already has a live driver bid you
   can review and accept. You can also create new quotes/bookings and post new
   jobs. Payments run on Stripe TEST mode — use card 4242 4242 4242 4242, any
   future expiry, any CVC.

2. DRIVER portal — the account is a pre-VERIFIED driver. You will see: an
   active paid job (update its status: En route → Loading → Delivered), a
   completed job with earnings, a pending bid on an open marketplace job, and
   you can bid on other open jobs.

3. STAFF/ADMIN portal — the same login opens the admin dashboard (bookings,
   jobs, driver verification, payouts, Stripe status).

Account deletion (guideline 5.1.1(v)) is available in-app on the Account tab
of both the Customer and Driver portals ("Delete account", two-step confirm).

Live tracking demo: the driver side of the pre-loaded active job is "En route"
and sharing location, so the Customer portal (Orders → Single Item Delivery)
shows the live tracking map immediately.

No real charges occur (Stripe test mode). Emails are transactional
(booking/bid confirmations) via SendGrid.
```

## How it works technically

- The account is **seeded automatically on backend startup** (idempotent) —
  see `seed_review_account()` in `/app/backend/server.py`. It will therefore
  also exist in production after deployment, with fresh sample data.
- Same email/password exists in `customers` and `drivers` collections; the
  staff login endpoint additionally accepts the review credentials.
- Seeded data:
  - Booking `SV-REVIEW-0001` (Removals, 2 Men + Large Van, confirmed, pay on the day)
  - `JOB-REVIEW001` — open job posted by the review customer, 1 live bid (£220) to accept
  - `JOB-REVIEW002` — paid escrow job assigned to the review driver (status flow demo)
  - `JOB-REVIEW003` — completed job in the driver's history (earnings £85.50, payout due)
  - `BID-REVIEW004` — pending bid by the review driver on demo job JOB-DEMO0001
