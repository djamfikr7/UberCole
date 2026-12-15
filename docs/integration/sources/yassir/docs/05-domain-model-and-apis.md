# 05 · Domain Model & API Surface (Reconstructed)

> **Important:** this is a **normalized reconstruction**, written to be implementable — not a copy of
> Yassir's private contracts. Paths and payloads are `[P]` proposals shaped by observed behaviour `[E]`.
> The machine-readable version lives in [`harness/openapi.yaml`](../harness/openapi.yaml).

## 1. Conventions

| Concern | Decision | Rationale |
|---|---|---|
| Style | REST + JSON over HTTPS; WebSocket for live trip/order state | Cheapest for low-end clients; cacheable |
| Versioning | `/v1` path prefix; additive changes only within a version | Mobile clients cannot be force-updated |
| IDs | ULID (sortable, opaque) | Avoids sequential-ID enumeration |
| Money | `{ "amount": 185000, "currency": "DZD" }` — integer **minor units** | No float errors; explicit currency |
| Time | ISO-8601 UTC (`2026-10-23T09:14:00Z`); local time only in display fields | Market-agnostic |
| Locale | `Accept-Language: ar-DZ,fr;q=0.8` + `X-Market: dz-algiers` | Server-side formatting and content |
| Idempotency | `Idempotency-Key` header required on POST that moves money or creates a trip/order | Retries are the norm on 3G |
| Errors | RFC 9457 `application/problem+json` | Standard, tooling-friendly |
| Pagination | Cursor (`?cursor=…&limit=…`), never offset for large sets | Stable under writes |
| Auth | `Authorization: Bearer <jwt>`; `app_id` claim restricts audience | Prevents cross-app token reuse |
| Rate limits | Per identity + per IP + per device; `429` with `Retry-After` | OTP and quote abuse are the top vectors |
| Deprecation | `Sunset` + `Deprecation` headers, dual-serve ≥ 90 days | Protects older app versions |

> **Correction from the APK pass `[E]`:** the shipped clients send the **raw session token** in
> `Authorization` — no `Bearer` prefix. `Bearer` below and in `harness/openapi.yaml` is therefore a **`[P]`
> proposal**, not a description of the current mobile transport. The observed API root is
> `https://api.yassir.io/public/api/v1` (§2.0).

### Error envelope

```json
{
  "type": "https://api.yassir.com/problems/quote-expired",
  "title": "Quote expired",
  "status": 409,
  "code": "QUOTE_EXPIRED",
  "detail": "The fare quote is no longer valid. Request a new quote.",
  "instance": "/v1/rides/quotes/01J9Z8K3",
  "retryable": true,
  "trace_id": "4bf92f3577b34da6"
}
```

`retryable` is deliberate: mobile clients should not have to interpret HTTP semantics to decide whether to
retry. `[P]`

## 2. Endpoint catalogue

### 2.0 Observed mobile surface `[E]`

These paths are **literal constants extracted from the two APKs** ([`02`](02-product-surface-and-binaries.md) §9),
not a reconstruction. Both 1.3.x apps resolve them against `https://api.yassir.io/public/api/v1`. Grade: `[E]` for the
path string, `[I]` for the purpose column.

**Rider app (34 constants)**

| Path | Inferred purpose |
|---|---|
| `/pub/b2c/rider/authentication/ng-v1/request-pin` · `…/check-pin` | Phone + PIN/OTP login (public) |
| `/b2c/rider/profile` | Rider profile |
| `/b2c/rider/services/v3/estimate` | Price + ETA quote (v3) |
| `/b2c/rider/services/v3/request` | Create the ride |
| `/b2c/rider/trips/v3/active-trip` | Active trip state |
| `/trips` | Trip history |
| `/b2c/rider/services/list-drivers-nearby` | Nearby supply |
| `/b2c/rider/locations/map/pins` | Map pin feed (driver positions) |
| `/b2c/rider/multistops/rider-cancel-reason` · `/b2c/common/multistops/availability` | Cancellation reasons, multi-stop capability |
| `/b2c/rider/service/screen/content` · `/b2c/rider/service/discount-rules-list/published` · `/b2c/rider/services/icons` | **Server-driven UI**: onboarding screens, live promo rules, iconography |
| `/pub/b2c/rider/appdata/global` · `/b2c/rider/Appdata` | Global + country app configuration |
| `/pub/b2c/common/apps/version` | Version gate |
| `/b2c/common/devices/add-info` | Device registration (push/attribution) |
| `/epay/methods/all` · `/epay/payment/cards/{list,add,create,delete}` | Payment methods and card vault |
| `/epay/payment/{pay,confirm,check}` · `/epay/unpayed/check` | Charge, confirm, poll, unpaid-trip check |
| `/epay/payment/pm/lock` | Payment-method lock (limit/fraud control) |
| `/epay/payment/pdf/download` · `/epay/payment/mail/send` | Receipt PDF / e-mail receipt |
| `/locations/{geocode,directions,places_autocomplete,place_details}` | Geocoding, routing, autocomplete — **shared service** with the driver app |
| `/public/api/v1/loyalty` | Loyalty/fidelity programme (host also appears in a staging socket URL, `02` §9) |

