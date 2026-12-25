# UberCole consolidated blueprint

**Status:** canonical target after harvesting all local/GitHub ride-hailing projects  
**Base:** `D:\project01\Haing drive` (UberCole snapshot)  
**Companions:** `01-idea-inventory.md`, `03-implementation-backlog.md`, `00-yassir-knowledge-base.md`

This blueprint resolves the scattered projects into **one** product. It does not merge codebases. UberCole remains the implementation; the other projects contribute rules, tests, and design patterns.

---

## 1. Product thesis

UberCole is an **Algeria-first, cash-first, local-first super-app** for mobility and everyday services:

- rides (economy/premium/business, negotiated, shared, scheduled),
- delivery (courier, food, grocery),
- vehicle help (roadside/garage),
- fleet/scooters,
- wallet and settlement for drivers, couriers, merchants,
- admin/dispatcher operations.

Differentiators worth keeping from the harvested projects:

1. **Fair, explainable dispatch** (InDrve01) — not just nearest driver.
2. **Money you can prove** — double-entry ledger and COD reconciliation (Uber-Clone003, InDrve01, Yassir).
3. **Trust with recency and appeals** — weighted ratings, risk flags, immutable governance (Yassir).
4. **Algeria-native UX** — FR/AR RTL, Darja tone, wilaya/commune addressing, DZD numerals (Ubar, MotoDelivery).
5. **Testable by construction** — golden path + chaos/load/security suites (RideX, UberClone92, Tripo04OS).

Non-goals: card-first payments, cloud dependency, biomedical KYC, money transport, 11 verticals at once, AI profit optimisation, advertising marketplace before liquidity.

---

## 2. Canonical architecture

### 2.1 Apps (keep all six)

| App | Role |
|---|---|
| `apps/rider-mobile` | Rider super-app: rides, delivery, food, wallet, support |
| `apps/driver-mobile` | Driver: trips, deliveries, earnings, quests, availability |
| `apps/merchant-mobile` | Merchant: menu, orders, slots, wallet/payouts |
| `apps/admin-web` | Platform admin: users, verification, money, governance, flags |
| `apps/dispatcher-web` | Ops console: map, live trips, alerts, broadcast, zones |

### 2.2 Backend (modular monolith, extract later only with evidence)

- Fastify 5 + TypeScript + Prisma 6 + PostgreSQL/PostGIS.
- Socket.IO on a separate port; Redis GEO + pub/sub; BullMQ queues.
- Zod at every boundary; JWT access (15 min) + rotating refresh (7 days).
- Route modules own their domain; services own reusable rules; workers for matching/negotiation/shared trips/stale-state.
- **Adapters use tier-flip** (UberChops): `interface / local / cloud`, one env var promotes a concern; local stays default. Applies to maps, storage, notifications, payments if ever added.

### 2.3 Infrastructure (local-first)

PostgreSQL/PostGIS, Redis, MinIO, OSRM, Valhalla (routing fallback target), Photon (geocode), Docker Compose. No required cloud account; no paid API keys in the critical path.

### 2.4 Canonical vocabulary (from Tripo04OS `specs103.md`)

Use exactly one term everywhere:

