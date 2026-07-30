
---

## 2026-07-25 (cont. 7) — Full screen inventory build-out (all 4 apps)

**Summary:** Implemented ~30 new screens across all 4 applications to address the complete spec Part IV screen inventory. Added cross-cutting i18n (fr/ar/en) and analytics tracking foundations.

**Driver mobile (6 new screens):**
- `(tabs)/notifications.tsx` — D-014 Push notifications list, mark read
- `(tabs)/support.tsx` — D-015 Help & support ticket creation
- `(tabs)/schedule.tsx` — D-016 Weekly availability grid, auto-accept, max distance
- `(tabs)/ratings.tsx` — D-017 Ratings summary + recent feedback list
- `(tabs)/wallet.tsx` — D-018 Wallet balance, transactions, payout request
- `(tabs)/vehicle.tsx` — D-021 Vehicle management (created earlier)

**Admin web (8 new pages):**
- `pricing/page.tsx` — A-006 Pricing config CRUD (base, per-km, per-min by vehicle/city)
- `payments/page.tsx` — A-007 Payment management with refund
- `notifications/page.tsx` — A-014 Broadcast push notification composer
- `ratings/page.tsx` — A-015 Ratings moderation (flag, remove)
- `settings/page.tsx` — A-016 System settings (commission, maintenance mode, locale)
- `admins/page.tsx` — A-017 Admin user management (create, enable/disable)
- `audit-log/page.tsx` — A-018 Audit log viewer (search, filter, paginate)
- `feature-flags/page.tsx` — A-019 Feature flags (toggle, rollout %)

**Dispatcher web (5 new pages + nav):**
- `drivers/page.tsx` — DP-003 Driver fleet panel (online/busy/offline, real-time)
- `alerts/page.tsx` — DP-005 Alerts & incidents (SOS, stuck trips, acknowledge)
- `zones/page.tsx` — DP-006 Zone management (surge, geofence, restricted)
- `reports/page.tsx` — DP-008 Shift reports (daily stats, revenue, completion rate)
- `trips/page.tsx` — DP-007 Trip detail + manual driver assignment
- `components/dispatcher-nav.tsx` — Shared navigation bar

**Cross-cutting packages:**
- `packages/shared/src/i18n.ts` — i18n foundation (fr/ar/en, RTL support, t() function)
- `packages/shared/src/analytics.ts` — Analytics event taxonomy + tracker interface (Noop, Console, HTTP batched)
- `packages/utils/src/index.ts` — Shared utilities (formatCurrency, haversine, etc.)
- `apps/backend/src/utils/app-error.ts` — AppError class hierarchy (9 error types)

---

## 2026-07-25 (cont. 6) — Spec gap remediation (20 findings)

**Summary:** Addressed all 20 gaps identified in the spec-vs-codebase audit. Implemented 5 critical missing features (KYC, cancellation policy, messaging, support tickets, saved places), 8 significant engineering items (idempotency, circuit breakers, audit log viewer, feature flags, soft delete, PostGIS), and 6 moderate items (wiki docs, driver schedule, emergency endpoint, design assets).

**New backend routes:**
- `src/routes/verification.routes.ts` — Driver KYC: upload, admin queue, approve/reject, status
- `src/routes/messaging.routes.ts` — In-app chat: conversation per trip, send, unread count
- `src/routes/support.routes.ts` — Support tickets: create, list, reply, resolve, close
- `src/routes/saved-places.routes.ts` — Rider saved places CRUD
- `src/routes/admin-extended.routes.ts` — Audit log viewer + feature flag management
- `src/routes/driver-extended.routes.ts` — Driver schedule + emergency/SOS endpoint

**New services & utilities:**
- `src/services/cancellation.service.ts` — Cancellation policy engine (grace period, fees, repeat offender surcharge, driver compensation)
- `src/services/feature-flags.service.ts` — Redis-backed feature flags with admin API
- `src/utils/idempotency.ts` — Idempotency-Key middleware (Redis, 24h TTL, onSend caching)
- `src/utils/circuit-breaker.ts` — Circuit breaker with exponential backoff (photon, osrm, valhalla)

**Schema & migration:**
- `prisma/schema.prisma` — added `deletedAt` to Trip, Notification, SavedPlace
- `prisma/migrations/20260725_soft_delete_postgis/` — PostGIS extension, spatial indexes, soft delete columns