**Driver app (28 constants + templated helpers)**

| Path | Inferred purpose |
|---|---|
| `/pub/b2c/driver/authentication/ng-v1/request-pin` · `…/check-pin` · `/pub/b2c/driver/auth` | Login; `/auth` looks like the legacy AccountKit/Facebook path kept as fallback |
| `/drivers/register` · `/drivers/status` · `/drivers` | Onboarding, duty status, driver record |
| `/drivers/locations` | Location batch upload (HTTP fallback for the socket) |
| `/drivers/payments` · `/epay/payment/driver/check/trip/payment` | Earnings and per-trip payment state |
| `/drivers/trips/latest` · `/b2c/driver/trips/v3/active-trip` · `/trips` | Current + historical trips |
| `/trips/{id}/status` · `/trips/{id}/summary` · `/trips/{id}/review` · `/b2c/common/trips/{id}/status/substatus` | Trip lifecycle and review |
| `/b2c/driver/trips/{id}/pickup-progress` · `…/cancelreason` · `/trips/{id}/cancelreason/driver` | Pickup progress and cancellation reasons |
| `/b2c/driver/driver-assignment` · `/b2c/driver/retract-driver-assignment` · `/b2c/driver/change-vehicle` · `/b2c/driver/vehicles-list` | Vehicle assignment lifecycle |
| `/b2c/driver/checklists` · `/b2c/driver/checklists/items` | Driver safety checklists |
| `/b2c/driver/profile` · `/pub/b2c/driver/service/countries` · `/pub/b2c/driver/appdata/global` · `/b2c/driver/Appdata` · `/pub/b2c/common/apps/version` | Profile, market catalogue, config, version gate |
| `/b2c/driver/services/icons` · `/b2c/driver-lead/cars/{brand,model}/auto-complete` | Server-driven icons; vehicle catalogue |
| `/locations/{geocode,directions}` · `/b2c/common/devices/add-info` | Shared geo + device registration |

What this settles for the reconstruction: the real platform is **path-versioned per domain** (`v3` on dispatch
and estimate, `ng-v1` on auth), **namespaced by audience** (`/b2c/rider`, `/b2c/driver`), **separates money into
an `epay` service**, and **serves UI content and promo rules from the API** rather than from the bundle. `[E]` The
web channel adds a further split: its identity calls go to `one-user.yassir.io/api/auth/*` ([`03`](03-identity-auth-and-rbac.md) §2.1), so
identity is a service behind the BFFs rather than part of them.

Mapping from this observed surface to the proposed catalogue: **§2.7 crosswalk**.

### 2.0b Current build (4.19.1) — service hosts `[E]`

The current rider build is native ([`02`](02-product-surface-and-binaries.md) §1.2), so its API surface is not a set of
`API_*` constants but a family of **per-service hosts** found as literals in the dex:

| Host | Likely role | Note |
|---|---|---|
| `api.yassir.io` | the same API gateway the 1.3.x apps use | still present |
| `superapp.yassir.io` | "one app" super-app backend | pairs with `oneapp`/`one-user` naming |
| `one-user.yassir.io` | identity service (tokens, profile, authenticate) | same service seen from the web bundle (`14` §4.9) |
| `food.yassir.io` · **`food-preprod.yassir.io`** | food vertical | **pre-production host in a production build** |
| `apis.maps.yassir.io` | maps / geo service | dedicated maps API rather than client-side keys |
| `assistance.yassir.io` | support / help centre | |
| `api.xchat.yassir.io` | chat service | pairs with the `/api/phoenix/*` client stack |
| **`airtime-api-dev.yassir.io`** | mobile top-up service | **dev host in a production build** |
| `www.yassir.com` · `www.yassir.io` | marketing / legal | one `http://` literal also present |

