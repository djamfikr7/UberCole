# Requirements

> **The product must:** let a customer browse restaurants, place an order, pay
> **cash-on-delivery via BARIDI Mob** (Algeria), and track the rider in real time;
> let a vendor accept/reject orders and manage the menu; let a rider pick up and
> deliver; let an admin approve restaurants and watch the platform KPIs.

---

## 0. Scope guardrails

| ✅ In scope | ❌ Out of scope (v1) |
|---|---|
| 4 apps in 1 monorepo (customer / vendor / rider / admin) | Push notifications (Phase 5) |
| Customer browse → cart → **COD via BARIDI Mob** → live tracking | Refunds, partial refunds |
| Vendor CRUD menu, accept/reject, toggle open/closed | Multi-restaurant per vendor |
| Rider online toggle, claim, pickup/deliver slider, location tick | Promo codes, vouchers |
| Admin approve restaurants, block riders, view revenue/orders/transactions | i18n / Arabic-French localisation (English-only v1) |
| Local-first stack; cloud is a one-adapter promotion step | Web versions of mobile surfaces |
| Single backend API for all four surfaces | In-app chat between customer ↔ rider |
| Local **Algerian DZD (دج)** as the only currency | Multi-currency |

---

## 1. Functional requirements

### 1.1 Authentication & roles (`FR-AUTH`)
- **FR-AUTH-1** Users sign up as one of 4 roles: `customer`, `vendor`, `rider`, `admin`.
- **FR-AUTH-2** Email + password (bcrypt, cost 12). Access JWT 15 min, refresh JWT 7 d.
- **FR-AUTH-3** Refresh tokens are stored server-side (revocable). Logout revokes the refresh token.
- **FR-AUTH-4** Mobile stores tokens in Expo SecureStore. Web uses httpOnly cookies.
- **FR-AUTH-5** Role-gated routes (`requireRole('vendor')` etc.); a customer cannot POST `/restaurants`.
- **FR-AUTH-6** First-time signup captures delivery address (customer) or restaurant profile (vendor) or vehicle/phone (rider).
- **FR-AUTH-7** Admin accounts are seeded; no public signup for `admin`.

### 1.2 Customer (`FR-CUST`)
- **FR-CUST-1** See list of `status=accepted` restaurants near delivery address, sorted by distance.
- **FR-CUST-2** Filter restaurants by category chips; search by name or dish.
- **FR-CUST-3** Open restaurant detail: hero image, name, rating, ETA, menu list with category tabs.
- **FR-CUST-4** Add/remove dishes in a cart with quantity steppers (per-restaurant cart; switching restaurants clears).
- **FR-CUST-5** Choose delivery speed: **Standard** (free) or **Priority** (+ fee). Optional "Cutlery" toggle.
- **FR-CUST-6** See cart subtotal + delivery fee + service fee + total (in DZD).
- **FR-CUST-7** At checkout, choose payment method:
  - **Cash on Delivery via BARIDI Mob** (default, see §1.9)
  - Online card (placeholder for Stripe cloud promotion)
- **FR-CUST-8** Place order → receive `order_id`; screen shows live tracking with map, ETA, rider card, stepper (Placed → Accepted → Out for delivery → Delivered).
- **FR-CUST-9** See order history with status pills; tap an active order to re-open tracking.
- **FR-CUST-10** Push status changes arrive over WebSocket within 2 s of server emit.

### 1.3 Vendor (`FR-VEND`)
- **FR-VEND-1** Sign up creates a restaurant with `status=pending` (invisible to customers until admin approves).
- **FR-VEND-2** Edit restaurant: photo, name, description, address (with map preview), open/close hours.
- **FR-VEND-3** Open/Closed toggle (must be **Open** to receive orders).
- **FR-VEND-4** Menu CRUD: add dish (image, name, description, price DZD, category, sold-out toggle), edit, delete.
- **FR-VEND-5** Real-time incoming orders list (WebSocket). Each row: order id, customer name, items, total DZD, time ago.
- **FR-VEND-6** **Accept** flips `pending → accepted`. **Reject** flips `pending → rejected`.
- **FR-VEND-7** **Ready for pickup** flips `accepted → out_for_delivery` (triggers rider dispatch).
- **FR-VEND-8** History view: today's revenue, list of past orders, status pills.