**Wiki docs:**
- `wiki/modules/Realtime/WebSocketEventCatalog.md` — full event catalog
- `wiki/modules/Realtime/CachingStrategy.md` — Redis caching layers
- `wiki/modules/Realtime/ErrorTaxonomyRegistry.md` — all error codes

**Design:**
- `design/mockups/screen-templates/` — 20 wireframe PNGs (T01–T20) integrated from Quest Mode

---

## 2026-07-28 (cont. 5) — Production deployment runbook (V1 exit gate)

**Summary:** Delivered the production deployment runbook — the final V1 exit criterion. Hardened the backend Dockerfile for monorepo builds, created a production docker-compose with Caddy TLS proxy, and rewrote Deployment.md as a step-by-step operational runbook.

**Changes:**
- `apps/backend/Dockerfile` — rewritten: proper monorepo workspace build, HEALTHCHECK, auto-migrate on boot, non-root user
- `infrastructure/docker-compose.prod.yml` — NEW: production compose (Caddy + backend + admin-web + dispatcher-web + Postgres + Redis)
- `infrastructure/Caddyfile` — NEW: TLS reverse proxy for api/realtime/admin/dispatch subdomains
- `.env.example` — extended: notification channels, pricing config, deployment vars
- `wiki/Deployment.md` — rewritten: status→implemented, step-by-step runbook, rollback, scaling, backup/DR
- `wiki/Roadmap.md` — V1 deployment runbook checked off (all V1 items now complete)

---

## 2026-07-28 (cont. 3) — V1 Dispatcher: manual assign/reassign + multi-zone matching fallback

**Summary:** Implemented dispatcher override endpoints (assign, reassign, available-drivers), upgraded the matching worker to multi-zone radius fallback (5→10→20 km), and built the dispatcher-web assign/reassign UI.

**Changes:**
- `apps/backend/src/routes/dispatcher.routes.ts` — NEW: GET available-drivers, POST assign, POST reassign (DISPATCHER/ADMIN only, audit-logged, notifications)
- `apps/backend/src/workers/matching.worker.ts` — multi-zone radius fallback (SEARCH_RADII_KM = [5, 10, 20])
- `apps/backend/src/index.ts` — registered `/api/v1/dispatcher` prefix
- `apps/dispatcher-web/src/components/driver-picker.tsx` — NEW: modal driver search + one-click assign/reassign
- `apps/dispatcher-web/src/components/active-rides-panel.tsx` — Assign/Reassign buttons per trip card
- `apps/dispatcher-web/src/app/page.tsx` — onTripsChanged callback wiring
- `wiki/modules/Dispatcher.md` — REWRITTEN from stale template
- `wiki/modules/Matching.md` — REWRITTEN from stale template

**Design decisions:**
- Dispatcher endpoints are production-safe (not gated behind NODE_ENV like sim-assign).
- Reassign resets status to MATCHED (new driver must arrive again).
- Multi-zone fallback is a simple for-loop over radii; no config table needed at V1 scale.
- DriverPicker fetches fresh on open (20km radius) to avoid stale lists.

---

## 2026-07-28 (cont. 2) — V1 Notifications: centralized dispatcher + lifecycle wiring

**Summary:** Implemented `notification.service.ts` — a centralized dispatcher that persists in-app Notification rows, emits realtime `notification:new` via Socket.IO, and fans-out to external delivery channel stubs (FCM/Twilio/SES) that gracefully skip when unconfigured. Wired into all trip lifecycle events.

**Changes:**
- `apps/backend/src/services/notification.service.ts` — NEW: `notifyUser()` + `initNotificationService(io)` + channel stubs
- `apps/backend/src/workers/matching.worker.ts` — RIDE_MATCHED + TRIP_ASSIGNED + NO_DRIVER_FOUND notifications
- `apps/backend/src/routes/trip.routes.ts` — TRIP_COMPLETED + TRIP_CANCELLED notifications
- `apps/backend/src/routes/payment.routes.ts` — PAYMENT_CONFIRMED notification to rider
- `apps/backend/src/routes/admin.routes.ts` — TOPUP_CONFIRMED + TOPUP_REJECTED notifications
- `apps/backend/src/index.ts` — `initNotificationService(io)` call after Socket.IO setup
- `wiki/modules/Notifications.md` — REWRITTEN from stale template to match implementation