Adjacent client architecture visible in the same dex: a **`phoenix` chat stack** (`PhoenixRestApi`,
`InboxRoomResponse`, `RoomMetadataDto`, `ChatTokenCoordinator`, `ChatCallState`, delta/inbox DTOs) and
**LiveKit** WebRTC classes — i.e. chat and in-app calling are first-class, with a token coordinator issuing LiveKit
room tokens. `[E]` for the classes; `[I]` for the call flow.

**Two environment leaks in one production app** (`food-preprod`, `airtime-api-dev`) plus the web's
`preprod-api-oneapp` and the 1.3.x rider's `events-stg` make this a **pattern, not an incident**: environment
validation at build time is a concrete recommendation for `10`.

**Integrity gate** `[E]`: the rider dex carries **PairIP** anti-tamper plus Play Integrity references; the driver gate
is explicit in code — `StatusViewModel.{handleGooglePlayIntegrityBottomSheet, observePlayIntegrityBlock,
shouldBlockPlayIntegrity}` and a dedicated `GooglePlayIntegrityBottomSheetConfirmClick` action. The driver's status
screen blocks behind a Play Integrity sheet when the device/app verdict fails, which is also why a sideloaded or
modified build may never reach a usable state.

### 2.0c Driver build (2.58.0) — service hosts `[E]`

Same native rewrite as the rider app ([`02`](02-product-surface-and-binaries.md) §1.3), with a **worse environment
hygiene** profile — four wallet hosts and two assistance hosts ship in one production binary:

| Host | Likely role | Note |
|---|---|---|
| `api.yassir.io` | API gateway | |
| `one-user.yassir.io` | identity service | shared with rider + web |
| `api-oneapp.yassir.io` | "one app" config backend | **production** host here (the web used `preprod-api-oneapp`) |
| `wallet-api.yassir.io` · **`wallet-api-test` · `-preprod` · `-dev`** | wallet service | **three non-production wallet hosts in a prod build** |
| `assistance.yassir.io` · **`stg.` · `qa.`** | support/help | **staging and QA hosts in a prod build** |
| `chat-service.yassir.com` | chat backend | note the `.com` domain, unlike the rider's `api.xchat.yassir.io` |
| `airtime-api.yassir.io` · **`-dev`** | mobile top-up | dev variant also present |
| `www.yassir.com` | marketing/legal | |

Deep links are limited to payment/OAuth redirects (`stripe`, `stripe-auth`, `stripesdk`, `http(s)` with hosts
`auth-redirect`, `complete`, `link-accounts`, `link-native-accounts`, `native-redirect`, `payment_return_url`) — the
driver app exposes **no user-facing deep-link scheme**, unlike the rider's 29-host surface.

**Where the environment hosts come from** `[E]`: only two classes reference `wallet-api-{test,preprod,dev}` —
`com.yassir.driver.utils.datadog.DatadogManager` and
**`com.yatechnologies.yassirfinancialservices.module.model.WalletEnvironment`**. The hosts live in the **shared
financial-services SDK**, not in app code, so the fix belongs in that SDK (build-type-aware base URLs) and would
cover every app that embeds it.

[`10`](10-enhancement-strategy.md) already proposes removing hard-coded environments; this table is the strongest
single argument for it: **nine non-production hostnames across two production binaries**, found without executing
either app.

### 2.1 Identity & session

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/v1/auth/otp/request` | Send OTP (SMS/WhatsApp) | None (rate-limited) |
| POST | `/v1/auth/otp/verify` | Exchange OTP for tokens | None |
| POST | `/v1/auth/refresh` | Rotate refresh token | Refresh |
| POST | `/v1/auth/logout` | Revoke device session | Bearer |
| GET | `/v1/me` | Profile, roles, wallet tier, market | Bearer |
| PATCH | `/v1/me` | Name, email, locale, saved places | Bearer |
| GET | `/v1/me/sessions` | List devices | Bearer |
| DELETE | `/v1/me/sessions/{id}` | Revoke device | Bearer |
| POST | `/v1/me/phone/change` | Step-up + cooling period | Bearer + OTP |
| GET | `/v1/me/verification` | KYC tier & document status | Bearer |
| POST | `/v1/me/verification/documents` | Upload (presigned URL flow) | Bearer |

### 2.2 Ride-hailing

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/v1/markets/{market_id}/service-tiers` | Tiers available + local rules | Bearer |
| POST | `/v1/rides/quotes` | Price + ETA for origin/destination/tier | Bearer |
| GET | `/v1/rides/quotes/{id}` | Re-read an unexpired quote | Bearer |
| POST | `/v1/rides` | Create a ride from a quote | Bearer + Idempotency |
| GET | `/v1/rides/{id}` | Trip state, driver, ETA, fare breakdown | Bearer |
| POST | `/v1/rides/{id}/cancel` | Cancel with reason code | Bearer |
| POST | `/v1/rides/{id}/rating` | Rate driver + tags | Bearer |
| POST | `/v1/rides/{id}/share` | Create a live-trip share link | Bearer |
| POST | `/v1/rides/{id}/stops` | Add/remove a stop (multi-stop) | Bearer |
| GET | `/v1/rides?cursor=` | Ride history | Bearer |
| GET | `/v1/rides/{id}/receipt` | Itemized receipt (PDF/JSON) | Bearer |
| POST | `/v1/rides/{id}/lost-item` | Lost item workflow | Bearer |