- **User** — a person/account.
- **Rider / Driver / Merchant** — capabilities of a User.
- **Trip** — a passenger ride (UberCole's existing term; do not rename to Order).
- **Delivery** — a parcel/food movement (not a Trip subtype).
- **Order** — a merchant purchase request.
- **Wallet / LedgerAccount / LedgerTransaction** — money.
- **Assignment** — a dispatch offer to one driver for one trip.

Every state-changing mutation emits an internal event (for audit/analytics) even while the system stays a monolith.

---

## 3. Domain blueprint

### 3.1 Trip lifecycle (one state machine)

```
REQUESTED → MATCHING → MATCHED → DRIVER_ARRIVING → ARRIVED → IN_PROGRESS
                                                              → COMPLETED
MATCHING/… → NO_DRIVER_FOUND | CANCELLED | SCHEDULED (pre-request)
COMPLETED → RATED / SETTLED flags
```

Rules to converge on (one matrix, not four):

- **Assignment lock:** Redis lock (500 ms wait / 30 s hold); losing driver gets `409 ride_already_accepted`.
- **DB invariants:** one active trip per driver; one active driver per trip.
- **Arrival:** geofence target 50 m; server-side no-show timer (5 min) with fee policy.
- **Cancellation:** keep UberCole's existing business rules as canonical; phase in UberClone92's per-state rider/driver matrix behind tests — do not import three conflicting tables (30 s vs 15 s vs 10 s offers).
- **Fare:** locked at pickup; surge immutable after driver accept; target cap 3.0×.
- **Rating:** 1–5, one per participant per trip; write-back is now recency-weighted (90-day half-life).

Implementation contract and current cross-component gaps: [Ride state flow contract](16-ride-state-flow-contract.md). Keep this blueprint's invariants and that contract synchronized with route, worker, socket, and mobile changes.

### 3.2 Dispatch (target)

Score = ETA .30 + acceptance .20 + rating .20 + zone balance .10 + fairness .10 + surge alignment .10, min-max normalised.

Guards:

- compliance filter (documents valid),
- fairness rotation (last-5 assignment memory),
- cancel/acceptance penalties decay over time,
- sequential offers with 10 s timeout and radius expansion 5→10→15→20 km,
- **decision trace** persisted per trip (scores, rejections, reasons) and shown in admin.

Premium pool (Tripo04OS): opt-in criteria (rating, vehicle quality, preferences) + explicit premium fee; never silently reroute a standard request into premium.

### 3.3 Money (target — highest-risk workstream)

Replace mutable-balance writes with a **double-entry ledger**:

- accounts: rider wallet, driver wallet, merchant wallet, platform revenue, cash clearing, refunds;
- transactions balanced by deferred constraint; unique `idempotency_key`;
- append-only entries; `Wallet.balance` becomes a derived cache until reads migrate;
- cash facets: held / owed / in clearance / cleared / deficit;
- COD reconciliation lifecycle: pending → matched/discrepancy → resolved, with reference-number recompute (422 on mismatch).

Migration order: schema (additive) → opening balances (idempotent) → `LedgerService` as sole writer → migrate wallet, payments, settlement, cancellation, fleet, admin one route per change → reconcile → drop/replace balance column last.

Acceptance: unbalanced posting rejected; replay with same idempotency key posts once; a completed cash trip produces exactly one balanced transaction; E2E suite stays green.

### 3.4 Trust & safety (target)

Layers, in order:

1. **Ratings:** recency-weighted (done this pass).
2. **Trust score:** pure functions (payment/refusal discipline, rating, on-time, clearance) + admin scan.
3. **Risk flags:** fare-farming (<100 m), same-phone collusion, GPS velocity/jump, repeated cancellations, ghost delivery (>200 m), route deviation (>500 m / 3 min), extended stops.
4. **Governance:** flag queue → suspension/appeal FSM → immutable audit events (hash chain + append-only trigger + verify endpoint).
5. **Privacy:** location history anonymised after 30 days (keep polyline).

Fraud scoring (InDrve01 weights) and analyst dashboard are phase 2 of this layer — after the signals exist and are trustworthy.

### 3.5 Identity

- Document upload: SHA-256 dedupe `UNIQUE(user_id, document_type, file_hash)`, 5 MB, MIME allowlist.
- Algerian constraints at schema level (phone regex, licence +30 d, age ≥ 18, NIN hash+last4).
- Expiry reminders + verification queue with reason codes.
- Sessions: backend list/revoke done; client UI pending. Access tokens remain valid ≤15 min after revoke (documented).

### 3.6 Verticals (stage-gated)

| Vertical | Now | Next |
|---|---|---|
| Rides/appointment/shared | Shipped | availability integration, recurrence/reschedule |
| Food/grocery/courier | Shipped (generic) | merchant approval, public tracking, proof of delivery, multi-stop |
| Car services/fleet | Shipped (generic) | provider approval, end-ride zone checks |
| Intercity/parcel | Shared rides partial | ParcelSeat after tracking/proof exist |
| Freight/cargo | Designed | only after delivery hardening |
| Business accounts | Designed | after ledger (needs invoicing) |

### 3.7 Maps & realtime

- OSRM primary; **Valhalla fallback** with instructions; keep Photon fallback patterns.
- MapLibre Phase A (web) done; native bridge partial — target: instructions, navigation, offline tiles, mid-trip recalculation.
- Offline-first client queues (requests, location, messages) with replay; Nominatim cache quantised to 500 m.
- Socket.IO Redis adapter before any multi-instance deployment; geo-cell channels only if fan-out measurements demand them.

### 3.8 UX / i18n

- FR/AR/EN; **logical CSS properties**, Western digits in Arabic (`latn`), LTR numeric fields, tabular numerals for money.
- Address picker: wilaya → commune → street, bilingual labels.
- Darja (`ar-DZ-darja`) deferred until tone rules are reviewed by a native speaker.
- Home: static tiles today → server-driven `actionCards` (priority-ordered, typed actions, e.g. share-ETA with 15-min expiry) after flag consumption exists.
- Aurora design system stays; rejected sources (neomorphic, broken palettes) are archived as negative examples only.

---

## 4. Quality gates (target)

| Gate | Content |
|---|---|
| Golden path (CHOP) | One canonical 4-actor journey: register → book → match → pickup PIN → complete → cash settlement → rating → payout, plus courier/food settlement; every negative/race case named. |
| Contract tests | Export OpenAPI; diff vs Yassir harness; schema tests for request/response shapes. |
| Load | k6 trip lifecycle + WS connect profile; thresholds from UberClone92 config. |
| Chaos | Standalone catalogue (RideX): token tamper, bursts, duplicate requests, timeouts, concurrent uploads. |
| Security | Cypress suites (auth bypass, CSRF, SQLi, XSS) + OWASP/ZAP/Snyk in CI. |
| Evolutionary (later) | MotoDelivery genetic engine adapted to Expo web; fix CanvasKit limitation first (Semantics/API mode). |
| RTL/visual | Arabic bidi tests (ranges, prices, ETAs, phones) + light/dark screenshots. |

---

## 5. Resolved conflicts (decisions)

| Conflict | Decision |
|---|---|
| Stripe/card vs cash | **Cash + wallet + BaridiMob reference only** (ADR-0013). No card vault. |
| UberCole stack vs Supabase/Firebase/Kotlin/Go rewrites | **Keep Fastify monolith.** Borrow rules/patterns only. |
| Microservices/Kafka/K8s vs Compose | **Modular monolith** until measured bottlenecks; adapters make extraction cheap later. |
| 15 s vs 30 s vs 10 s offer timeouts | **10 s sequential offers + radius expansion** (InDrve01) behind config; measure, then tune. |
| Three cancellation tables | **One matrix**, derived from UberCole rules + UberClone92 states; version it. |
| Rating 3.0 vs 4.0/4.3/4.5 thresholds | Keep current 3.0 suspension trigger for now; phase thresholds only with 100-trip grace + weighted rating. |
| Commission formula | **Single commission**: rider pays fare; platform takes commission from fare; driver gets remainder. Clamp 10–25 %. Never double-charge. |
| RLS as only authz | **Server authz mandatory**; Postgres RLS only as defence-in-depth if direct DB access appears. |
| AI support / profit engines | **Rejected for now.** Rule-based ticket routing + admin profit reports first; vendor ROI claims are not evidence. |
| Face-match/biometric KYC | **Deferred** pending DPIA + Algerian legal review. |

---

## 6. Sequencing

1. **Integrity wave** — ledger core, audit hash chain, session UI, trust v1.
2. **Dispatch wave** — score/trace/locks/geofence/no-show, persistent acks, namespace consolidation.
3. **Vertical hardening wave** — approvals, tracking/proof, cash reconciliation, availability.
4. **Quality wave** — golden path, contracts, k6/chaos/security, RTL tests.
5. **Growth wave** — feature-flag client consumption/per-city, cashback (needs ledger), business accounts, maps Phase C–D, offline.

Detail, acceptance criteria and effort are in `03-implementation-backlog.md`.
