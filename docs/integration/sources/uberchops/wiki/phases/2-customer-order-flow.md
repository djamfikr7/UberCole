# Phase 2 — Customer order flow (browse → cart → checkout → tracking)

> **Goal:** the customer can place an order end-to-end. Payment defaults to
> **Cash on Delivery via BARIDI Mob**. The customer sees live tracking.
> No vendor or rider interactions yet (those land in Phase 3).
> **Status: ✅ done** (2026-06-21).

## What shipped

| Endpoint | Status |
|---|---|
| `POST /orders` | ✅ (customer scope; money/Int guard; item snapshot) |
| `GET /orders` | ✅ (scoped by role: customer own, vendor rest, rider available/assigned, admin all) |
| `GET /orders/:id` | ✅ (scope-checked) |
| `POST /orders/:id/cancel` | ✅ (only while PENDING) |
| `POST /payments/intent` | ✅ returns `{ provider: "baridi", clientSecret: "cod_<orderId>" }` |
| `POST /payments/cod/confirm` | ✅ (rider-side, flips paymentStatus → SUCCESSFUL) |
| `POST /payments/baridi/settlement` | ✅ (records Settlement row; verifies amount) |
| `GET /riders/me` | ✅ (auto-creates profile if missing) |
| `PATCH /riders/me/online` | ✅ |
| `POST /riders/me/location` | ✅ (with `lastLocationAt`) |
| `GET /riders/available-orders` | ✅ (sorted by distance; 15% platform fee on payout) |
| `GET /geo/search` | ✅ (Nominatim, ≤ 1 req/s) |
| `GET /geo/route` | ✅ (OSRM, returns GeoJSON LineString) |
| `GET /geo/reverse` | ✅ (Nominatim) |
| `POST /uploads` | ✅ (5 MB jpg/png/webp; served at `/storage/<key>`) |
| `POST /admin/restaurants/:id/accept` | ✅ |
| `POST /admin/restaurants/:id/reject` | ✅ |

| Screen | Status |
|---|---|
| [[../screens/customer/05-home]] | ✅ (cart-aware: sticky bar appears once you add) |
| [[../screens/customer/06-restaurant-detail]] | ✅ full (add-to-cart, sold-out pill, sticky bar) |
| [[../screens/customer/07-cart]] | ✅ (stepper, delivery speed, totals) |
| [[../screens/customer/08-checkout]] | ✅ **BARIDI default + card disabled** |
| [[../screens/customer/09-orders-history]] | ✅ (status pills) |
| [[../screens/customer/10-order-tracking]] | ✅ (REST + 5 s polling; WS in Phase 3) |

## Visual proof (2026-06-21)

| Step | Artefact | What it shows |
|---|---|---|
| 1. Home | [[../artefacts/phase-2/mobile-01-home.png]] | "Hello, Sarah 👋", location row + Orders link + Sign out, 3 restaurant cards |
| 2. Restaurant detail | [[../artefacts/phase-2/mobile-02-restaurant-detail.png]] | Hero placeholder, hours, 6 dishes with `+ Add` buttons |
| 3. With cart | [[../artefacts/phase-2/mobile-03-with-cart.png]] | Same screen + floating "View cart (2) · 935 دج ›" bar |
| 4. Cart | [[../artefacts/phase-2/mobile-04-cart.png]] | Steppers, Remove, delivery speed (Standard selected), DZD totals (850 + 0 + 85 = 935) |
| 5. Checkout | [[../artefacts/phase-2/mobile-05-checkout-BARIDI.png]] | **Cash on Delivery (BARIDI Mob)** selected (mint-green "Default" pill), Card payment disabled ("Soon"), DZD totals |
| 6. Tracking | [[../artefacts/phase-2/mobile-06-tracking.png]] | Order ID, amber PENDING pill, stepper with Placed active, items, totals |

## Tests

**37/37 vitest pass** (`pnpm --filter @uberchops/api test`):

- 12 auth
- 11 restaurants (+ admin role gating)
- **8 orders** (snapshot, money/Int, scope, cancel, PENDING → REJECTED)
- **6 payments** (BARIDI intent, role gating, confirm-cash, cash-mismatch 422, settlement, settlement-mismatch 422)

## Files added in Phase 2