**Driver side**

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/v1/driver/availability` | Go online/offline (with location) | Driver |
| GET | `/v1/driver/offers/stream` | WebSocket: incoming offers | Driver |
| POST | `/v1/driver/offers/{id}/accept` | Accept an offer (atomic) | Driver |
| POST | `/v1/driver/offers/{id}/decline` | Decline with reason | Driver |
| POST | `/v1/driver/rides/{id}/arrived` | Arrival at pickup | Driver |
| POST | `/v1/driver/rides/{id}/start` | Start trip (OTP/PIN optional) | Driver |
| POST | `/v1/driver/rides/{id}/complete` | Complete with final distance/time | Driver |
| POST | `/v1/driver/rides/{id}/no-show` | Passenger no-show with wait timer | Driver |
| GET | `/v1/driver/earnings?from=&to=` | Earnings, incentives, commission | Driver |
| POST | `/v1/driver/location` | Batched pings (fallback if socket down) | Driver |

### 2.3 Food, grocery & delivery

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/v1/stores?lat=&lng=&vertical=food|market` | Nearby stores with ETA & fees | Bearer |
| GET | `/v1/stores/{id}` | Store detail, hours, fees | Bearer |
| GET | `/v1/stores/{id}/catalog` | Menu / assortment, availability | Bearer |
| POST | `/v1/carts` | Create cart (store-scoped) | Bearer |
| PATCH | `/v1/carts/{id}/items` | Add/update/remove lines | Bearer |
| POST | `/v1/orders` | Place order (idempotent) | Bearer |
| GET | `/v1/orders/{id}` | Status, courier, ETA, substitutions | Bearer |
| POST | `/v1/orders/{id}/cancel` | Cancel within policy | Bearer |
| POST | `/v1/orders/{id}/substitutions/{line_id}` | Accept/reject substitution | Bearer |
| POST | `/v1/orders/{id}/tip` | Post-delivery tip | Bearer |
| GET | `/v1/orders/{id}/receipt` | Receipt | Bearer |

**Merchant side**

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/v1/merchant/stores` | Stores owned by this merchant | Merchant |
| PATCH | `/v1/merchant/stores/{id}` | Hours, pause, prep time | Merchant |
| PUT | `/v1/merchant/stores/{id}/catalog` | Bulk catalog sync (ETag/If-Match) | Merchant |
| PATCH | `/v1/merchant/stores/{id}/items/{item_id}` | Price / availability | Merchant |
| GET | `/v1/merchant/orders?status=` | Order inbox (poll + socket) | Merchant |
| POST | `/v1/merchant/orders/{id}/accept` | Accept | Merchant |
| POST | `/v1/merchant/orders/{id}/reject` | Reject with reason | Merchant |
| POST | `/v1/merchant/orders/{id}/ready` | Mark ready for pickup | Merchant |
| GET | `/v1/merchant/payouts` | Settlement history | Merchant |
| POST | `/v1/merchant/promotions` | Create store promotion | Merchant |

**Courier side**

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/v1/courier/availability` | Online/offline | Courier |
| GET | `/v1/courier/tasks/stream` | WebSocket: assignments | Courier |
| POST | `/v1/courier/tasks/{id}/accept` | Accept assignment | Courier |
| POST | `/v1/courier/tasks/{id}/pickup` | Pickup with proof (photo/OTP) | Courier |
| POST | `/v1/courier/tasks/{id}/deliver` | Delivery with POD | Courier |
| POST | `/v1/courier/tasks/{id}/failed` | Failed attempt with reason | Courier |

### 2.4 Wallet, payments & agents

