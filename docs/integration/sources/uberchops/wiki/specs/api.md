# API surface

> **All routes live in `services/api/src/routes/`.** One file per resource,
> ≤ 150 lines. Every route has a JSON Schema for request + response
> (validation is free with Fastify). Errors are
> `{ error: { code, message, details? } }` with a proper HTTP status.
>
> The OpenAPI spec is generated from these schemas at
> `services/api/openapi.json` and consumed by codegen for the mobile +
> admin clients (`apps/mobile/lib/api.ts`, `apps/admin/src/api.ts`).

## 0. Conventions

| | |
|---|---|
| Base URL | `http://localhost:3000` (dev) |
| Content-Type | `application/json` (multipart for `/uploads`) |
| Auth | `Authorization: Bearer <jwt>` (mobile); httpOnly cookie (web) |
| CORS | `CORS_ORIGINS` env, default `http://localhost:5173,http://localhost:8081` |
| IDs | `cuid()` strings |
| Money | integer DZD in field names like `*Cents` (see [[../specs/data-model]] §5) |
| Time | UTC in/out; client formats to `Africa/Algiers` |
| Error | `{ "error": { "code": "STRING_CODE", "message": "...", "details": {}? } }` |

## 1. Auth — `/auth/*`

| Method | Path | Body | Returns | Auth | Status |
|---|---|---|---|---|---|
| POST | `/auth/signup` | `{ email, password, userType, firstName, lastName, phone, address? }` | `{ accessToken, refreshToken, user }` | none | 201 / 409 |
| POST | `/auth/login` | `{ email, password }` | `{ accessToken, refreshToken, user }` | none | 200 / 401 |
| POST | `/auth/refresh` | `{ refreshToken }` | `{ accessToken }` | none | 200 / 401 |
| POST | `/auth/logout` | — | `204` | required | 204 |
| GET | `/auth/me` | — | `{ user }` | required | 200 |

Notes:
- `password` is bcrypt-hashed at cost 12 before insert.
- `address` (customer only) is captured on signup, see [[../screens/customer/03-signup-form]] and [[../screens/customer/04-address-capture]].
- Refresh tokens are rotated (old one revoked) on every `refresh`.
- The `userType` is locked at signup; a vendor cannot later become a rider.

See [[../specs/auth]] for the full JWT spec.

## 2. Restaurants — `/restaurants/*`

| Method | Path | Auth | Body | Returns |
|---|---|---|---|---|
| GET | `/restaurants` | none | query: `?lat=&lng=&status=accepted&category=&q=` | `{ restaurants: Restaurant[] }` (with distance) |
| GET | `/restaurants/:id` | none | — | `{ restaurant, menu: Dish[] }` |
| POST | `/restaurants` | vendor | `RestaurantCreate` | `{ restaurant }` (`status=pending`) |
| PATCH | `/restaurants/:id` | owner-vendor or admin | partial `Restaurant` | `{ restaurant }` |
| GET | `/restaurants/:id/dishes` | none | — | `{ dishes: Dish[] }` |
| POST | `/admin/restaurants/:id/accept` | admin | — | `{ restaurant }` |
| POST | `/admin/restaurants/:id/reject` | admin | `{ reason? }` | `{ restaurant }` |

Query params on `GET /restaurants`:
- `lat`, `lng` (optional) — when provided, results are filtered to `deliveryRadiusKm` and sorted by `distanceKm`.
- `status` (default `accepted` for customer) — vendor and admin can use others.
- `category` — filter by the most common category in the restaurant's menu.
- `q` — substring match on `name` or `description`.

## 3. Dishes — `/dishes/*`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/dishes` | vendor (owner of `restaurantId`) | creates dish |
| PATCH | `/dishes/:id` | vendor-owner | partial update |
| DELETE | `/dishes/:id` | vendor-owner | hard delete (rare) |
| PATCH | `/dishes/:id/sold-out` | vendor-owner | body `{ isSoldOut: bool }` |