**Design decisions:**
- Module-level `_io` holder avoids threading Socket.IO through every route signature.
- `notifyUser()` never throws — all failures logged + swallowed (domain ops never disrupted).
- External channels are env-gated stubs (zero new deps, CI stays green). Actual SDK integration deferred to V2.
- BullMQ `notifications` queue remains declared-but-unused for now; V2 will route through it for async at-scale delivery.

---

## 2026-07-28 (cont.) — V1 Wallet UI across rider/driver/admin + rider-mobile path fix

**Summary:** Built the user-facing wallet on top of the cash-only backend and fixed a latent rider-mobile API-path bug.

### Frontend
- **rider-mobile** `wallet.tsx` (new Wallet tab): balance + recent ledger transactions + cash top-up request form (creates a PENDING request; credited only on admin confirmation) + the rider's top-up request list with status.
- **driver-mobile** `earnings.tsx` (rewritten from placeholder): wallet balance, earned-to-date (sum of `TRIP_EARNING`), transaction ledger, driver-only withdrawal form.
- **admin-web** `wallet-topups/page.tsx` (new) + sidebar nav: filterable top-up request queue with confirm/reject (confirm credits the rider wallet + writes a ledger row).

### Bug fix
- rider-mobile `request-ride.tsx` + `fare-estimate.tsx` passed full `/api/v1/...` paths to `apiRequest`, which already prepends `/api/v1` → those screens hit `/api/v1/api/v1/...` and 404'd. Switched to relative paths (the working `auth.ts` convention). Verified single-prefix `/api/v1/wallet` → 200, double-prefix → 404.

### Verification
- rider-mobile, driver-mobile, admin-web all `tsc --noEmit` exit 0.
- Live endpoint checks: admin `GET /admin/wallet-topups?status=ALL` returns top-ups with user info; rider `GET /wallet` (balance 70, ledger) and `GET /wallet/topups` return the shapes the UIs consume.
- Committed `8ebf66b` on `master`.

---

## 2026-07-28 — Cash-on-delivery pivot (Stripe removed) + cash-constraint reinforcement + CI green | PR #1 merged

**Summary:** Permanently removed Stripe and committed to a cash-on-delivery model for the Algeria market (no online/card payment infrastructure — ADR-0013). Reinforced the cash subsystems so the code matches the documented business rules, synced the wiki (source of truth), fixed CI so it actually runs, and merged PR #1 to master.

### Cash model decisions
- No external payment gateway. Payments are CASH (driver-collected, driver confirms receipt, 75/25 settlement) or WALLET (instant internal deduction).
- Wallet top-ups are reconciliation requests, never unconditional balance mints.

### Backend changes
- **Wallet top-up reconciliation** (`schema.prisma`, `wallet.routes.ts`, `admin.routes.ts`, migration `20260728120000_wallet_topup_requests`): rider creates a PENDING `WalletTopUp`, pays an agent cash, admin confirms (`POST /admin/wallet-topups/:id/confirm` credits balance + writes a `WalletTransaction` ledger row) or rejects (no balance change). New rider endpoint `GET /wallet/topups`; admin `GET /admin/wallet-topups`.
- **Suspension expiry scheduler** (`index.ts`): `processExpiredSuspensions` runs at startup + hourly to auto-lift expired temporary suspensions (BusinessRules cron rule), with `clearInterval` on shutdown.
- **Rating → suspension re-check** (`trip.routes.ts`): a rider rating now re-runs `checkAndApplyAutoSuspension` for the rated driver, since a new rating can drop a driver below the 3.0 threshold mid-cycle.

### Wiki sync (source of truth)
- `Payments.md` rewritten to the cash/wallet model (no gateway, no webhook).
- `Wallet.md` rewritten around the top-up reconciliation flow + `WalletTopUp` model.
- `BusinessRules.md` wallet rules refined (top-up reconciliation; balance never minted without confirmation).
- `DecisionLog.md` ADR-0007 (Defer Stripe) superseded by ADR-0013 (Remove Stripe — Cash-on-Delivery Only).
- `Roadmap.md` + `index.md` card→cash drift fixed; V1 CashPayments + Wallet checked off.

### CI fixes (`.github/workflows/ci.yml`)
- Trigger was `branches: [main]` but the repo default is `master` → CI never ran. Fixed to `master`.
- Quality job type-checked/built without generating the Prisma client → added `npm run db:generate -w @ubercole/backend` before typecheck/build.
- `npx prisma generate -w …` passed an npm workspace flag to prisma (exit 1) → use `npm run db:generate -w @ubercole/backend` and `prisma migrate deploy --schema apps/backend/prisma/schema.prisma`.

