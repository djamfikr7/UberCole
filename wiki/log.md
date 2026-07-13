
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
