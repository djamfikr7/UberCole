---
title: Functional Requirements
status: implemented
last_updated: 2026-07-25
---

# Functional Requirements

Every functional capability of the platform organized by [[Modules|module]].

---

## [[Authentication|Authentication & Authorization]]

| ID | FR-AUTH-001 |
|----|--------------|
| Title | Local email/phone + password registration |
| Acceptance | New user can register with email OR phone + 8+ char password |
| Priority | P0 |

| ID | FR-AUTH-002 |
|----|--------------|
| Title | Login with JWT access + refresh tokens |
| Acceptance | User logs in, receives 15-min access token, 7-day refresh token |
| Priority | P0 |

| ID | FR-AUTH-003 |
|----|--------------|
| Title | Refresh token rotation |
| Acceptance | Each refresh issues new tokens and revokes the old |
| Priority | P0 |

| ID | FR-AUTH-004 |
|----|--------------|
| Title | Role-based authorization (Rider, Driver, Admin, Dispatcher) |
| Acceptance | All API endpoints enforce role permissions |
| Priority | P0 |

| ID | FR-AUTH-005 |
|----|--------------|
| Title | Password hashing (Argon2id) |
| Acceptance | All passwords hashed with Argon2id |
| Priority | P0 |

| ID | FR-AUTH-006 |
|----|--------------|
| Title | Logout + revoke refresh token |
| Acceptance | Logout revokes all refresh tokens for the device session |
| Priority | P1 |

## [[Users|User Management]]

| ID | Description | Endpoint | Priority |
|------------|-------------|----------|----------|
| FR-USER-001 | View user profile | GET /users/me | P0 |
| FR-USER-002 | Update profile (name, avatar) | PATCH /users/me | P1 |
| FR-USER-003 | Upload avatar (MinIO) | POST /users/me/avatar | P1 |
| FR-USER-004 | Change password | POST /users/me/change-password | P0 |
| FR-USER-005 | Suspend/unsuspend user (admin) | POST /admin/users/:id/suspend | P1 |
| FR-USER-006 | Saved places (home/work/other) | CRUD /users/me/saved-places | P1 |

## [[Drivers|Driver Management]]

| ID | Description | Endpoint | Priority |
|------------|-------------|----------|----------|
| FR-DRIVER-001 | Driver registration (multi-step) | POST /drivers/register | P0 |
| FR-DRIVER-002 | Document upload (license, insurance, photos) | POST /drivers/me/documents | P0 |
| FR-DRIVER-003 | Admin approval workflow | POST /admin/drivers/:id/approve | P0 |
| FR-DRIVER-004 | Online/offline status toggle | Socket `driver:status` | P0 |
| FR-DRIVER-005 | Real-time location updates | Socket `driver:location` | P0 |
| FR-DRIVER-006 | Trip accept/decline | POST /trips/:id/accept | P0 |
| FR-DRIVER-007 | Vehicle CRUD | CRUD /drivers/me/vehicles | P0 |
| FR-DRIVER-008 | Vehicle verification | POST /admin/vehicles/:id/verify | P1 |
| FR-DRIVER-009 | Rating display | GET /drivers/:id/rating | P0 |
| FR-DRIVER-010 | Earnings dashboard | GET /drivers/me/earnings | P0 |
| FR-DRIVER-011 | Performance metrics (rating, trips, cancellations, complaints) | GET /drivers/me/performance | P0 |
| FR-DRIVER-012 | Pending cash payments list | GET /drivers/me/pending-payments | P0 |
| FR-DRIVER-013 | Current suspension status | GET /drivers/me/suspension | P0 |
| FR-DRIVER-014 | Admin: suspend driver (manual) | POST /admin/drivers/:id/suspend | P0 |
| FR-DRIVER-015 | Admin: lift suspension | POST /admin/drivers/:id/lift-suspension | P0 |
| FR-DRIVER-016 | Admin: list suspended drivers | GET /admin/drivers/suspended | P0 |
| FR-DRIVER-017 | Admin: view driver performance | GET /admin/drivers/:id/performance | P0 |
| FR-DRIVER-018 | Auto-suspension on threshold breach | System (on trip completion) | P0 |
| FR-DRIVER-019 | Suspension escalation (3x temporary → permanent) | System (automatic) | P0 |

## [[Vehicles|Vehicle Management]]

- Vehicle registration (make, model, plate, color, type)
- Capacity (seats, AC, pets allowed)
- Active vehicle selection
- Photo upload (multi-image)
- Status: PENDING → ACTIVE → INACTIVE

## [[Trips|Trip Lifecycle]]

| ID | Description | Endpoint | Priority |
|------------|-------------|----------|----------|
| FR-TRIP-001 | Rider requests trip | POST /trips | P0 |
| FR-TRIP-002 | Fare estimate before confirm | GET /trips/fare-estimate | P0 |
| FR-TRIP-003 | Match driver (5-attempt retries) | BullMQ matching job | P0 |
| FR-TRIP-004 | Driver accepts | POST /trips/:id/accept | P0 |
| FR-TRIP-005 | Live trip tracking | Socket `trip:status` | P0 |
| FR-TRIP-006 | Driver mark arrived | POST /trips/:id/arrive | P0 |
| FR-TRIP-007 | Start trip | POST /trips/:id/start | P0 |
| FR-TRIP-008 | End trip + final fare | POST /trips/:id/complete | P0 |
| FR-TRIP-009 | Cancel trip (rider/driver/system) | POST /trips/:id/cancel | P0 |
| FR-TRIP-010 | Trip history (paginated) | GET /trips | P0 |
| FR-TRIP-011 | Rate driver/rider | POST /trips/:id/rate | P0 |
| FR-TRIP-012 | Apply promo code | POST /trips/:id/apply-promo | P1 |