## 4. Orders — `/orders/*`

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| POST | `/orders` | customer | `{ restaurantId, items: [{ dishId, qty }], deliveryAddress, deliveryLat, deliveryLng, deliverySpeed, paymentMethod }` | Creates order with `paymentStatus=UNCONFIRMED`, `orderStatus=PENDING` |
| GET | `/orders` | any role | query: `?status=&from=&to=` | Scoped by role: customer (own), vendor (their restaurant), rider (assigned + available), admin (all) |
| GET | `/orders/:id` | customer (own) / vendor (own restaurant) / rider (assigned) / admin | — | Full order with items, status, payment |
| POST | `/orders/:id/accept` | vendor-owner | — | `PENDING → ACCEPTED` |
| POST | `/orders/:id/reject` | vendor-owner | `{ reason? }` | `PENDING → REJECTED` |
| POST | `/orders/:id/ready` | vendor-owner | — | `ACCEPTED → OUT_FOR_DELIVERY` (triggers dispatch) |
| POST | `/orders/:id/claim` | rider (online, not blocked) | — | `OUT_FOR_DELIVERY → DELIVERING`, assigns rider |
| POST | `/orders/:id/pickup` | assigned rider | — | `DELIVERING` → records pickup time, ETA starts |
| POST | `/orders/:id/deliver` | assigned rider | `{ cashCollectedCents? }` (COD only) | `DELIVERING → COMPLETED`, COD confirmation if applicable |
| POST | `/orders/:id/cancel` | customer (only while PENDING) | `{ reason? }` | `PENDING → REJECTED`, no payment charged |

Order creation side-effects:
- Items are snapshotted: `priceCentsAtPurchase`, `nameAtPurchase`.
- `subtotalCents` = sum(item.priceCentsAtPurchase × qty)
- `deliveryFeeCents` = 0 for STANDARD, `priorityFeeCents` for PRIORITY (computed from `deliveryDistanceKm` via `/geo/route`).
- `serviceFeeCents` = `round(subtotalCents * 0.10)` (10 %, configurable via env).
- `totalCents` = sum.
- WebSocket event `order:created` is emitted to `restaurant:<id>` room.

## 5. Riders — `/riders/*`

| Method | Path | Auth | Body | Notes |
|---|---|---|---|---|
| GET | `/riders/me` | rider | — | `{ rider, user, isOnline, location }` |
| PATCH | `/riders/me/online` | rider | `{ isOnline: bool }` | Broadcasts `rider:online` to admin room |
| POST | `/riders/me/location` | rider | `{ lat, lng }` | Updates `lastLocationAt`, broadcasts to active customers if `DELIVERING` |
| GET | `/riders/available-orders` | rider (online) | query: `?lat=&lng=` | `OUT_FOR_DELIVERY` orders, sorted by distance |
| POST | `/admin/riders/:id/block` | admin | `{ reason? }` | Sets `isBlocked=true` |
| POST | `/admin/riders/:id/unblock` | admin | — | Sets `isBlocked=false` |

## 6. Payments — `/payments/*`

> See [[../specs/payments]] for the adapter spec. The COD / BARIDI Mob path is
> the default; the endpoints below are the **only** ones the rest of the
> codebase calls — they are stable across `fake`, `baridi`, and `stripe` tiers.

| Method | Path | Auth | Body | Returns / Notes |
|---|---|---|---|---|
| POST | `/payments/intent` | customer (owner of order) | `{ orderId }` | `{ clientSecret, provider: "fake"|"baridi"|"stripe" }`. With BARIDI tier, the "intent" is just an acknowledgement — the actual cash moves on delivery. |
| POST | `/payments/cod/confirm` | assigned rider | `{ orderId, cashCollectedCents }` | `{ paymentStatus: "SUCCESSFUL" }`. Flips the order's `paymentStatus`. |
| POST | `/payments/baridi/settlement` | rider | `{ amountCents, baridiReference, note? }` | `{ settlement }`. Records the rider's daily RIP transfer. |
| POST | `/admin/payments/settlements` | admin | query: `?from=&to=&riderId=` | `{ settlements: Settlement[] }` (for admin reconciliation) |
| POST | `/admin/payments/settlements/:id/verify` | admin | — | Marks `verifiedByAdminId` |
| POST | `/payments/webhook` | provider | raw body | Stripe-only (cloud tier). Verifies signature, flips `paymentStatus`. |