### Backend
- `services/api/src/lib/money.ts` — integer-DZD guards + totals computation
- `services/api/src/lib/payments.ts` — `PaymentsService` interface + `BaridiPayments` + `FakePayments` + `PaymentsError` + factory
- `services/api/src/lib/maps.ts` — `MapsService` + `OsmMaps` (Nominatim + OSRM)
- `services/api/src/routes/orders.ts` — POST/GET/GET:id/cancel with state machine
- `services/api/src/routes/payments.ts` — `/payments/{intent,cod/confirm,baridi/settlement}`
- `services/api/src/routes/riders.ts` — `/riders/{me,me/online,me/location,available-orders}`
- `services/api/src/routes/geo.ts` — `/geo/{search,route,reverse}`
- `services/api/src/routes/uploads.ts` — multipart to local disk
- `services/api/src/routes/restaurants.ts` (extended) — `/admin/restaurants/:id/{accept,reject}`
- `services/api/src/server.ts` (extended) — static `/storage/` via `@fastify/static`
- `services/api/tests/orders.test.ts`
- `services/api/tests/payments.test.ts`

### Mobile (apps/mobile)
- `lib/cart-store.ts` — AsyncStorage-backed cart with totals()
- `lib/api.ts` (unchanged interface, fixed defaults)
- `app/cart.tsx` — steppers + delivery speed + DZD totals
- `app/checkout.tsx` — **BARIDI Mob default + card disabled** + totals + Place order
- `app/orders/index.tsx` — orders history with status pills
- `app/orders/[id].tsx` — stepper + items + COD payment status + 5 s polling
- `app/restaurant/[id].tsx` (extended) — add-to-cart + sticky cart bar
- `app/home.tsx` (extended) — Orders link
- `components/ui.tsx` — added `Brand`, `Tagline`, `InlineError`
- `uc-phase2.mjs` — visual-test flow

## Live curl evidence (BARIDI end-to-end)

```text
1. POST /auth/login (admin) → 200
2. POST /admin/restaurants/:id/accept → 200, status="ACCEPTED"
3. POST /orders (customer, items=[{dishId,qty}]) → 201
   paymentMethod="COD" paymentStatus="UNCONFIRMED" orderStatus="PENDING"
   totalCents=2420 (subtotal 2200 + delivery 0 + service 220)
4. POST /payments/intent → { clientSecret: "cod_<id>", provider: "baridi" }
5. POST /payments/cod/confirm (assigned rider) → { paymentStatus: "SUCCESSFUL" }
6. GET /orders/:id → paymentStatus="SUCCESSFUL" cashCollectedCents=2420
7. POST /payments/baridi/settlement → 201 { settlementId: "…" }
8. POST /payments/baridi/settlement wrong amount → 422 SETTLEMENT_MISMATCH
```

## Honest gaps

- **`@fastify/multipart` + `@fastify/static`** had to be imported as
  top-level ESM imports (not `await import(...)`) because the CJS modules
  don't expose an `exports` field; ESM dynamic import fails for them.
- **Address capture flow in checkout** — `getUser` from auth-store may
  return a stale user object (no address). Checkout re-fetches `/auth/me`
  on Place Order to ensure the address is current.
- **Cart-store re-export** — `getUser` was re-exported through cart-store
  which caused a circular import ("getUser is not a function"). Fixed by
  importing directly from `auth-store` in `checkout.tsx` and `orders/[id].tsx`.
- **Order tracking uses 5 s polling**, not WebSockets. Phase 3 will switch
  to Socket.IO subscriptions on `order:<id>` rooms.
- **Map placeholder** on tracking screen. Phase 3 will add Leaflet + OSM
  tiles with the rider polyline.

## Cross-links

- [[../golden-path]] steps 1–10 (COD addendum at 10/13/15/16).
- [[../specs/payments]] · [[../specs/api#4-orders]] · [[../specs/api#5-riders]]
  · [[../specs/api#6-payments]] · [[../specs/api#7-geo]] · [[../specs/api#8-uploads]]
  · [[../specs/data-model#3-state-machines]] · [[../adapters/payments]].
- [[../phases/3-vendor-rider-realtime]] — next: vendor accept/reject, rider
  claim/pickup/deliver, WebSockets, BARIDI Mob settlement UI.