| Method | Path | Purpose | Auth |
|---|---|---|---|
| GET | `/v1/wallet` | Balance, limits, tier, currency | Bearer |
| GET | `/v1/wallet/transactions?cursor=` | Ledger-backed history | Bearer |
| POST | `/v1/wallet/topups` | Create top-up intent (card/agent) | Bearer + Idempotency |
| GET | `/v1/wallet/topups/{id}` | Status (pending/paid/failed) | Bearer |
| POST | `/v1/wallet/transfers` | P2P transfer (phone) | Bearer + step-up |
| POST | `/v1/wallet/withdrawals` | Withdraw to agent/bank | Bearer + step-up |
| GET | `/v1/payment-methods` | Saved methods (tokenized) | Bearer |
| POST | `/v1/payment-methods` | Attach method (PSP redirect) | Bearer |
| POST | `/v1/payments/{id}/refund` | Refund (support/finance) | Staff + limit |
| GET | `/v1/agents?lat=&lng=` | Nearby cash agents + float status | Bearer |
| POST | `/v1/agents/{id}/cash-in` | Agent cash-in to customer wallet | Agent |
| POST | `/v1/agents/{id}/cash-out` | Agent cash-out | Agent + step-up |
| GET | `/v1/agents/{id}/float` | Float balance & limits | Agent |
| POST | `/v1/agents/{id}/float/topup` | Float top-up (dual control) | Agent + approver |