## 7. Geo — `/geo/*`

| Method | Path | Auth | Query | Notes |
|---|---|---|---|---|
| GET | `/geo/search` | any | `?q=&limit=5` | Phase 1: Nominatim. Returns `[{ displayName, lat, lng, type }]` |
| GET | `/geo/route` | any | `?fromLat=&fromLng=&toLat=&toLng=` | Phase 1: OSRM. Returns `{ distanceKm, durationMin, geometry: GeoJSONLineString }` |
| GET | `/geo/reverse` | any | `?lat=&lng=` | Reverse-geocode a coordinate to an address |

## 8. Uploads — `/uploads/*`

| Method | Path | Auth | Body | Returns |
|---|---|---|---|---|
| POST | `/uploads` | vendor or admin | multipart `file` (≤ 5 MB, jpg/png/webp) | `{ url, key }` (e.g. `{ url: "/storage/abc.jpg", key: "abc.jpg" }`) |

Local storage layout:
```
services/api/storage/
  restaurants/<restaurantId>/<key>.<ext>
  dishes/<dishId>/<key>.<ext>
```
Phase 5 (S3): same key layout, served via signed URLs.

## 9. Admin — `/admin/*`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/admin/analytics/overview` | admin | `{ kpis: { revenueCents, orders, activeRestaurants, activeRiders }, chart: [{ date, revenueCents }] }` (30 days) |
| GET | `/admin/restaurants` | admin | Same as `/restaurants` but unfiltered |
| GET | `/admin/restaurants/:id` | admin | Full detail incl. menu, owner, stats |
| POST | `/admin/restaurants/:id/accept` | admin | |
| POST | `/admin/restaurants/:id/reject` | admin | |
| GET | `/admin/riders` | admin | All riders incl. blocked |
| POST | `/admin/riders/:id/block` | admin | |
| POST | `/admin/riders/:id/unblock` | admin | |
| GET | `/admin/transactions` | admin | query `?from=&to=&paymentStatus=&method=` |
| GET | `/admin/transactions.csv` | admin | Same filters; streams CSV |
| GET | `/admin/payments/settlements` | admin | See §6 |