### 1.4 Rider (`FR-RIDE`)
- **FR-RIDE-1** Online toggle pill (green = online, broadcast via WS to admin).
- **FR-RIDE-2** See list of `out_for_delivery` orders sorted by distance from rider's last known location.
- **FR-RIDE-3** **Accept** an order → status `delivering`, order is removed from other riders' lists.
- **FR-RIDE-4** Pickup screen: route map (rider → restaurant → customer), distance, ETA, payout DZD, "Slide to pick up" pill.
- **FR-RIDE-5** Delivering screen: same chrome, route now restaurant → customer, "Slide to confirm delivery" pill.
- **FR-RIDE-6** After delivery, status flips `delivering → completed`; rider sees payout in history.
- **FR-RIDE-7** Background **location tick** every 60 s to `/riders/me/location` (Phase 1: foreground only, Phase 5: background).
- **FR-RIDE-8** History: today's earnings, list of past deliveries, distance + payout per row.

### 1.5 Admin (`FR-ADM`)
- **FR-ADM-1** Sign in (seeded account, no public signup).
- **FR-ADM-2** Overview KPIs: total revenue (DZD), orders count, active restaurants, active riders. Revenue chart last 30 days.
- **FR-ADM-3** Restaurants table: filter by status (All / Pending / Accepted / Rejected). Approve / Reject inline. View detail (side panel) with items, stats, owner.
- **FR-ADM-4** Riders table: online status, last seen, total deliveries, block/unblock toggle.
- **FR-ADM-5** Transactions table: filter by date range + payment status. Export CSV.
- **FR-ADM-6** Real-time updates when a rider goes online or a new order is paid.

### 1.6 Restaurant discovery (`FR-DISC`)
- **FR-DISC-1** Restaurants visible to customers only when `status=accepted && is_open=true && within delivery_radius_km`.
- **FR-DISC-2** Distance computed with the OSRM `route` endpoint (Phase 1) or Google Distance Matrix (Phase 5).
- **FR-DISC-3** Address geocoding via Nominatim search-as-you-type (Phase 1).

### 1.7 Orders & state machine (`FR-ORD`)
- **FR-ORD-1** One Order has: `customer`, `restaurant`, `items[]`, `delivery_address`, `delivery_speed`, `payment_status`, `order_status`, `rider_assigned?`.
- **FR-ORD-2** Order items snapshot price at purchase time (`priceCentsAtPurchase`) so menu price changes don't affect historical orders.
- **FR-ORD-3** Money rule: every monetary value is `Int` cents. Never floats. Helper: `lib/money.ts`.
- **FR-ORD-4** State machine:
  ```
  order.order_status: PENDING → ACCEPTED → OUT_FOR_DELIVERY → DELIVERING → COMPLETED
                                                          (or → REJECTED before OUT_FOR_DELIVERY)
  order.payment_status: UNCONFIRMED → SUCCESSFUL | FAILED   (SUCCESSFUL on COD at delivery)
  restaurant.status:   PENDING → ACCEPTED | REJECTED
  ```

### 1.8 Real-time (`FR-RT`)
- **FR-RT-1** Single WebSocket endpoint at `/ws` (Socket.IO). Auth via JWT in the handshake.
- **FR-RT-2** Rooms: `user:<id>`, `restaurant:<id>`, `role:vendor`, `role:admin`.
- **FR-RT-3** Events (server → client unless noted): `order:created`, `order:status`, `order:assigned`, `rider:location` (client → server too), `rider:online`.