### Verification
- Backend tests 34/34 green (auth test isolation fixed: cleanup by `@test.com` domain + test phone). Lint + typecheck + build + security all pass in CI.
- PR #1 (`feat/matching-routes-e2e-dispatcher`) merged to `master` as squash commit `b73037e`.

---

## 2026-07-12 — Pricing Engine + Promotions + Payments + Admin API + Auto-Charge | Loop Iteration (Part 2)

**Summary:** Closed the remaining MVP gaps: implemented the full fare formula from wiki/BusinessRules.md, wired promo validation + atomic locking into trip creation, added Stripe-based card payments + cash + refund, added trip completion with auto-charge, and implemented admin trip list + user detail endpoints.

### Pricing engine (`services/pricing.service.ts` + `routes/pricing.routes.ts`)
- Haversine distance (meters) + duration estimate at 30 km/h average
- Per-vehicle-type pricing rules (baseFare, perKmRate, perMinRate, bookingFee, minFare)
- Night surcharge window (22:00–05:00 default, configurable per rule)
- Surge multiplier: bounding-box check against `SurgeZone` GeoJSON polygons; capped at `maxSurgeMultiplier`
- **Surge disabled for new users** (first 3 trips per BusinessRules.md)
- `POST /pricing/estimate` — public endpoint
- `POST /pricing/promo/validate` — fare + promo combo estimate
- Tests: 13 unit tests (haversine, min fare, surge logic, surge cap, new-user suppression, promo validation)
- **0 typecheck errors, 0 lint errors**

### Promotions integration (`services/promotions.service.ts` + `routes/promotion.routes.ts`)
- `validatePromo`: full BusinessRules validation (PERCENTAGE/FIXED/FREE_RIDE, per-user limit, global cap, vehicle eligibility, min fare, first-trip conflict)
- `lockPromoForUser`: atomic `UsedPromotion` creation + `usesCount` increment (called inside `$transaction` with `Trip` creation)
- `redeemPromo`: stub for V1 explicit redemption tracking
- `createPromotion` / `listPromotions`: admin CRUD helpers
- New endpoints:
  - `POST /promotions/validate` — rider pre-trip validation
  - `GET /promotions/lookup/:code` — public existence check
  - `GET/POST/PATCH/DELETE /promotions` — admin CRUD
- `trip.routes.ts` now calls `validatePromo` + `lockPromoForUser` during trip creation
- `calculateFareEstimate` split: raw fare only (no promo handling); promotions layered on top by the caller
- **0 typecheck errors, 0 lint errors**

### Payments (`services/payments.service.ts` + `routes/payment.routes.ts`)
- `chargeTrip`: CARD (Stripe PaymentIntent), CASH (PENDING record), WALLET (V1 stub)
- `calculateSettlement`: 75% driver earning, 25% platform fee
- `handleStripeWebhook`: async Stripe event processing
- `refundTrip`: Stripe refund + REFUNDED status
- `getTripPaymentSummary`: receipt data for rider/driver
- Idempotent: returns `PAYMENT_ALREADY_PROCESSED` if already SUCCESS
- Installed `stripe` npm package
- New endpoints:
  - `POST /payments/charge` — charge a completed trip
  - `POST /payments/webhook` — Stripe webhook
  - `GET /payments/:tripId` — payment summary
  - `POST /payments/:tripId/refund` — admin refund
- Tests: 9 unit tests
- **0 typecheck errors, 0 lint errors**

### Admin API expansion (`routes/admin.routes.ts`)
- `GET /admin/users/:id` — user detail with rider/driver profiles
- `GET /admin/trips` — all trips (admin unfiltered view), includes rider + payment summary
- Removed `as any` casts in favor of explicit type annotations where possible

### Trip completion + auto-charge (`routes/trip.routes.ts`)
- `POST /trips/:id/complete` — driver only, status must be IN_PROGRESS
  - Sets trip status to COMPLETED with `completedAt`
  - Auto-charges via `chargeTrip` (CARD = Stripe charge, CASH = PENDING record)
  - Returns trip + payment status summary
- Full lifecycle now: `REQUESTED → MATCHING → MATCHED → DRIVER_ARRIVING → IN_PROGRESS → COMPLETED`

