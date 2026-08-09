# Module: Loyalty Tiers — Privileges for Riders & Drivers (P04)

**Status:** Implemented (2026-08-09)
**Backend:** `apps/backend/src/routes/loyalty.routes.ts` (tiers + heatmap),
wired into `trip.routes.ts` (distance gate + fee discount),
`pricing.service.ts` (booking-fee reduction), `payments.service.ts` (driver bonus)
**Frontend:** rider `loyalty.tsx`, driver dashboard tier card, admin `/loyalty`
**Data:** `LoyaltyTier` (role, tier, thresholds, benefits)

## Purpose

Usage-based loyalty: riders and drivers earn a tier (BRONZE → SILVER → GOLD →
PLATINUM) from their rating, 30-day trip count and (riders) 30-day spend.
Each tier unlocks privileges — longer trips, booking-fee discounts, demand
heatmap, wallet rewards for riders; payout bonuses and heatmap for drivers.

## Tier computation (`computeUserTier`)

- Aggregates per role: `ratingAvg` (RiderProfile/DriverProfile), trips completed
  in the last 30 days, spend = Σ `fareFinal` (riders only).
- The **highest qualifying** tier wins (all thresholds must be met).
- Default ladder seeds on first use (idempotent upsert, no migration):
  - RIDER: BRONZE (30 km) → SILVER (4.2★/5 trips/3000 DA → 5% fee, 60 km, 1%)
    → GOLD (4.4★/15/10000 → 10%, 150 km, heatmap, 2%) → PLATINUM (4.6★/30/25000 → 15%, 500 km, heatmap, 3%)
  - DRIVER: BRONZE → SILVER (4.3★/20 trips → 3% bonus) → GOLD (4.5★/60 → 5%, heatmap)
    → PLATINUM (4.7★/120 → 8%, heatmap). Driver `rewardPct` doubles as payout bonus.
- Admins can re-tune thresholds/benefits via `POST /admin/loyalty/tiers` (upsert).

## Privileges wired into business logic

| Privilege | Where enforced |
|---|---|
| Booking-fee reduction % | `calculateFareEstimate(..., bookingFeeDiscountPct)` — applied to the booking fee line before subtotal |
| Max trip distance (km) | `POST /trips` → haversine gate → `403 TRIP_DISTANCE_EXCEEDS_TIER` with `details{allowedKm, requestedKm, currentTier}` |
| Demand heatmap | `GET /maps/heatmap` — GeoJSON points of last-24h completed trips; 403 `HEATMAP_REQUIRES_TIER` below GOLD (riders); ADMIN/DRIVER-GOLD+ allowed |
| Driver payout bonus | `chargeTrip` — base 75/25 split + `rewardPct` of fare from the platform fee (e.g. 2% → driver 77%) |
| Wallet reward % (riders) | exposed in `/loyalty/me` benefits; cashback credit is a V1 hook (transaction type `wallet.cashback` reserved) |

## Endpoints

| Method | Path | Access |
|---|---|---|
| GET | `/loyalty/me` | any user → `{tier, benefits, stats, role}` |
| GET | `/admin/loyalty/tiers` | ADMIN |
| POST | `/admin/loyalty/tiers` | ADMIN (upsert) |
| GET | `/maps/heatmap` | ADMIN / GOLD+ (riders) / GOLD+ (drivers) |

## Clients

- **Rider** — `loyalty.tsx` screen: tier hero card + ladder, stats, benefits,
  gated heatmap tile. Entry from home "More services" grid.
- **Driver** — dashboard tier card (tier name, payout bonus %, heatmap flag).
- **Admin** — `/loyalty` page: inline-editable tier table (blur to save) + SOS queue.

## Verification

- E2E Part C: tier computation (BRONZE/30 km), admin list (8 rows) + admin-gate,
  heatmap gating (403 BRONZE / 200 admin), distance gate (40 km → 403,
  short ride → 201 with tier info). **All pass (59/59 suite).**
- Smoke test: settlement unchanged at default tiers (75/25 exact).
- Browser pass: rider loyalty screen, driver tier card, admin tier table render.