### 1.9 Payments — **BARIDI Mob / Cash on Delivery** (`FR-PAY`)
> **This is the default payment method for the Algerian market.** Cards and
> Stripe are a cloud-promotion path; COD is built first because it is what
> real customers here use.

- **FR-PAY-1** Customer selects **"Cash on Delivery (BARIDI Mob)"** at checkout.
- **FR-PAY-2** The order is created with `payment_status=UNCONFIRMED`, `order_status=PENDING`, `payment_method=COD`.
- **FR-PAY-3** The customer pays the rider **in cash on arrival**. The rider confirms receipt via the **"Slide to confirm delivery"** action.
- **FR-PAY-4** On that confirmation, the order's `payment_status` flips to `SUCCESSFUL`, `payment_collected_by_rider=true`, `cash_collected_cents=totalCents`.
- **FR-PAY-5** A **BARIDI Mob transfer** (Algérie Poste mobile payment) is the rider's settlement channel:
  - The rider app shows the customer's order total.
  - After delivery, the rider settles their day's takings via a BARIDI Mob transfer (RIP) to the platform's account.
  - This is recorded as `Settlement` rows in the DB: `{ riderId, amountCents, baridiReference, transferredAt }`.
- **FR-PAY-6** Admin "Transactions" table shows both **Customer payments (COD)** and **Rider settlements (BARIDI)**.
- **FR-PAY-7** The `PaymentsService` exposes the same interface as `fake` and `stripe`:
  ```ts
  interface PaymentsService {
    createIntent(orderId, amountCents): Promise<{ clientSecret: string; provider: string }>;
    confirmCash(orderId, riderId): Promise<{ paymentStatus: 'SUCCESSFUL' }>;
    recordSettlement(riderId, amountCents, ref): Promise<{ settlementId: string }>;
    verifyWebhook?(rawBody, signature): Promise<{ orderId, outcome }>;
  }
  ```
- **FR-PAY-8** `PAYMENTS_TIER` accepts `local` (fake), `stripe` (cloud), **`baridi` (COD via BARIDI Mob, the Algeria default)**.
- **FR-PAY-9** Switching tier changes only `packages/adapters/payments/{fake,stripe,baridi}.ts`. The rest of the codebase never imports the concrete adapter.

See [[specs/payments]] for the full interface, [[adapters/payments]] for the implementation, [[screens/customer/08-checkout]] for the UX, and [[golden-path]] step 10 for the COD acceptance.

### 1.10 Storage & uploads (`FR-STO`)
- **FR-STO-1** Vendor & dish images uploaded via `POST /uploads` (multipart). Returns `{ url, key }`.
- **FR-STO-2** Phase 1: stored on local disk at `services/api/storage/`, served at `/storage/<key>`.
- **FR-STO-3** Phase 5: stored in S3 / Cloudflare R2 (adapter swap).

---

## 2. Non-functional requirements

### 2.1 Performance (`NFR-PERF`)
- **NFR-PERF-1** `/health` returns in < 50 ms locally.
- **NFR-PERF-2** Restaurant list endpoint returns in < 200 ms with 100 seeded restaurants.
- **NFR-PERF-3** WebSocket event round-trip (server emit → client receive) < 2 s on localhost.
- **NFR-PERF-4** Mobile app cold start to home screen < 3 s on a mid-range Android.

### 2.2 Reliability (`NFR-REL`)
- **NFR-REL-1** API uptime: Phase 1 is single-process (acceptable for tutorial). Phase 5 considers multi-instance with sticky sessions for WS.
- **NFR-REL-2** DB migrations are forward-only; a broken migration is fixed by adding a new migration, never by editing history.
- **NFR-REL-3** No silent payment failures: every `payment_status` transition is logged (structured JSON via `pino`).
- **NFR-REL-4** Money is always cents (`Int`). Float arithmetic on money is a CI failure.