### Backend test results
- `pricing.service.test.ts`: 13/13 ✅
- `payments.service.test.ts`: 9/9 ✅
- Total: **22 unit tests passing**

### Commit counts (cumulative, session-031 through this iteration)
1. `feat(frontend): scaffold all 4 apps`
2. `docs(wiki): log frontend scaffolds completion`
3. `chore(ts+eslint): harden strict-mode typing + fix path aliases`
4. `feat(admin-web+backend): route-group dashboard scaffolding + backend tooling`
5. `feat(pricing): implement full fare calculation engine with surge + promo support`
6. `feat(promotions): integrate promo validation + locking into trip flow`
7. `feat(payments): Stripe card charge + cash + refund with settlement`
+ this commit.

---

## 2026-07-13 — Frontend Wiring + Maps Service + MVP Closeout | Iteration Summary

### Frontend wiring (all 4 apps → real backend API)

**Admin-web** (`84fd4e2`):
- Dashboard: live KPIs from `GET /admin/stats` (30s auto-refresh via React Query)
- New Trips page: `GET /admin/trips` with pagination + status filter + badges
- API client: fix corrupted `Authorization: *** ${token}` → `Bearer ${token}`

**Dispatcher-web** (`84fd4e2`):
- ActiveRidesPanel: fetch initial list from `GET /trips?status=active`
- Real-time updates via Socket.IO `trip:status` events (auto-add/remove from panel)
- API client: same auth header fix

**Rider-mobile** (`84fd4e2`):
- New `fare-estimate.tsx`: calls `POST /pricing/estimate`, shows full breakdown (base, distance, time, booking fee, surge)
- New `request-ride.tsx`: calls `POST /trips`, shows trip ID + fare + promo discount
- API client: same auth header fix

**Driver-mobile** (`84fd4e2`):
- Dashboard: "Complete Trip" button calls `POST /trips/:id/complete`, shows earnings
- Trips tab: FlatList from `GET /trips` with status badges + pull-to-refresh
- API client: same auth header fix

### Maps service (`6d9b2a1`)

**`maps.service.ts`** (175 lines):
- `forwardGeocode(query)`: Photon `/api` → GeoFeature[] with lat/lng
- `reverseGeocode(lat, lon)`: lat/lng → display name + city/country
- `getRoute(fromLat, fromLon, toLat, toLon)`: OSRM driving route → distance (m) + duration (s)
- `haversineDistance()`: fallback when OSRM unavailable
- `MapsServiceError`: typed errors with `service` + `statusCode` for 502 mapping
- All HTTP calls use `AbortSignal.timeout(5_000)` for 5s timeout

**`maps.routes.ts`** (110 lines):
- `GET  /api/v1/maps/geocode?q=...&limit=5` (forward geocoding)
- `GET  /api/v1/maps/geocode?lat=&lon=&reverse=1` (reverse geocoding)
- `POST /api/v1/maps/route { fromLat, fromLon, toLat, toLon }` → `{ distanceMeters, durationSeconds }`
- Registered in `index.ts` under prefix `/api/v1/maps`

### Verification (final state)

| Check | Result |
|-------|--------|
| Backend tsc (strict mode) | 0 errors ✅ |
| Admin-web tsc | 0 errors ✅ |
| Dispatcher-web tsc | 0 errors ✅ |
| Rider-mobile tsc | 0 errors ✅ |
| Driver-mobile tsc | 0 errors ✅ |
| ESLint (`--quiet`) | 0 errors ✅ |
| Backend unit tests | 22/22 passing ✅ |
| Working tree | clean ✅ |

### Commits (session 032 cumulative — 9 total)

1. `feat(frontend): scaffold all 4 apps`
2. `docs(wiki): log frontend scaffolds completion`
3. `chore(ts+eslint): harden strict-mode typing + fix path aliases`
4. `feat(admin-web+backend): route-group dashboard scaffolding + backend tooling`
5. `feat(pricing): implement full fare calculation engine with surge + promo support`
6. `feat(promotions): integrate promo validation + locking into trip flow`
7. `feat(payments): Stripe card charge + cash + refund with settlement`
8. `feat(admin+trip): admin user/trip endpoints, trip completion with auto-charge`
9. `feat(frontend): wire all 4 apps to real backend API endpoints`
10. `feat(maps): Photon geocoding + OSRM routing service`

### MVP checklist (per Roadmap.md)

