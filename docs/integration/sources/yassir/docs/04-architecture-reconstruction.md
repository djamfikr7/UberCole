# 04 · Architecture Reconstruction

> This is a **black-box reconstruction** from public surfaces. Every box below is either observed (`[E]`) or
> inferred from standard platform patterns (`[I]`). Nothing here was extracted from Yassir's source.
> See `13-validation-and-limitations.md` for confidence and falsification tests.

## 1. System context

```
                    ┌──────────────────────────────────────────────────────────┐
                    │                        CLIENTS                            │
                    │  Rider RN · Driver RN · Courier RN · Merchant RN          │
                    │  Agent RN · Web (mobility / delivery / travel / business) │
                    │  Corporate dashboard · Internal ops console               │
                    └───────────────────────────┬──────────────────────────────┘
                                                │ HTTPS / JSON + WebSocket
                    ┌───────────────────────────▼──────────────────────────────┐
                    │                     EDGE / BFF LAYER                      │
                    │  Fastly (marketing, geo) · Google Cloud LB · WAF          │
                    │  Next.js BFFs (mobility-app, delivery, chauffeur, cargo)   │
                    │  Mobile API gateway (auth, rate limit, app-version gate)   │
                    └───────────────────────────┬──────────────────────────────┘
                                                │ mTLS / internal gRPC-REST
     ┌──────────────────────────────────────────▼───────────────────────────────────────────┐
     │                                  DOMAIN SERVICES                                     │
     │                                                                                      │
     │  Identity & Access   Pricing & Quotes   Dispatch & Matching   Trip Lifecycle          │
     │  Wallet & Ledger     Payments/PSP       Catalog & Search      Cart & Orders           │
     │  Delivery & Routing  Merchant Ops       Travel (OTA)          Cargo Jobs              │
     │  Notifications       Chat & Support     Fraud & Risk          Ads & Campaigns         │
     │  Promotions          Ratings & Trust    Analytics/Reporting   Feature Flags           │
     └──────────────────────────────────────────┬───────────────────────────────────────────┘
                                                │
     ┌──────────────────────────────────────────▼───────────────────────────────────────────┐
     │                                     DATA PLANE                                       │
     │  PostgreSQL + PostGIS (system of record)   Redis (supply state, quotes, rate limits)  │
     │  Event bus (Kafka-class)                   Object storage (KYC docs, POD photos)      │
     │  Warehouse / lakehouse (CDC)               Search index (catalog, places)             │
     │  Time-series / geo index (driver pings)    Feature store (ML)                         │
     └──────────────────────────────────────────────────────────────────────────────────────┘

     EXTERNAL: SMS/WhatsApp OTP · Maps/tiles · Geocoding · SATIM/CIB/Edahabia · Stripe ·
               Travel supplier (flights/hotels) · Push (FCM/APNs) · Adjust · Sentry · LaunchDarkly
```

## 2. Why this decomposition (evidence → inference)

| Observed signal | Inference |
|---|---|
| Eight role-specific binaries, each with distinct capabilities | Services are partitioned by **role-facing API surface**, not just by domain; BFF-per-channel is likely |
| Four separate Next.js apps on `*.yassir.com` | BFF-per-web-vertical is confirmed; SSR/RSC is used for SEO-critical pages (Travel routes, hotel destinations) |
| `delivery.yassir.com` CSP lists LaunchDarkly + Sentry + Stripe + Clarity | Client-side experimentation, error tracking, payments, session analytics are all first-class |
| `firebaseinstallations` + `exchangeRecaptchaEnterprise` before auth `[E]` | A **Firebase App Check** attestation layer sits in front of identity on web |
| `api.travel.yassir.com/api/v2/pub/{market/resolve,content/home}` `[E]` | Travel already runs a **versioned public API** with explicit `scope`/`lang` dimensions |
| `preprod-api-oneapp.yassir.io` called from a production page `[E]` | Environment configuration is not fully isolated per deploy; needs owner review |
| `one-user.yassir.io/api/auth/{tokens/refresh,one-user/profile,one-user/authenticate}` in the mobility bundle `[E]` | **Identity is its own service**, shared across channels: the Next.js BFFs and the mobile gateway are façades over `one-user`, so token audience and session policy are enforced centrally |
| One `*-oneapp.yassir.io` host for configuration `[E/I]` | A shared "one app" backend serves cross-vertical configuration |
| `vary: x-country-code` on marketing edge | Market/currency resolution happens **at the edge**, before the app |
| Wallet pays for Travel; Travel prices in DZD | A **shared money core** already exists across verticals — the ledger predates Travel |
| Driver app offers navigation hand-off | `react-native-maps` renders maps **in-app** (Maps API key in the manifest), and no `geo:` / `google.navigation:` / Waze strings appear in the bundle — turn-by-turn may be launched dynamically or the store copy is stale `[E]` for rendering, `[I]` for hand-off | Navigation is not a core investment; map *display* is |
| Merchant app is the lowest-rated (3.3) | Merchant tooling is the least-invested surface, likely a thin client over the order service |
| No public status page | Observability is internal-only; SLOs are not externally published |

