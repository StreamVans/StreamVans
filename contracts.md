# StreamVans Ltd — API Contracts & Integration Plan

## Mocked data being replaced (mock.js)
- `loadBookings/saveBookings`, `loadBlocks/saveBlocks` (localStorage) → MongoDB persisted
- Staff login (client check) → JWT auth endpoint
- Pricing engine `computeQuote` → mirrored server-side (authoritative totals)
- Payment "Pay online" placeholder → real Stripe Checkout

## Pricing (server is source of truth — never trust frontend amounts)
Ported from price list. Categories: Vehicle Rental, Removals, Logistics. VAT 20%.

## Endpoints (all prefixed /api)
### Auth
- POST /api/auth/staff/login {email,password} → {token} (JWT, 12h)
- Protected routes require `Authorization: Bearer <token>`

### Quote (public)
- POST /api/quote {category, packageId, fields} → {subtotal, vat, total, breakdown}

### Bookings
- POST /api/bookings {customer fields, category, packageId, fields, date, slot, payment, agreements...}
  → server recomputes price, checks availability, saves; returns booking (with id, status)
- GET /api/bookings (staff) → list
- GET /api/bookings/{id} → one
- PATCH /api/bookings/{id}/status (staff) {status}

### Availability (public)
- GET /api/availability?date=YYYY-MM-DD → [{resource,label,freeSlots,available}]

### Blocks (staff)
- POST /api/blocks {resource,date,slot,note}
- GET /api/blocks
- DELETE /api/blocks/{id}

### Payments (Stripe, emergentintegrations)
- POST /api/payments/checkout/session {bookingId, origin_url} → {url, session_id}
  amount fetched server-side from booking.total; creates payment_transactions (pending)
- GET /api/payments/checkout/status/{session_id} → status; updates txn + booking status once
- POST /api/webhook/stripe

## Collections
- bookings, blocks, payment_transactions

## Frontend integration
- Replace mock.js store helpers with axios calls to `${REACT_APP_BACKEND_URL}/api`
- BookingForm: POST /api/bookings; on "Pay online" → create checkout session → redirect
- Availability + StaffPortal: fetch from API; staff stores JWT in state
- On return from Stripe (?session_id=) poll status