All 14 MVP items now checked off. Promotions pulled forward from V1 and completed.

---

## 2026-07-19 — Local dev unblock + first end-to-end smoke test green | Sessions 031-033 resume

**Summary:** Resumed from session 033 (debugging marathon that left 20 modified/untracked files uncommitted). Brought the backend up against local Docker Postgres + system Redis, ran the first fully-automated end-to-end smoke test (all 7 steps green), verified admin-web + dispatcher-web render against the live backend, and committed everything as `2da165e`.

### Root cause of session 033's slowness
`tsx watch` does not auto-load `.env`, so `PrismaClient` instantiated with `env("DATABASE_URL")` saw an empty environment — every health-check that touched Postgres returned 503. Fixed by switching the dev script to `tsx watch --env-file=.env src/index.ts`. One line, no behavior change for `npm run build` / `tsx src/index.ts` flows.

### Smoke test — fully automated end-to-end (`scripts/smoke-test.sh`)
Previously required a manual `psql` step + `read -r` pause. Now:
- On start, cancels any pre-existing active trips for the seeded rider (idempotent reruns).
- Auto-assigns an APPROVED driver and moves the trip to `IN_PROGRESS` via `psql`.
- Strips the Prisma `?schema=public` query param before passing `DATABASE_URL` to `psql` (psql rejects unknown query params).

**End-to-end run (real curl output):**

| Step | Endpoint | Result |
|------|----------|--------|
| 1. Rider login | `POST /api/v1/auth/login` | JWT issued, role=RIDER |
| 2. Pricing estimate | `POST /api/v1/pricing/estimate` | $21.44 (base $1.50 + 15.64 km $13.29 + 31 min $5.65 + booking $1.00) |
| 3. Create trip | `POST /api/v1/trips` | status=MATCHING, fareEstimate=$21.44 |
| 4. Trip detail | `GET /api/v1/trips/:id` | returned (driverId null, waiting) |
| 5. Auto-assign | `psql UPDATETrip` | status=IN_PROGRESS, driverId set |
| 6. Driver completes | `POST /api/v1/trips/:id/complete` | status=COMPLETED, completedAt set |
| 7. Rider rates | `POST /api/v1/trips/:id/rate` | rating stored, score=5 |

### Web frontend verification (against live backend)
- **admin-web :3011** (port 3000 was taken by an unrelated IWIM-Platform Next.js app — started admin-web on 3011 instead, no code change needed):
  - `/login` → 200, renders "UberCole Admin" with seed creds pre-filled
  - `/` (no auth) → 307 redirect to `/login` (Next.js middleware working)
  - Login API → `accessToken` + `user.role=ADMIN`
  - `GET /api/v1/admin/stats` → `{totalUsers:1, tripsToday:1, revenueToday:0}` (matches the smoke-test trip we just completed)
- **dispatcher-web :3010**:
  - `/` → 200, title "UberCole Dispatcher"
  - `GET /api/v1/trips?limit=5` → 3 historical trips, latest COMPLETED $21.44