## [[Pricing|Pricing Engine]]

- Calculate fare estimate based on pickup/destination/stored pricing rules
- Apply surge multiplier from surge zone
- Apply promo discount
- Recalculate on every trip status change
- Drives ride cost and driver earnings

## [[Matching|Trip Matching]]

- Real-time matching engine using driver locations from Redis GEO sets
- Distance filter: 5 km radius from pickup
- Vehicle class compliance
- Cascade to 5 drivers within 30-second windows
- Fallback to dispatcher manual assignment

## [[Realtime|Realtime Infrastructure]]

- Socket.IO server broadcasting to:
  - Trip rooms (rider + driver + optional dispatcher)
  - Dispatcher dashboard
  - Admin alerts
- Events: location updates, trip status, chat messages, match found
- Persistent connection with auto-reconnect on client side

## [[Payments|Payment Processing]]

| ID | Description | Endpoint | Priority |
|----|-------------|----------|----------|
| FR-PAY-001 | Cash payment: rider pays driver physically on trip completion | POST /payments/charge | P0 |
| FR-PAY-002 | Driver confirms cash receipt in-app | POST /payments/:tripId/confirm | P0 |
| FR-PAY-003 | Wallet payment: instant rider balance deduction | POST /payments/charge | P0 |
| FR-PAY-004 | View pending (unconfirmed) cash payments | GET /payments/pending | P0 |
| FR-PAY-005 | Payment summary per trip | GET /payments/:tripId | P0 |
| FR-PAY-006 | Refund flow (admin) | POST /payments/:tripId/refund | P1 |
| FR-PAY-007 | 75/25 settlement split (driver/platform) | Automatic on confirmation | P0 |
| FR-PAY-008 | Late confirmation tracking (>24h flagged) | Automatic | P1 |

**Payment Methods:** CASH (default), WALLET. No external card/gateway (Stripe removed).

**Cash Payment Flow:**
1. Trip completes → Payment created with status PENDING
2. Rider pays driver in cash
3. Driver confirms receipt via app → status SUCCESS
4. Driver wallet credited with 75% of fare
5. Platform retains 25%

**Wallet Payment Flow:**
1. Trip completes → Rider wallet deducted immediately
2. Payment status SUCCESS instantly
3. Driver wallet credited with 75% of fare

## [[Wallet|Rider Wallets & Driver Payouts]]

| ID | Description | Endpoint | Priority |
|----|-------------|----------|----------|
| FR-WAL-001 | Top-up wallet (CASH method only) | POST /wallet/topup | P0 |
| FR-WAL-002 | Balance tracking with audit trail | GET /wallet/balance | P0 |
| FR-WAL-003 | Driver withdrawal (T+7 day hold) | POST /wallet/withdraw | P0 |
| FR-WAL-004 | Transaction history | GET /wallet/transactions | P0 |
| FR-WAL-005 | Driver earnings accumulation (75% of fares) | Automatic on settlement | P0 |

## [[Promotions|Promotion Codes]]

- Admin creates promo code (percentage/fixed/free)
- Validation: active dates, max uses, per-user limit
- Apply to trip pre-payment
- Track usage

## [[Notifications|Notifications]]

- In-app notification storage
- Push: Firebase Cloud Messaging (FCM) integration
- Notification types: trip matched, driver arriving, trip complete, promo, system
- Mark as read, unread badge count

## [[Messaging|In-Trip Chat]]

- Conversation created on trip match
- Text + location sharing
- Real-time Socket.IO delivery
- History persists

## [[Ratings|Ratings & Reviews]]

- 1-5 star rating post-trip
- Optional comment
- Updates target user's profile average
- Anonymous to rated party

## [[Support|Customer Support]]

- Submit ticket (subject, category, description)
- Categories: trip issue, payment, account, vehicle, other
- Priority: low, medium, high, urgent
- Admin/dispatcher assignment
- Message thread per ticket

## [[Dispatcher|Dispatcher Operations]]

- Live map of all online drivers + active trips
- Manual ride assignment (override matching)
- Driver queue per zone
- Incident reassignment
- Zone management (define surge + service zones)

## [[Admin|Admin Operations]]

- User CRUD + suspension
- Driver approval workflow
- Reports + KPIs
- Audit log
- Platform settings

## [[Analytics|Analytics & Reporting]]

- Track key events (signup, login, trip lifecycle, payment)
- Real-time dashboards: revenue, active users, trips/day, drivers online
- Per-vehicle-class profitability
- Cohort retention

## [[OfflineSync|Offline Behavior]]

- Driver app: cache last 50 trips for offline view
- Trip request: queue if offline, retry on reconnect
- Location: cache when offline, sync on reconnect
- Messages: store-and-forward

## [[Maps|Maps, Location, Routing]]

- Map rendering via MapLibre (Web) and native (Mobile)
- Geocoding via Photon
- Routing via OSRM + Valhalla fallback
- Distance + Duration estimates
- Search-as-you-type location search

## [[Localization|Multi-Language Support]]

- English primary
- Arabic, French, Spanish, Indonesian (priority markets)
- RTL support for Arabic
- Currency + date localization
- i18n files per application
