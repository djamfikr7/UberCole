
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