## 10. Health & meta

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ status, service, phase, tier, time }` — Phase 0 acceptance |
| GET | `/` | `{ name, docs, health }` |
| GET | `/openapi.json` | Generated by `@fastify/swagger` in Phase 1 |
| GET | `/metrics` | Prometheus format — Phase 4 |

## 11. Webhook + provider signatures

- `POST /payments/webhook` for Stripe requires raw-body verification.
  In Fastify, add a content-type parser: `app.addContentTypeParser('application/json', { parseAs: 'buffer' }, ...)`.
- `BARIDI Mob` does **not** provide an inbound webhook; the rider app calls
  `POST /payments/baridi/settlement` after they make the RIP in the Algérie
  Poste mobile app and paste the reference.

## 12. Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Body / query failed JSON Schema |
| `UNAUTHORIZED` | 401 | Missing or invalid JWT |
| `FORBIDDEN` | 403 | Authenticated but role mismatch |
| `NOT_FOUND` | 404 | Resource doesn't exist or not visible to this user |
| `CONFLICT` | 409 | e.g. email already taken, vendor already has a restaurant |
| `STATE_TRANSITION_INVALID` | 409 | e.g. trying to claim an order that's not `OUT_FOR_DELIVERY` |
| `RIDER_OFFLINE` | 409 | Trying to claim while offline |
| `RIDER_BLOCKED` | 403 | Trying to claim while blocked |
| `INTERNAL` | 500 | Unexpected; logs the stack server-side, returns generic message |
| `UPSTREAM_FAILURE` | 502 | e.g. Nominatim is down |

## 13. Per-screen implementation trace

Every screen in [[../screens/index]] lists the endpoints it calls. Use this table
as the index when implementing a screen.

| App | Screen | Endpoints |
|---|---|---|
| customer | [[../screens/customer/01-login]] | `POST /auth/login` |
| customer | [[../screens/customer/02-signup-role]] | (no API) |
| customer | [[../screens/customer/03-signup-form]] | `POST /auth/signup` |
| customer | [[../screens/customer/04-address-capture]] | `GET /geo/search`, `PATCH /users/me/address` |
| customer | [[../screens/customer/05-home]] | `GET /restaurants?lat=&lng=` |
| customer | [[../screens/customer/06-restaurant-detail]] | `GET /restaurants/:id`, `GET /restaurants/:id/dishes` |
| customer | [[../screens/customer/07-cart]] | local state |
| customer | [[../screens/customer/08-checkout]] | `POST /payments/intent`, `POST /orders` |
| customer | [[../screens/customer/09-orders-history]] | `GET /orders` |
| customer | [[../screens/customer/10-order-tracking]] | `GET /orders/:id`, WS `order:status`, `rider:location`; `GET /geo/route` |
| vendor | [[../screens/vendor/01-orders]] | `GET /orders?status=accepted`, WS `order:created`; `POST /orders/:id/accept|reject|ready` |
| vendor | [[../screens/vendor/02-create-restaurant]] | `POST /restaurants`, `PATCH /restaurants/:id` |
| vendor | [[../screens/vendor/03-dishes]] | `GET /restaurants/:id/dishes`, `PATCH /dishes/:id/sold-out` |
| vendor | [[../screens/vendor/04-add-dish]] | `POST /dishes`, `POST /uploads` |
| vendor | [[../screens/vendor/05-history]] | `GET /orders?status=completed` |
| rider | [[../screens/rider/01-available]] | `GET /riders/available-orders`, `POST /orders/:id/claim` |
| rider | [[../screens/rider/02-pickup]] | `POST /orders/:id/pickup`, `GET /geo/route` |
| rider | [[../screens/rider/03-delivering]] | `POST /orders/:id/deliver`, `POST /payments/cod/confirm` |
| rider | [[../screens/rider/04-history]] | `GET /orders?status=completed` |
| admin | [[../screens/admin/01-login]] | `POST /auth/login` (userType=admin) |
| admin | [[../screens/admin/02-overview]] | `GET /admin/analytics/overview` |
| admin | [[../screens/admin/03-restaurants]] | `GET /admin/restaurants`, `POST /admin/restaurants/:id/accept|reject` |
| admin | [[../screens/admin/04-riders]] | `GET /admin/riders`, `POST /admin/riders/:id/block|unblock` |
| admin | [[../screens/admin/05-transactions]] | `GET /admin/transactions` |
| admin | [[../screens/admin/06-restaurant-detail]] | `GET /admin/restaurants/:id` |

## 14. What ships in Phase 0 vs Phase 1 vs Phase 2+ (acceptance gate)

| Phase | Endpoints added |
|---|---|
| **0 (now)** | `GET /health`, `GET /` |
| **1** | `/auth/*`, `GET /restaurants`, `GET /restaurants/:id`, `GET /restaurants/:id/dishes` |
| **2** | `POST /orders`, `GET /orders/:id`, `GET /orders` (customer scope), `POST /payments/intent`, `POST /payments/cod/confirm`, `GET /geo/search`, `GET /geo/route`, `POST /uploads` |
| **3** | `/orders/:id/accept|reject|ready|claim|pickup|deliver`, `/riders/*`, WS server, `POST /payments/baridi/settlement` |
| **4** | `/admin/*`, `/metrics`, `/admin/transactions.csv` |

See [[../phases/index]] for the phase-by-phase plan and [[../golden-path]] for the
end-to-end test that exercises the union of all of the above.