### Other changes bundled in `2da165e`
- `apps/admin-web/src/lib/api-client.ts`: auto-refresh on 401 via `POST /auth/refresh`, cookie + localStorage token sync, redirect to `/login` on refresh failure.
- `apps/dispatcher-web/src/components/dispatch-map.tsx`: graceful WebGL fallback panel ("Map unavailable — active rides shown in the panel →") when `new maplibregl.Map()` throws.
- `apps/rider-mobile/babel.config.js` + `apps/driver-mobile/babel.config.js`: `reanimated: false` (we don't use Reanimated; SDK 51 + babel-preset-expo@11 auto-loads `react-native-worklets/plugin` which throws `Unknown option: .visitor`).
- `apps/rider-mobile` + `apps/driver-mobile package.json`: removed `react-native-reanimated` dependency (auto-installed as transitive, never imported).
- `apps/rider-mobile/src/lib/auth.ts`: `eslint-disable-next-line @typescript-eslint/no-unused-vars` for `secureSet` / `secureDelete` (helpers kept for future use; tokens flow through `api-client.ts`).
- `.gitignore`: `.next/`, `next-env.d.ts`, `.expo/`, `cookies.txt` (build artifacts were showing as untracked).

### Commits (cumulative — 13 total on `master`)

| # | Hash | Scope |
|---|------|-------|
| 1 | `f2e95a6` | feat(frontend): scaffold 4 apps |
| 2 | `a961ca3` | chore(ts+eslint): strict-mode hardening |
| 3 | `c1c7762` | feat(admin-web+backend): dashboard scaffold |
| 4 | `d1d6c39` | feat(pricing): full fare engine |
| 5 | `e62d708` | feat(promotions): validate + lock + trip wiring |
| 6 | `f3a8c91` | feat(payments): Stripe + cash + refund |
| 7 | `7e67bf8` | feat(admin+trips): admin endpoints + auto-charge |
| 8 | `84fd4e2` | feat(frontend): wire 4 apps to real API |
| 9 | `6d9b2a1` | feat(maps): Photon + OSRM |
| 10 | `ad83e62` | docs(wiki): MVP closeout KB update |
| 11 | `40ddf03` | feat(rider-mobile): geocoding wire-up |
| 12 | `bf2177b` | fix(web): expo-secure-store → localStorage + maplibre-gl + driver babel |
| 13 | `2da165e` | fix(dev): unblock local MVP run + e2e smoke test |

### Remaining work (non-MVP-blocking; deferred to V1/V2)

| Priority | Task | Notes |
|----------|------|-------|
| 🟡 | Docker Compose full-stack | Photon/OSRM/Valhalla containers; current setup uses local Postgres + system Redis + haversine fallback for maps |
| 🟡 | Mobile Metro verification | babel configs fixed; `expo start --web` not re-tested this session |
| 🟢 V1 | Wallet top-up / withdrawal | schema exists; no endpoints |
| 🟢 V1 | Push notifications (FCM/SMS) | routes stubbed |
| 🟢 V1 | Dispatcher manual override | UI panel exists, no override button |
| 🟢 V1 | Multi-zone dispatch fallback | matching.worker does single radius |
| 🟢 V2 | In-app messaging, support tickets, offline sync | not started |

### Bottom line

**MVP is demonstrably complete and reproducible.** A fresh checkout + Docker Postgres + system Redis + `npm run dev` + `bash scripts/smoke-test.sh` produces a green 7-step end-to-end run in under a minute. **


---

## 2026-07-28 (cont. 4) — V1 Pricing + Promotions + Admin + Analytics

**Summary:** Completed the remaining V1 deliverables: dynamic supply/demand surge pricing, referral code system, admin surge zone CRUD + user ban, and analytics KPI dashboard.

**Changes:**

**Pricing (dynamic surge):**
- `apps/backend/src/services/surge.service.ts` — NEW: Redis GEO supply/demand ratio → dynamic multiplier (dampened curve, [1.0, 2.5] clamp)
- `apps/backend/src/services/pricing.service.ts` — integrated dynamic surge, final surge = max(zoneSurge, dynamicSurge)
- `apps/backend/src/routes/trip.routes.ts` — registerDemand/removeDemand wired into trip lifecycle
- `apps/backend/src/workers/matching.worker.ts` — removeDemand on match/no-driver
- `apps/backend/src/routes/pricing.routes.ts` — pass redis to fare estimate

**Promotions (referral):**
- `apps/backend/src/services/referral.service.ts` — NEW: ensureReferralCode + applyReferral
- `apps/backend/prisma/schema.prisma` — User.referralCode (unique) + RiderProfile.referredBy
- `apps/backend/src/routes/auth.routes.ts` — referral on register, POST /apply-referral, GET /me returns referralCode

**Admin (surge zones + ban):**
- `apps/backend/src/routes/admin.routes.ts` — surge zone CRUD (GET/POST/PATCH/DELETE), user ban/unban, analytics endpoint
- `apps/admin-web/src/app/(dashboard)/surge-zones/page.tsx` — NEW: surge zone management UI
- `apps/admin-web/src/components/sidebar.tsx` — added Surge Zones + Analytics nav items

**Analytics (KPI dashboard):**
- `apps/backend/src/routes/admin.routes.ts` — GET /admin/analytics (comprehensive KPI + breakdowns, 24h/7d/30d ranges)
- `apps/admin-web/src/app/(dashboard)/analytics/page.tsx` — NEW: KPI cards, range selector, breakdown panels

**Wiki:**
- Pricing.md — dynamic surge section + formula update
- Promotions.md — referral system section
- Admin.md — full API table with all endpoints
- Analytics.md — KPI endpoint docs + frontend reference
- Roadmap.md — all V1 items checked off (Promotions, Pricing, Admin, Analytics)