### 2.3 Security (`NFR-SEC`)
- **NFR-SEC-1** Passwords hashed with bcrypt cost 12; never logged.
- **NFR-SEC-2** JWT secret loaded from env; `JWT_SECRET` missing in `NODE_ENV=production` is a fatal startup error.
- **NFR-SEC-3** All routes validate input with Fastify JSON Schema (Phase 1) or Zod (Phase 2+). Invalid input → 400 with a structured error.
- **NFR-SEC-4** All errors return `{ error: { code, message, details? } }` with a proper HTTP status. No stack traces leak.
- **NFR-SEC-5** CORS allow-list in `CORS_ORIGINS`. Default: `http://localhost:5173,http://localhost:8081`.
- **NFR-SEC-6** Uploads are size-limited (5 MB) and mime-type-checked (jpg/png/webp only).
- **NFR-SEC-7** Vendor can only edit **their own** restaurant and dishes. Enforced server-side.
- **NFR-SEC-8** Rider can only **claim** an order that's `out_for_delivery` and not yet assigned.

### 2.4 Local-first / cost (`NFR-LOCAL`)
- **NFR-LOCAL-1** Phase 1 runs **with zero API keys, zero credit cards, zero cloud accounts.**
- **NFR-LOCAL-2** Every external dependency has a free local default. Cloud is one adapter flip per concern.
- **NFR-LOCAL-3** Tooling list (all free): Postgres 16 (Docker), Mailpit (Docker), Expo Go (mobile dev), Vite (web dev), Fastify + Prisma + Vitest + Supertest + Playwright, OpenStreetMap + Nominatim + OSRM, Socket.IO, Mailpit SMTP, fake-payment adapter, **BARIDI Mob** for COD settlement.
- See [[reference/free-tools]] for the full free stack.

### 2.5 Accessibility (`NFR-A11Y`)
- **NFR-A11Y-1** All interactive elements have a visible focus ring (3 px accent + 2 px offset).
- **NFR-A11Y-2** Tap targets ≥ 44 × 44 px on mobile.
- **NFR-A11Y-3** Colour contrast ≥ 4.5:1 for body text against the dark surface (verified by the master palette tokens).
- **NFR-A11Y-4** Form inputs have associated labels (floating-label pattern works for sighted users; add `accessibilityLabel` for screen readers on mobile).

### 2.6 Observability (`NFR-OBS`)
- **NFR-OBS-1** Structured JSON logs (`pino`) in production; pretty logs in dev (`pino-pretty`).
- **NFR-OBS-2** `/metrics` endpoint (Prometheus format) added in Phase 4.
- **NFR-OBS-3** Every state-machine transition emits an info log: `order.status_change { orderId, from, to, actor }`.

### 2.7 Internationalisation (`NFR-I18N`)
- **NFR-I18N-1** All UI strings are in English (v1).
- **NFR-I18N-2** Currency display: **Algerian DZD (دج)**. Use the `Intl.NumberFormat('ar-DZ')` formatter with custom currency `DZD` (no fractional digits — DZD has no centimes in common use, prices are rounded to the nearest DZD or shown as `XXX دج`).
- **NFR-I18N-3** Time format: 24-hour, `Africa/Algiers` timezone in the client; UTC in the DB.

### 2.8 Compatibility (`NFR-COMPAT`)
- **NFR-COMPAT-1** Mobile: iOS 15+ and Android 10+ (Expo SDK 52 supports these).
- **NFR-COMPAT-2** Admin web: evergreen Chrome / Firefox / Safari (last 2 versions).
- **NFR-COMPAT-3** Node 20+ for the API (matches `.github/workflows/ci.yml`).

---

## 3. Requirement → screen → endpoint map

This is the trace matrix agents use to verify nothing is missed.