## 3. Service catalogue (reconstructed responsibilities)

| Service | Responsibility | Key interactions | Criticality |
|---|---|---|---|
| **Identity** | OTP, phone normalization, sessions, devices, roles, KYC tier | Everything | Tier 0 — observed as a separate service (`one-user.yassir.io`) |
| **Pricing** | Fare rules, distance/time, surge, promos, commissions, travel fare rules | Dispatch, Quotes, Orders | Tier 0 |
| **Quotes** | Short-lived price+ETA offers (ride, delivery, cargo) | Rider app, Pricing, Maps | Tier 0 |
| **Dispatch** | Supply index, candidate scoring, offer fan-out, acceptance timers | Driver app, Trip, Notifications | Tier 0 |
| **Trip** | Ride lifecycle, state machine, events, fare finalization | Dispatch, Wallet, Ratings | Tier 0 |
| **Wallet/Ledger** | Accounts, double-entry postings, holds, top-ups, payouts, limits | Trip, Orders, Travel, Agent | Tier 0 |
| **Payments** | PSP orchestration (SATIM redirect, Stripe), webhooks, reconciliation | Wallet, Travel, Orders | Tier 0 |
| **Catalog** | Merchants, stores, menus, items, availability, pricing | Orders, Search, Ads | Tier 1 |
| **Orders** | Cart, order lifecycle, substitutions, refunds | Catalog, Delivery, Wallet | Tier 1 |
| **Delivery** | Courier dispatch, batching, routes, proof-of-delivery | Orders, Dispatch, Notifications | Tier 1 |
| **Travel** | Flight/hotel search, fare rules, PNR, ticketing, cancellation | Supplier, Wallet, Payments | Tier 1 |
| **Cargo** | Vehicle classes, load matching, quotes, jobs | Dispatch, Pricing | Tier 2 |
| **Merchant Ops** | Onboarding, hours, closures, payouts, disputes | Catalog, Wallet, Support | Tier 1 |
| **Notifications** | Push/SMS/WhatsApp/email, templating, quiet hours, fallbacks | All | Tier 1 |
| **Chat** | Rider↔driver masked chat, support threads | Trip, Support | Tier 1 |
| **Fraud/Risk** | Device fingerprint, velocity, promo abuse, COD risk, agent anomalies | Auth, Wallet, Orders | Tier 1 |
| **Ads** | Campaigns, sponsored placements, attribution | Catalog, Search, Analytics | Tier 2 |
| **Analytics** | CDC → warehouse, funnels, city ops dashboards | All (read) | Tier 2 |
| **Config** | Markets, currencies, feature flags, app-version gating | Edge, all clients | Tier 0 |

**Tier 0** = a 5-minute outage is a city-wide incident.

## 4. Money core

The single most important architectural asset is the wallet. The evidence (wallet pays Travel, agent network,
COD rides, commission collection) implies a **double-entry ledger**, whether or not it is labelled that way. `[I]`

```
 wallet_accounts                     ledger_entries
 ┌────────────────────┐              ┌──────────────────────────────┐
 │ id                 │              │ id                           │
 │ owner_type         │◄─────────────│ account_id                   │
 │ owner_id           │              │ txn_id  (groups balanced set)│
 │ currency           │              │ direction (debit|credit)     │
 │ kind (user/merchant│              │ amount_minor (bigint)        │
 │   /driver/agent/   │              │ balance_after_minor          │
 │   platform/clearing)│             │ ref_type / ref_id            │
 │ status             │              │ created_at                   │
 └────────────────────┘              └──────────────────────────────┘
        ▲
        │  invariant: Σ(debits) == Σ(credits) per txn_id, per currency
```

Design rules that matter in this market:

1. **Minor units only** (bigint), never floats. DZD has no practical sub-unit but multi-currency travel does.
2. **Holds before capture**: a ride authorizes, then captures the final fare; the difference is released, not refunded.
3. **Cash is a payment method with a clearing account**, not an absence of payment. Driver cash owed = a liability
   against the platform's receivable.
4. **Idempotency keys on every money mutation** — retries are guaranteed in low-connectivity markets.
5. **Reconciliation job per PSP per day**; unmatched entries create an ops task, never silently vanish.
6. **Agent float is a ledger account with limits**, so agent liquidity becomes a queryable business metric.

## 5. Dispatch & real-time