### 2.5 Travel (OTA)

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/v1/travel/flights/search` | Search offers (one-way/return/multi-city) | Bearer |
| GET | `/v1/travel/flights/offers/{id}` | Fare rules, baggage, conditions | Bearer |
| POST | `/v1/travel/flights/orders` | Create booking + payment intent | Bearer + Idempotency |
| GET | `/v1/travel/orders/{id}` | PNR, tickets, status | Bearer |
| POST | `/v1/travel/orders/{id}/cancel` | Quote cancellation cost → confirm | Bearer |
| POST | `/v1/travel/orders/{id}/change` | Request change → quote → accept | Bearer |
| GET | `/v1/travel/orders/{id}/documents` | E-ticket, invoice | Bearer |
| POST | `/v1/travel/hotels/search` | Hotel availability | Bearer |
| POST | `/v1/travel/hotels/orders` | Hotel booking | Bearer + Idempotency |

### 2.6 Cargo, business & platform

| Method | Path | Purpose | Auth |
|---|---|---|---|
| POST | `/v1/cargo/quotes` | Freight quote (vehicle class, load) | Bearer |
| POST | `/v1/cargo/jobs` | Create job from quote | Bearer |
| GET | `/v1/cargo/jobs/{id}` | Job state, carrier, proof | Bearer |
| POST | `/v1/cargo/jobs/{id}/proof` | Delivery proof upload | Carrier |
| GET | `/v1/orgs/{id}/members` | Business members | Org admin |
| POST | `/v1/orgs/{id}/members` | Invite member (role-scoped) | Org admin |
| GET | `/v1/orgs/{id}/policies` | Travel/ride policy | Org admin |
| PUT | `/v1/orgs/{id}/policies` | Update policy & budgets | Org admin |
| GET | `/v1/orgs/{id}/invoices` | Consolidated billing | Org admin |
| GET | `/v1/orgs/{id}/spend?group_by=` | Spend analytics | Org admin |
| GET | `/v1/platform/health` | Public status (proposed) | None |
| GET | `/v1/platform/features` | Flag payload for this client/market | Bearer |

### 2.7 Crosswalk — observed endpoints vs this reconstruction

**Rule:** §2.0 is what ships today; §2.1–2.6 is a proposal for the *next* contract. They are not the same API
shape, and a client written against the reconstruction would not talk to Yassir. Read the right-hand column when
the question is "what does the system do now", and the left when the question is "what should it become".

| This package (proposal) | Observed today `[E]` | What the difference teaches |
|---|---|---|
| `POST /v1/auth/otp/request` · `/verify` | `POST /pub/b2c/{rider,driver}/authentication/ng-v1/request-pin` · `check-pin` | Auth is already audience-scoped and path-versioned; a single global `/auth` would lose that isolation |
| `POST /v1/rides/quotes` + `GET …/{id}` | `POST /b2c/rider/services/v3/estimate` | **Quoting is stateless** — no quote resource, so "quote expired" must be re-quoted, not re-read |
| `POST /v1/rides` | `POST /b2c/rider/services/v3/request` | Trip creation hangs off `services`, not a top-level `rides` collection |
| `GET /v1/rides/{id}` | `GET /b2c/rider/trips/v3/active-trip` + socket `trips.status` | Only the **active** trip is addressable; history is a flat list |
| `GET /v1/rides?cursor=` | `GET /trips` | No cursor pagination observed — a real gap at scale |
| `POST /v1/rides/{id}/cancel` | rider `…/multistops/rider-cancel-reason`, driver `/trips/{id}/cancelreason` | Cancellation is **reason-catalogue driven** and role-specific, not a single cancel call |
| `POST /v1/rides/{id}/rating` | `POST /trips/{id}/review` | Reviews are a trip sub-resource, shared by both sides |
| `GET /v1/rides/{id}/receipt` | `/epay/payment/pdf/download`, `/epay/payment/mail/send` | Receipts are already owned by the **money service**, not by trips |
| `POST /v1/driver/availability` | `POST /drivers/status` + socket `/workers/drivers/status` | Availability is a dual-channel fact (poll + push) |
| `POST /v1/driver/location` | `POST /drivers/locations` + socket `/workers/drivers/locations` | Both batch HTTP and socket paths already exist |
| `GET /v1/driver/earnings` | `GET /drivers/payments`, `/epay/payment/driver/check/trip/payment` | Earnings are split between the driver domain and the payment domain |
| `POST /v1/wallet/methods` (proposed) | `/epay/methods/all`, `/epay/payment/cards/{list,add,create,delete}` | The wallet is internally called **epay** and is a separate service boundary already |
| `GET /v1/stores?lat=…` (supply view) | `/b2c/rider/services/list-drivers-nearby`, `/b2c/rider/locations/map/pins` | Nearby supply is a rider-service endpoint, not a store query |
| `GET /v1/platform/features` | `/pub/b2c/common/apps/version`, `/pub/b2c/{rider,driver}/appdata/global` | Flags and config already arrive through **appdata**, not a dedicated flags API |
| — (not modelled) | `/b2c/rider/service/screen/content`, `/b2c/rider/services/icons`, `/b2c/rider/service/discount-rules-list/published` | **Server-driven UI exists today**: onboarding copy, icons and promo rules are server payloads |
| — (not modelled) | `/b2c/common/devices/add-info` | Device registration is already a first-class call (push, attribution, trust) |
| `/v1/geo/*` (proposed inside the app) | `/locations/{geocode,directions,places_autocomplete,place_details}` | Geo is a **shared internal service**, not per-app logic |
| — (not modelled) | `/b2c/common/multistops/availability` | Multi-stop is an explicit capability flag, not an assumed feature |
| `GET /v1/me/sessions`, `DELETE …/{id}` | *nothing observed* | A genuine **gap**: the apps hold long-lived Keychain tokens with no visible revoke path |

What this changes in the rest of the package:

1. **Pricing must not cache quotes server-side.** The observed estimate is a pure function call; any "hold this
   fare" feature is new work, and offline quote replay is unsafe by construction.
2. **Money is already a service.** `epay` owns methods, cards, charges, receipts and per-trip payment state — the
   ledger proposal in `06` should extend that boundary, not compete with it.
3. **Config, promos and onboarding copy are server-driven.** A redesign that bakes copy or promo logic into the
   client would be a regression against today's behaviour.
4. **Cancellation needs a taxonomy.** The reason-catalogue endpoints imply enumerated, per-role reason codes —
   mirror that in the reason-code design rather than inventing free text.
5. **Session management is the one true gap.** Everything else in `03` §3 is refinement; device/session revoke is
   capability that does not appear to exist yet — and `one-user.yassir.io` is where it would belong.
6. **Identity is already a service.** The web client calls `one-user` directly for refresh/profile; any proposal that
   puts identity inside a BFF would contradict observed behaviour.

## 3. Representative payloads

### 3.1 Ride quote

```json
POST /v1/rides/quotes
{
  "market_id": "dz-algiers",
  "origin": { "lat": 36.7538, "lng": 3.0588, "label": "Place des Martyrs", "place_id": "plc_01J..." },
  "destination": { "lat": 36.7055, "lng": 3.2144, "label": "Aéroport Houari Boumediene" },
  "tier": "classic",
  "payment_method": "cash",
  "scheduled_at": null,
  "notes": "près de la pharmacie"
}
```

```json
200 OK
{
  "quote_id": "qte_01J9Z8K3",
  "expires_at": "2026-10-23T09:16:00Z",
  "tier": "classic",
  "eta_pickup_s": 240,
  "trip_duration_s": 1680,
  "distance_m": 17400,
  "fare": {
    "total": { "amount": 185000, "currency": "DZD" },
    "breakdown": [
      { "code": "base",        "label": "Prise en charge", "amount": 40000 },
      { "code": "distance",    "label": "Distance",        "amount": 110000 },
      { "code": "time",        "label": "Temps",           "amount": 25000 },
      { "code": "service_fee", "label": "Frais de service","amount": 10000 }
    ],
    "surge_multiplier": 1.0,
    "promo_applied": null
  },
  "cancellation_policy": { "free_until_s": 120, "fee_after": 30000 },
  "supply_note": "high_demand"
}
```

**Design point:** `supply_note` exists so the UI can explain *"few drivers nearby; try Comfort or wait
5 minutes"* instead of silently failing — directly answering the #2 complaint cluster in the store reviews. `[E/P]`

### 3.2 Trip state

```json
GET /v1/rides/trp_01J9ZA0Q
{
  "id": "trp_01J9ZA0Q",
  "status": "driver_arriving",
  "tier": "classic",
  "rider": { "id": "usr_...", "first_name": "Amine" },
  "driver": {
    "id": "drv_...",
    "first_name": "Karim",
    "rating": 4.87,
    "trips_completed": 3120,
    "verified": { "identity": true, "vehicle": true, "insurance": true },
    "photo_url": "https://cdn.../drv.jpg",
    "vehicle": { "make": "Hyundai", "model": "Accent", "color": "Blanc", "plate": "16-2345-114" }
  },
  "eta": { "pickup_s": 180, "destination_s": 1620 },
  "fare": { "estimated": { "amount": 185000, "currency": "DZD" }, "final": null },
  "safety": { "share_url": "https://yassir.com/t/abc123", "sos_enabled": true },
  "timeline": [
    { "at": "2026-10-23T09:14:02Z", "event": "requested" },
    { "at": "2026-10-23T09:14:39Z", "event": "driver_assigned" },
    { "at": "2026-10-23T09:15:10Z", "event": "driver_arriving" }
  ]
}
```

`verified` is a **product feature disguised as a field**: exposing verification state is how you convert
platform compliance work into rider-perceived safety. `[P]`

### 3.3 Wallet transaction

```json
{
  "id": "txn_01J9ZB7M",
  "type": "ride_payment",
  "status": "posted",
  "amount": { "amount": -185000, "currency": "DZD" },
  "balance_after": { "amount": 420000, "currency": "DZD" },
  "reference": { "type": "trip", "id": "trp_01J9ZA0Q" },
  "counterparty": { "type": "driver", "display": "Karim B." },
  "created_at": "2026-10-23T09:42:11Z"
}
```

## 4. Event backbone (AsyncAPI)

Domain events are the integration contract between verticals. Full schema: [`harness/asyncapi.yaml`](../harness/asyncapi.yaml).

| Topic | Producer | Consumers | Key payload |
|---|---|---|---|
| `ride.quote.created` | Quotes | Analytics, Risk | quote_id, tier, fare, market |
| `ride.requested` | Trip | Dispatch, Notifications | trip_id, origin, tier |
| `ride.assigned` | Dispatch | Trip, Notifications, Chat | trip_id, driver_id, eta |
| `ride.started` | Trip | Billing, Safety, Analytics | trip_id, started_at |
| `ride.completed` | Trip | Wallet, Ratings, Analytics, Ads | trip_id, final_fare, distance |
| `ride.cancelled` | Trip | Wallet, Dispatch, Risk | trip_id, actor, reason_code |
| `order.placed` | Orders | Merchant, Delivery, Wallet | order_id, store_id, lines |
| `order.accepted` | Merchant | Orders, Notifications | order_id, prep_time_s |
| `delivery.assigned` | Delivery | Courier, Notifications | task_id, courier_id |
| `delivery.delivered` | Delivery | Orders, Wallet, Ratings | task_id, pod_ref |
| `wallet.posted` | Ledger | Analytics, Risk, Notifications | txn_id, account_id, amount |
| `payment.succeeded` | Payments | Wallet, Travel, Orders | intent_id, psp, amount |
| `payment.failed` | Payments | Wallet, Notifications | intent_id, reason |
| `travel.ticketed` | Travel | Notifications, Analytics | order_id, pnr, tickets |
| `travel.cancelled` | Travel | Wallet, Notifications | order_id, refund_amount |
| `supply.online` | Driver | Dispatch, Analytics | driver_id, cell, vehicle_class |
| `fraud.flagged` | Risk | Auth, Wallet, Support | subject_id, score, signals |

**Rule:** no service reads another service's database. Cross-vertical features (e.g. "your ride earns Market
credit") are built by subscribing to events, not by joining tables. `[P]`

### Observed realtime contract `[E]`

Both apps open **Socket.IO** connections against **namespaced paths on the API host** — not one shared socket:

```js
// app/utils/api.js (driver build)
SOCKET_TRIPS_ASSIGN   = `${SOCKET_URL}/workers/trips/assign`;
SOCKET_TRIPS_STATUS   = `${SOCKET_URL}/workers/trips/status`;
SOCKET_DRIVERS_STATUS = `${SOCKET_URL}/workers/drivers/status`;
SOCKET_ROOM_TRIP_STATUS    = 'trips.status';
SOCKET_ROOM_DRIVERS_STATUS = 'drivers.status';
```

| Namespace | Driver app | Rider app | Room / event |
|---|---|---|---|
| `/workers/trips/status` | yes | yes | room `trips.status`, event `trips.status` |
| `/workers/trips/assign` | yes | — | room joined with the driver id; event `trips.assign` |
| `/workers/drivers/status` | yes | — | room `drivers.status` |
| `/workers/drivers/locations` | — | yes | event `drivers.locations` (powers the live map pins) |

Handshake is explicit: the client emits `room.join` with a trip id or a driver id, and **re-emits it on
`reconnect`** — the client, not the server, owns re-subscription. HTTP polling fallbacks exist alongside the
socket (`/b2c/driver/trips/v3/active-trip`, `/drivers/trips/latest`, `/b2c/rider/locations/map/pins`), so the
socket is an accelerator rather than a hard dependency. `[E]`

Message payload shapes were **not** recovered: that needs an authenticated capture. The AsyncAPI file models these
namespaces next to the proposed domain-event topics and marks the wire shapes as unknown (`harness/asyncapi.yaml`).

**The current native builds keep Socket.IO but change the namespace set** `[E]` (class + string extraction from the
dex):

| Namespace | 1.3.x rider | 1.3.x driver | 4.19.1 rider | 2.58.0 driver |
|---|---|---|---|---|
| `/workers/trips/status` | yes | yes | **yes** | **yes** |
| `/workers/trips/assign` | — | yes | — | **yes** (`AssignTripSocketManager`) |
| `/workers/trips/extension` | — | — | **yes** | **yes** |
| `/workers/drivers/status` | — | yes | — | **no** (removed) |
| `/workers/drivers/locations` | yes | — | **yes** | — |

Both current builds still ship `io/socket/client` + `engineio` (not a bespoke transport), keep the `room.join`
handshake and the same event names for `trips.status` / `trips.assign` / `drivers.locations`. The new
`trips/extension` room has no recovered event name and no counterpart in 1.3.x.

## 5. Webhooks (proposed developer platform)

| Event | Direction | Notes |
|---|---|---|
| `trip.status_changed` | Yassir → partner | Signed with HMAC + timestamp, replay-protected |
| `order.status_changed` | Yassir → merchant ERP | Same envelope |
| `wallet.transaction.posted` | Yassir → accounting | Daily batched option |
| `travel.booking.ticketed` | Yassir → corporate TMC | Includes PNR |

Envelope: `{ id, type, created_at, data, signature }`, retried with exponential backoff for 24h, with a
replay endpoint. `[P]`

## 6. Rate limits (proposed)

| Surface | Limit | Action on breach |
|---|---|---|
| OTP request | 3 / number / 15 min · 10 / IP / hour | 429 + captcha escalation |
| Quotes | 30 / user / hour | 429 + silent throttle |
| Order placement | 10 / user / hour | 429 |
| Agent cash-out | Velocity caps by tier | 403 + review task |
| Public API | Plan-based (RPS + daily quota) | 429 + billing overage |

## 7. What is genuinely missing from the current API posture

1. **No versioning story visible to partners** — because there are no partners yet.
2. **No public sandbox** — blocks merchant ERP and corporate TMC integrations.
3. **No bulk catalog API evidence** — merchant app rating suggests manual, one-item-at-a-time editing. `[E/I]`
4. **No webhook surface** — every B2B integration becomes a polling job.
5. **No documented idempotency contract** — dangerous for money in low-connectivity markets.

These five gaps are the technical core of the "Platform" MVP in `09-mvp-portfolio.md`.