| Requirement | Screen(s) | API endpoint(s) | Notes |
|---|---|---|---|
| FR-AUTH-1,2 | [[screens/customer/01-login]], [[screens/customer/02-signup-role]], [[screens/customer/03-signup-form]] | `POST /auth/signup`, `POST /auth/login` | Role on signup |
| FR-AUTH-6 | [[screens/customer/04-address-capture]] | `PATCH /users/me/address` | First-login only |
| FR-CUST-1 | [[screens/customer/05-home]] | `GET /restaurants?status=accepted&lat=&lng=` | Sorted by distance |
| FR-CUST-3 | [[screens/customer/06-restaurant-detail]] | `GET /restaurants/:id`, `GET /restaurants/:id/dishes` | Tabs Menu/Reviews/Info |
| FR-CUST-4 | [[screens/customer/07-cart]] | local state; `POST /orders` on submit | Per-restaurant cart |
| FR-CUST-7, FR-PAY-1,2 | [[screens/customer/08-checkout]] | `POST /payments/intent` (returns baridi intent), `POST /payments/cod/confirm` (rider-side) | **BARIDI Mob / COD default** |
| FR-CUST-8 | [[screens/customer/10-order-tracking]] | `GET /orders/:id`; WS `order:status`, `rider:location` | Map polyline from `/geo/route` |
| FR-CUST-9 | [[screens/customer/09-orders-history]] | `GET /orders?role=customer` | Status pills |
| FR-VEND-1,2 | [[screens/vendor/02-create-restaurant]] | `POST /restaurants`, `PATCH /restaurants/:id` | `status=pending` |
| FR-VEND-3,5,6,7 | [[screens/vendor/01-orders]] | `POST /orders/:id/accept|reject|ready`; WS `order:created` | Accept/Reject/Ready buttons |
| FR-VEND-4 | [[screens/vendor/03-dishes]], [[screens/vendor/04-add-dish]] | `GET/POST/PATCH/DELETE /dishes`, `PATCH /dishes/:id/sold-out` | Sold-out toggle |
| FR-VEND-8 | [[screens/vendor/05-history]] | `GET /orders?role=vendor&status=completed` | Today's revenue DZD |
| FR-RIDE-1,2,3 | [[screens/rider/01-available]] | `GET /orders?status=out_for_delivery`, `POST /orders/:id/claim` | Sorted by distance |
| FR-RIDE-4 | [[screens/rider/02-pickup]] | `POST /orders/:id/pickup`; `/geo/route` | "Slide to pick up" |
| FR-RIDE-5, FR-PAY-3,4 | [[screens/rider/03-delivering]] | `POST /orders/:id/deliver`, `POST /payments/cod/confirm` | "Slide to confirm delivery" |
| FR-RIDE-6,8 | [[screens/rider/04-history]] | `GET /orders?role=rider&status=completed` | Earnings in DZD |
| FR-RIDE-7 | background timer | `POST /riders/me/location` | Every 60 s when online |
| FR-ADM-2 | [[screens/admin/02-overview]] | `GET /admin/analytics/overview` | KPIs + 30-day chart |
| FR-ADM-3 | [[screens/admin/03-restaurants]], [[screens/admin/06-restaurant-detail]] | `POST /admin/restaurants/:id/accept|reject` | Inline accept/reject |
| FR-ADM-4 | [[screens/admin/04-riders]] | `POST /admin/riders/:id/block|unblock` | Toggle |
| FR-ADM-5 | [[screens/admin/05-transactions]] | `GET /admin/transactions?from=&to=` | Includes COD settlements |

---

## 4. Acceptance

A requirement is "done" iff:
1. A code path implements it (visible in [[specs/api]] or [[specs/realtime]]).
2. A screen exercises it (visible in the per-screen wiki page under [[screens/index]]).
3. The [[golden-path]] step that exercises it is green in CI.
4. The [[reference/glossary]] entry exists if a new term was introduced.

If any of (1)–(3) is missing, the requirement is **open** and the PR is blocked.