```
Driver app ──ping (5–10s, batched)──► Location ingest ──► Redis GEO / in-memory grid
                                              │
Rider quote ──► Quote service ──► Dispatch ───┤
                                   │          └─► candidate set (radius → ring expansion)
                                   │
                                   ├─ score = f(ETA, acceptance_rate, rating, tier match,
                                   │           direction_alignment, idle_time, incentive_state)
                                   ├─ offer fan-out (sequential wave or broadcast with TTL)
                                   └─ state transition on accept / timeout / decline
```

| Concern | Typical approach | Note |
|---|---|---|
| Location ingest | Batched pings, delta compression, Wi-Fi/cell fallback | Battery is a supply-side retention issue |
| Supply index | Geohash/S2 cells or Redis GEO | Must survive city-scale churn |
| Offer delivery | FCM data message + in-app socket fallback | Cold-start latency decides acceptance rate |
| Offer timer | 10–20s, server-authoritative | Driver reviews complain offers "disappear before 15s" `[E]` |
| Matching fairness | Score with idle-time boost | Prevents starvation, improves retention |
| Surge | Cell-level multiplier, capped, transparent | Hidden surge is a trust killer |

The driver review quoted in `01` — *"the rides requests disappear sometimes before the 15s"* — is a direct
signal that **offer TTL and clock sync are user-visible bugs**, not internals. `[E]`

## 6. Multi-market configuration

Yassir operates 8 home markets with different currencies, languages, payment rails and vehicle regulations.
The architecture must treat **market as a first-class dimension**, not a `if (country == 'DZ')`:

```
market_config
  market_id, country_iso, currency, timezone, locale_default[], locale_supported[],
  payment_methods[], service_lines[], vehicle_classes[], commission_bps,
  cancellation_policy_id, insurance_policy_id, data_residency_region, legal_entity
```

Everything priced, dispatched, taxed or messaged resolves through `market_id`. `[I]` `/P`

## 7. Non-functional targets (proposed SLOs)

| Path | Target | Why |
|---|---|---|
| OTP request → delivered | p95 < 8s | Anything slower and users re-request, doubling SMS cost |
| Quote render (cached map) | p95 < 1.2s | The booking decision happens here |
| Offer → driver screen | p95 < 2s | Acceptance rate decays sharply with latency |
| Trip state propagation | p95 < 1s | Rider watches a live map; staleness reads as "broken" |
| Wallet debit (in-app) | p95 < 800ms | Money actions must feel instant |
| Cold app start (mid-tier Android) | < 2.5s to interactive | Store reviews cite launch failures `[E]` |
| Critical-path payload (home) | < 150 KB | Data-cost sensitivity |
| Availability (Tier 0) | 99.95% monthly | City-wide impact |

## 8. Architecture risks

| Risk | Symptom today | Consequence | Mitigation `[P]` |
|---|---|---|---|
| **BFF sprawl** | 4 Next.js apps + mobile gateway | Divergent auth, duplicated business rules | Shared BFF kernel: auth, market, money, i18n as libraries; one deployable template |
| **Role-by-app coupling** | 8 binaries | Slow feature parity; merchant app lags (3.3★) | Extract a shared design system + capability SDK; keep binaries, unify code |
| **Ledger as a side-effect** | Wallet embedded in payments | Hard to add credit/savings/BNPL | Promote ledger to a product with its own API and invariants |
| **Location cost** | Ping frequency unknown | Battery drain, data cost, cloud egress | Adaptive ping rate by speed/ETA, on-device dead reckoning |
| **Travel supplier coupling** | FAQ implies manual airline follow-up | Refund SLA is human-bound | Supplier abstraction + automated cancel/void, SLA dashboard |
| **No public API** | No developer surface | Missed B2B2C distribution | API gateway with scoped keys + webhooks (§`10`) |
| **Country forks** | `.io` vs `.com`, per-market hosts | Cookie/CORS complexity, SEO dilution | One domain per market, shared auth subdomain |

## 9. Confidence & falsification

| Claim | Confidence | How to falsify cheaply |
|---|---|---|
| Phone-OTP auth | 95% | Already observed on two hosts |
| Next.js BFFs | 95% | Chunk paths + middleware headers |
| Shared wallet across verticals | 85% | Travel FAQ states wallet payment |
| React Native clients | 96% | Verified in both bundles (Redux, react-navigation, socket.io, RNFirebase); only the native layer is unread |
| Kafka-class event bus | 55% | Not observable — purely pattern-based |
| Double-entry ledger | 70% | Inferred from multi-vertical money movement |
| Redis supply index | 65% | Standard for dispatch; not observable |
| Travel = aggregator API | 60% | FAQ wording; confirm via public supplier docs |

Anything below 55% confidence is **not** used to justify a recommendation in `10`.
