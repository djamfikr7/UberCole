# Consolidated idea inventory — every useful idea found, deduplicated

**Date:** 2026-12-14  
**Base implementation:** UberCole snapshot at `D:\project01\Haing drive` (original `D:\project01\UberCole03` untouched)  
**Purpose:** preserve the useful thinking scattered across the abandoned ride-hailing projects, separate it from what UberCole already does, and give each surviving idea an explicit disposition.

> **How to read status**
>
> - **Implemented** — exists in UberCole today; do not rebuild.
> - **Partial** — a related capability exists, but the specific useful delta is missing.
> - **New** — no equivalent found in the current backend/apps.
> - **Rejected** — conflicts with the product, stack, legal posture, or evidence quality.
>
> Priority is about fit with UberCole's current local-first Algeria strategy, not about how interesting the idea is.

---

## 1. Source corpus

| Key | Project | Role in consolidation | Evidence quality |
|---|---|---|---|
| **UC** | UberCole (`D:\project01\UberCole03` → this folder) | Implementation base | 150 backend tests passed in isolated audit; 135/135 E2E recorded in `wiki/log.md`; E2E not re-run on this Windows machine |
| **YAS** | Yassir research (`D:\project01\Cuxi\Yassir`) | Algeria market/product reference | Research package; no production ride-hailing code/tests |
| **RX** | RideX (`D:\project01\UberCone091\ridex`) | Architecture, test scenarios | Test claims mostly unexecuted; `docs/TEST-RESULTS.md` says NOT RUN |
| **ID2** | InDrive02 (`D:\project01\InDrive02`) | Specs, demand simulators | Partial live run; auth timeout documented; many tests admitted stubs |
| **UC003** | Uber-Clone003 (`D:\project01\Uber-Clone003`) | Sovereign ledger, agentic architecture | Small scope; no E2E evidence |
| **KIM** | UberKimi01 (`D:\project01\UberKimi01`) | Server-driven UI, fraud rules, component trees | No git/CI; duplicated experimental folders; many status claims unverifiable |
| **KIM31** | UberKimi31 (`D:\project01\UberKimi31`) | Algerian DB/legal constraints | “111 tests” are mostly file/string checks — not functional evidence |
| **U92** | UberClone92 (`D:\project01\UberClone92`) | State machine, locking, load tests, ops | Kotlin backend; tests unverified |
| **CHOP** | UberChops (`D:\project01\UberChops`) | Adapter pattern, golden path, screen specs, payments | Docs strong; execution unverified |
| **UBAR** | Ubar (`D:\project01\Ubar`) | RLS, COD, Algerian locale rules | Docs only |
| **UBAR01** | Ubar01 (`D:\project01\Ubar01`) | Threat model, geo channels, NFRs | Docs only; no code |
| **IND** | InDrve01 (`D:\project01\InDrve01`) | Matching explainability, fraud layers, ledger design | Honest status ~12%; 4 test files; no E2E |
| **MOTO** | MotoDelivery (`D:\project01\MotoDelivery`) | Genetic/fault-injection testing, COD reconciliation, fraud | Genetic simulation executed but fitness was 0 for 19/20 generations |
| **TRP03** | Tripo03 (`D:\project01\Tripo03`) | Vertical feature matrix, refund/rate-limit policies | Mostly planning/scaffold; no execution evidence |
| **TRP-GH** | Tripo04OS (GitHub clone) | Security/load/contract test patterns | Tests unexecuted |
| **FRD** | Fraud01 (`D:\project01\Fraud01`) | DDD business rules, operations | Docs + stubs only |
| **UC502** | UberClone502 (`D:\project01\UberClone502`) | Commission/geofence/ML sketches | 0 tests; 226 KB spec theatre |
| **RF** | RideFlow (GitHub) | Mobile blueprint, ADRs | Client-heavy; no E2E evidence |
| **API** | uber-clone-api (GitHub) | Go microservice reference | Small scope; execution unverified |

**Archive:** selected raw sources are preserved under `docs/integration/sources/`; see `04-source-archive.md`.  
**Full project audit:** `SELECTION_REPORT.md`.  
**Money/design integration assessment:** `00-yassir-knowledge-base.md`.

---

## 2. Already implemented in UberCole — do not re-add

These were found repeatedly in the abandoned projects. They are **not** new work.

| Domain | Existing capability | Evidence |
|---|---|---|
| Ride flow | Request, estimate, match, arrive, PIN start, complete, cancel, rating, tip | `apps/backend/src/routes/trip.routes.ts`, `workers/matching.worker.ts`, migrations `20260905160225_trip_start_pin` |
| Scheduled rides | Scheduled creation + delayed matching | `trip.routes.ts`, `matching.worker.ts`, migration `20260905161502_trip_scheduled` |
| Multi-stop | Up to 2 stops, leg distance/fare | `trip.routes.ts`, migration `20260910180656_trip_stops` |
| Negotiation | Rider offers, driver counters, floor quote, expiry | `negotiation.routes.ts`, `negotiation.worker.ts` |
| Shared rides | Templates, seats, matching/materialisation worker | `shared-rides.routes.ts`, `shared-rides.worker.ts` |
| Payments | Cash, wallet, top-ups, payment confirmation, refunds, tips | `payment.routes.ts`, `wallet.routes.ts`, `payments.service.ts` |
| Settlement | Merchant/courier settlement, payouts, COD obligations, admin approval | `settlement.service.ts`, `settlement.routes.ts`, migration `20260811110514_settlement_engine` |
| Loyalty/quests | Tiers, driver quests, bonus claim, referral program | `loyalty.routes.ts`, `quest.routes.ts`, `referral.service.ts` |
| Delivery verticals | Courier, food, grocery tile, merchant menus/orders/slots, car services, scooter fleet | `delivery.routes.ts`, `food.routes.ts`, `car-services.routes.ts`, `fleet.routes.ts` |
| Safety/comms | SOS events, call sessions/recordings, chat + socket bridge, support tickets | `communications.routes.ts`, `messaging.routes.ts`, `support.routes.ts` |
| Notifications | In-app + FCM/Twilio/SES adapters, preferences, delivery trail | `notification.service.ts`, notification routes/migrations |
| Admin/dispatcher | Six apps, admin moderation/verification/settlements, dispatcher map/alerts/broadcast/zones | `apps/admin-web`, `apps/dispatcher-web`, `admin*.routes.ts`, `dispatch*.routes.ts` |
| Feature flags | Redis flags, admin toggle, public endpoint | `feature-flags.service.ts`, `admin-extended.routes.ts` |
| Analytics | Client/server event ingestion + admin event view | `analytics.routes.ts`, `analytics.service.ts` |
| Observability | **Now:** `x-request-id` + Prometheus-format `/metrics` | `apps/backend/src/plugins/observability.ts` (this pass) |
| Sessions | **Now:** backend list/revoke-one/revoke-others/revoke-all | `auth.routes.ts` (this pass) |
| Ratings | **Now:** recency-weighted aggregate + write-back | `rating.service.ts`, `rating.routes.ts`, `trip.routes.ts` (this pass) |

---

## 3. Dispatch, matching and trip lifecycle

| ID | Idea and concrete mechanic | Source | Status | Priority |
|---|---|---|---|---|
| DIS-01 | **Multi-objective driver score**: ETA .30, acceptance .20, rating .20, zone balance .10, fairness .10, surge alignment .10; normalise and pick top 3 | IND `docs/prd/epics/epic-4-matching.md` | New | P1 |
| DIS-02 | **Fairness rotation**: remember last 5 assignments and rotate the top driver to prevent starvation | IND epic-4 | New | P1 |
| DIS-03 | **Decision trace** per ride: candidate scores, rejections, surge factors, gaming signals; stored, admin-visible, 7-year retention | IND epic-4 | New | P1 |
| DIS-04 | **Sequential dispatch** with 10 s acceptance timeout, backoff, radius 5→10→15→20 km, cancel after 3 expansions | IND epic-4 | Partial — matching exists, but fixed sequential offers; no radius-expansion policy/trace | P1 |
| DIS-05 | **Redis assignment lock** (500 ms wait / 30 s hold) + HTTP 409 `ride_already_accepted`; client refetches | U92 trip-state machine; KIM API contracts | Partial — acceptance race protection exists in app logic; no documented 409 contract/lock tuning | P1 |
| DIS-06 | **One active ride per driver / one driver per ride** enforced by DB unique constraints, not only code | IND epic-3 | New | P1 |
| DIS-07 | **Driver presence sharded by city**, Redis GEO with 30-min TTL, 5-min liveness sweep, rest mode excluded | IND epic-4 | Partial — Redis GEO exists; no city shards/TTL sweep/rest mode | P2 |
| DIS-08 | **Compliance filter at dispatch** (documents valid, not expired) | IND epic-4 | Partial — driver status exists; dispatch does not gate on document expiry | P1 |
| DIS-09 | **Destination-aware agenda planner**: driver sets destination, sees matching trips/surge bonus to reduce empty return legs | KIM `spec01.md`, driver component tree | New | P2 |
| DIS-10 | **Arrival geofence 50 m** + **5-minute no-show timer** + no-show fee | U92 trip-state machine | Partial — arrive endpoint exists; no geofence/no-show fee | P1 |
| DIS-11 | **Per-state cancellation penalty matrix** (rider free before ARRIVED, fee after; driver reassign + escalating penalty) | U92; KIM exhaustive requirements; FRD B01 | Partial — cancellation fees exist; no complete state-aware matrix | P1 |
| DIS-12 | **Fare locked at pickup/IN_PROGRESS**, surge immutable after accept | IND epic-3 | Partial — fare stored; verify lock and post-accept surge immutability | P1 |
| DIS-13 | **Automatic system cancellation** after 5 min with no driver + `CANCELLED_BY_SYSTEM` | IND epic-3 | Implemented-ish — `NO_DRIVER_FOUND`/stale reaper exists; map semantics before changing | — |
| DIS-14 | **SOS forces `EMERGENCY_TERMINATION`** and disables further trip progression | IND epic-3 | Partial — SOS event exists; forced termination not confirmed | P1 |
| DIS-15 | **Append-only trip transition audit** | IND epic-3; UBAR order state machine | Partial — status/timestamps exist; no immutable transition log | P1 |
| DIS-16 | **Recurring scheduled rides and reschedule** | UC GapAnalysis; shared/competitor docs | New | P2 |
| DIS-17 | **Driver weekly availability persisted and used by matching/scheduled dispatch** | UC `driver-extended.routes.ts`; YAS | Partial — Redis-only, not consumed | P1 |
| DIS-18 | **Persistent dispatch alert acknowledgements** | UC GapAnalysis | Partial — in-memory `Set`; lost on restart | P1 |
| DIS-19 | **Consolidate `/dispatch` and `/dispatcher` namespaces** | UC GapAnalysis | Partial — two overlapping surfaces, both working | P1 |
| DIS-20 | **Drag-and-drop/bulk dispatcher assignment + zone auto-dispatch** | UC Dispatcher module; YAS | New | P2 |
| DIS-21 | **Parallel offers top-3 first-accept** | UC Matching module V2 | New | P2 |
| DIS-22 | **Batch matching** for events/airport queues | UC Matching module V2 | New | P2 |

---

## 4. Safety, trust, fraud and anti-gaming

| ID | Idea and concrete mechanic | Source | Status | Priority |
|---|---|---|---|---|
| TRU-01 | **Recency-weighted rating** — exponential 90-day half-life; old history decays | YAS knowledge base; UC Ratings | **Implemented** this pass (aggregate + profile write-back) | — |
| TRU-02 | **Persistent trust score** v1 as pure functions over payment/refusal, rating, on-time, clearance; admin scan endpoint | YAS W3 | New | P1 |
| TRU-03 | **Behaviour flag queue** (failure frequency, ping anomaly, deficit streaks, rating dips) with idempotent upserts | YAS W3 | New | P1 |
| TRU-04 | **Suspension/appeal state machine**, every action appended to immutable governance event table | YAS W3 | Partial — suspensions exist; no appeals or immutable events | P1 |
| TRU-05 | **Tamper-evident audit log** — hash chain + append-only trigger + verify endpoint | YAS §2; UC Security.md | New | P0 |
| TRU-06 | **PostGIS fare-farming flag**: pickup+droppoff within 100 m | KIM `fraud_detection.md` | New | P1 |
| TRU-07 | **Same-phone rider/driver collusion flag** | KIM fraud_detection | New | P1 |
| TRU-08 | **Fare caps per vehicle type**; acceptance < 20 % flag; > 3 failed payments/hour; payment > 500 flag | KIM fraud_detection | New | P1 |
| TRU-09 | **GPS-spoof detection**: > 200 km/h for 5 min; > 5 km jump in < 30 s; ≥ 10 identical coordinates; IP/GPS mismatch | IND epic-8 | New | P1 |
| TRU-10 | **Device risk**: root/jailbreak/emulator, fingerprint, whitelist | IND epic-8 | New | P2 |
| TRU-11 | **Network risk**: > 5 accounts/IP/hour, > 1000 req/min, proxy/VPN lists, IP reputation | IND epic-8 | New | P2 |
| TRU-12 | **Financial risk**: > 3 declined cards/24 h, same card on > 2 accounts, refund rate > 50 %, payout anomalies | IND epic-8 | New | P2 |
| TRU-13 | **Composite risk score** 0–100: device .30, location .25, behaviour .20, financial .15, network .10; throttling 50 %/25 %; block at Critical | IND epic-8 | New | P2 |
| TRU-14 | **Fraud analyst dashboard** with layers, history, block/unban/whitelist/throttle, notes, CSV/PDF | IND epic-8 | New | P2 |
| TRU-15 | **Route-deviation silent alarm**: > 500 m off route for 3 min | MOTO fraud-prevention | New | P1 |
| TRU-16 | **Extended-stop escalation**: > 10 min within 200 m of drop-off without completion | MOTO fraud-prevention | New | P1 |
| TRU-17 | **Ghost-delivery detection**: delivered > 200 m from pin → dispute + payment freeze | MOTO fraud-prevention | New | P1 |
| TRU-18 | **Masked proxy numbers** + chat phone-number regex + call-pattern review | MOTO fraud-prevention | New | P2 |
| TRU-19 | **Incentivized honesty** (report off-app contact → reward; 90-day clean → badge + 1 % lower commission) | MOTO fraud-prevention | New | P2 |
| TRU-20 | **Cancellation/acceptance penalties on match score** (−10 % 1 h; −5 % 30 min) | IND epic-4 | New | P2 |
| TRU-21 | **Surge decay 0.05 / 5 min to 1.0×** to kill surge-fishing | IND epic-4 | New | P1 |
| TRU-22 | **Coordinated cancellation and commission-bypass detection** | KIM exhaustive requirements | New | P2 |
| TRU-23 | **Rating thresholds**: driver 4.5 active / 4.3 warn / 4.0 deactivate / 100-trip grace; rider < 4.0 review | FRD B01 | Partial — suspension has 3.0 low-rating threshold; policy differs and should be reconciled | P1 |
| TRU-24 | **24-hour mutual rating window**, high-volume 1-star flags | IND epic-3 | New | P2 |
| TRU-25 | **Location anonymisation after 30 days**, keep polyline only | IND epic-3 | New | P0 (privacy) |
| TRU-26 | **Text review moderation queue**, category ratings, driver responses, trend analysis | UC Ratings module V2 | New | P2 |
| TRU-27 | **STRIDE threat model per asset with likelihood/impact/mitigation** | UBAR01 `wiki/70-security/01-threat-model.md` | New (document) | P1 |
| TRU-28 | **Immutable admin actions for every governance decision** (claims/flags/bans) | YAS §2/W3 | New | P1 |

---

## 5. Money, ledger, reconciliation and business accounts

| ID | Idea and concrete mechanic | Source | Status | Priority |
|---|---|---|---|---|
| PAY-01 | **Double-entry ledger** with wallets/accounts, append-only entries, balanced deferred constraint, idempotency key | UC003; IND epic-5; YAS harness | Partial — reference SQL exists, not migrated/wired | P0 |
| PAY-02 | **Cash facets**: held, owed, in clearance, cleared, deficit; weekly clearance batch | YAS W2 | New | P1 |
| PAY-03 | **COD reconciliation status** pending/matched/discrepancy/resolved; remitted amount; admin bulk-clear | MOTO cod-cash-flow | Partial — settlement engine exists; no reconciliation lifecycle/reference match | P1 |
| PAY-04 | **BARIDI Mob settlement reference**; server recomputes expected total and returns 422 on mismatch | CHOP payments | New | P1 |
| PAY-05 | **Dispute FSM** OPEN→IN_REVIEW→RESOLVED→CLOSED with evidence upload and refund action | IND epic-5 | New | P1 |
| PAY-06 | **Refund tiers**: 100 % before assign, partial after (driver compensated), admin approval | IND epic-5 | Partial — refunds exist; no tiered policy engine | P2 |
| PAY-07 | **Per-vertical refund policy table** (ride/food/freight windows) | TRP03 testing gap | New | P2 |
| PAY-08 | **P2P wallet transfers** | UC CompetitiveFeatures §8 | New | P2 |
| PAY-09 | **Bill payments** | UC CompetitiveFeatures §8 | New | P2 |
| PAY-10 | **Driver loans/advances + repayments** | UC CompetitiveFeatures §8 | New | P2 |
| PAY-11 | **Insurance products/policies/claims** | UC CompetitiveFeatures §8 | New | P3 |
| PAY-12 | **Rider loyalty cashback** into wallet on eligible trips (`CASHBACK` ledger type) | UC CompetitiveFeatures/Loyalty | Partial — `rewardPct` used as driver bonus; rider cashback not credited | P2 |
| PAY-13 | **Corporate/business accounts**: members, policies, vouchers, approvals, monthly invoices, expense export, courier accounts | UC CompetitiveFeatures §11; KIM31 | New | P2 |
| PAY-14 | **Payout rules**: weekly Monday schedule, minimum threshold, instant payout fee 2 % | IND epic-5 | Partial — payouts/admin approval exist; no schedule/minimum/instant fee | P2 |
| PAY-15 | **Dynamic commission**: base 15 %, peak ×1.5, demand ×1.3, premium ×1.2, clamp 10–25 % | UC502 | New — but reject the double-charging payout formula | P2 |
| PAY-16 | **Integer minor units / DZD no decimals**; server never sends formatted strings | UBAR bilingual; YAS harness | Partial — Prisma Decimal + shared formatters; audit needed | P2 |
| PAY-17 | **Minimum fare per city + vehicle type** | FRD B01 | Partial — pricing config may cover; verify | P1 |
| PAY-18 | **Fare display rounding to nearest 10 DZD** | UBAR01 pricing | New | P2 |
| PAY-19 | **AML monitoring > 2M DZD monthly**, sanctions screening, STR workflow | KIM31 compliance | New — legal review required | P3 |
| PAY-20 | **Commission double-charge formula** (`total = subtotal + commission`, `driverPayout = subtotal - commission`) | UC502 | **Rejected** — charges commission twice; keep only min/max guardrail | — |

---

## 6. Pricing, incentives, subscriptions and advertising

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| MON-01 | **Merchant SaaS tiers**: commission 20→15 %, order limits, analytics depth | MOTO subscription tiers | New | P2 |
| MON-02 | **Deliverer Pro/Elite**: heatmap tiers, matching priority, commission 15→10 %, instant payouts, insurance | MOTO subscription tiers | New | P2 |
| MON-03 | **Customer subscription**: free delivery over threshold, service-fee discount, family sharing, price protection | MOTO subscription tiers | New | P2 |
| MON-04 | **Loyalty subscription tiers** Basic/Plus/Premium: 1/5/10 % cashback, free cancellations, no ads, concierge | TRP03 testing gap | New | P2 |
| MON-05 | **Non-loyalty incentives**: rating ≥ 4.8 → 2 % lower take, top-10 % badge/heatmap, streak, flash sales | MOTO incentives | New | P2 |
| MON-06 | **Sponsored listing / display ads**: second-price auction with quality score, CPM/CPC/CPA, 6 placements, CTR/conversion metrics | MOTO advertising marketplace | New — large scope | P3 |
| MON-07 | **16 revenue-stream catalogue** for prioritisation | MOTO gap analysis | Reference only | — |
| MON-08 | **Surge cap 3.0×**, locked at booking, immutable after accept | FRD B01; IND epic-3 | Partial — surge exists; verify cap and lock | P1 |
| MON-09 | **Surge fairness audit** + weekly reports, 7-year trace retention | IND epic-3/4 | New | P2 |
| MON-10 | **Carbon footprint per ride, EV 1.5× points, eco badge** | KIM31 compliance | New — only after telemetry | P3 |

---

## 7. Identity, KYC and documents

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| IDN-01 | **Document dedupe**: SHA-256 `file_hash`, unique (user, type, hash), 5 MB cap, MIME allowlist | KIM31 spec02 | New | P1 |
| IDN-02 | **Algerian DB constraints**: phone `^0[5-7][0-9]{8}$`, age ≥ 18, licence expiry ≥ today+30 d, vehicle year bounds, NIN hash + last 4 | KIM31 spec02 | New | P1 |
| IDN-03 | **Document expiry reminders + verification queue** approve/reject with reason | KIM admin tree; FRD domain | Partial — verification admin exists; expiry reminder/queue depth unclear | P1 |
| IDN-04 | **OCR of ID/licence** | TRP03 | New | P3 |
| IDN-05 | **Face match** ID vs selfie | TRP03 | New — legal/DPIA risk; not recommended now | Rejected (for now) |
| IDN-06 | **Multi-vehicle per driver** with inspection/insurance expiry tracking | FRD B01 | Partial — multiple vehicles exist; expiry tracking partial | P2 |
| IDN-07 | **MFA / OAuth / social login** | UC Authentication V2 | New — intentionally out of MVP scope | P3 |
| IDN-08 | **Session management UI** — list/revoke sessions | UC Authentication V2; YAS W5 | Partial — backend done this pass; no client UI | P1 |

---

## 8. Delivery, merchant, fleet, freight and service verticals

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| VER-01 | **Merchant approval workflow + document review** before ACTIVE | UC CompetitiveFeatures/ServiceVerticals; admin matrix | Partial — registration auto-activates; activation endpoint exists | P1 |
| VER-02 | **Provider approval for garages/roadside** | UC ServiceVerticals | Partial — providers auto-activate | P2 |
| VER-03 | **Ramadan/iftar slot rules** (capacity, pre-order windows) on generic slot model | UC ServiceVerticals | Partial — generic slots exist | P2 |
| VER-04 | **Maintenance vertical** (garages, records, bookings) | UC CompetitiveFeatures §4 | New | P3 |
| VER-05 | **Delivery public tracking token** (currently stored but unused) | UC CompetitiveFeatures §5 | Partial | P1 |
| VER-06 | **Recipient PIN/photo proof**, signature proof | UC ServiceVerticals; KIM requirements | New | P1 |
| VER-07 | **Multi-stop deliveries**, scheduledAt, dimensions/fragile, GROCERY enum | UC ServiceVerticals | New | P1 |
| VER-08 | **Driver service-type toggle** (ride/food/courier modes) | UC ServiceVerticals | New | P2 |
| VER-09 | **Parcel seat piggyback** on intercity shared rides | UC SharedRides §10 | New | P2 |
| VER-10 | **Freight orders/bids/capacity/stops** (weight classes <5 kg, 5–500, 500+; fragile/perishable/hazardous; insurance; time slots) | UC CompetitiveFeatures §6; TRP03 gap | New | P3 |
| VER-11 | **Fleet V2**: cargo bikes, native BLE, QR-native flow, low-battery sweep, end-ride zone/capacity re-check | UC CompetitiveFeatures §7 | Partial | P2 |
| VER-12 | **WAV / specialized transport** | UC CompetitiveFeatures §10 | New | P3 |
| VER-13 | **Money delivery hardening**: trust > 85, 6-digit code 30-min/3 attempts, sender/recipient ID, signature+photo, insurance scaled by amount, 5-s GPS | TRP03 gap | New — high legal/operational risk; not a near-term addition | Rejected (for now) |
| VER-14 | **Intercity routes/RidePosting/DriverCityAssignment** | UC CompetitiveFeatures §2 | New | P2 |
| VER-15 | **Corporate courier accounts** | UC CompetitiveFeatures §11 | New | P2 |
| VER-16 | **Marketplace route price stats + driver preferences** | UC CompetitiveFeatures §9 | New | P2 |

---

## 9. Maps, offline and realtime

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| MAP-01 | **Valhalla fallback routing** + route instructions | UC FunctionalRequirements; Maps module; YAS W4 | New — OSRM-only backend; Valhalla in env only | P1 |
| MAP-02 | **MapLibre Phase B–D**: native rendering, turn-by-turn, route recalculation, offline | UC ADR-0020 | Partial — web stub + WebView bridge; no instructions/nav/offline | P2 |
| MAP-03 | **Offline sync**: queue requests/location/messages, replay on reconnect | UC OfflineSync module; U92 specs | New | P2 |
| MAP-04 | **Nominatim reverse-geocode cache rounded to 500 m** | U92 specs | New | P2 |
| MAP-05 | **Map-provider fallback chain** | KIM exhaustive requirements | Partial — Photon fallback exists; maps provider chain not | P2 |
| MAP-06 | **Indoor navigation / multimodal routing** | UC Maps V2 | New | P3 |
| MAP-07 | **Geo-partitioned realtime channels**: 5 km cells + 8 neighbours, dedupe, hysteresis, <1.5 s p95 | UBAR01 ADR-007 | New | P3 |
| MAP-08 | **Socket.IO Redis adapter** for multi-instance realtime | UC Realtime V2 | New | P2 |
| MAP-09 | **WebRTC voice/video**, typing indicators, read receipts, image/location chat | UC Realtime V2 | Partial — call sessions/recording, message readAt schema; no media | P3 |
| MAP-10 | **Offline GPS buffer with replay** (SQLite/WorkManager) | U92 specs | New | P2 |

---

## 10. Platform, operations, contracts and quality

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| OPS-01 | **Request correlation + Prometheus metrics** | UC gap (common practice) | **Implemented** this pass | — |
| OPS-02 | **OpenAPI export/diff against Yassir harness + mapping table** | YAS W4 | Partial — Swagger live; no exported contract/diff | P1 |
| OPS-03 | **Contract tests** (Pact or schema-driven) | UC TestingStrategy; YAS harness | New — docs claim Pact but no suite exists | P1 |
| OPS-04 | **Load tests**: k6 trip lifecycle, REST + WebSocket profiles, p95 thresholds | U92 load; RX k6; TRP-GH | New — no `tests/load` | P1 |
| OPS-05 | **Chaos scenario catalogue**: concurrent requests, token tampering, rate-limit bursts, duplicate booking, network timeout, concurrent uploads, surge-boundary coords | RX chaos journey | New — UberCole stress is embedded, not standalone | P1 |
| OPS-06 | **Security test suites**: auth bypass, CSRF, SQLi, XSS + OWASP/ZAP/Snyk gate | TRP-GH security; RX audit | New | P1 |
| OPS-07 | **Playwright API-mock layer + deterministic fixtures** for admin/dispatcher UI | TRP-GH e2e utils | New | P2 |
| OPS-08 | **Golden path** as single definition of done, 16 steps, 4 actors, every payment/state path | CHOP golden path | Partial — UberCole has E2E journey; not one canonical doc/gate | P1 |
| OPS-09 | **Startup diagnostics chain + preflight + LAN-only `/debug/*` + smoke script** | U92 specs922 | New | P2 |
| OPS-10 | **Prometheus alert rules** | TRP-GH | New — metrics now available | P2 |
| OPS-11 | **STRIDE threat model** | UBAR01 | New (doc) | P1 |
| OPS-12 | **DR runbook / RTO-RPO table** | FRD phase 4; TRP03 | New (doc) | P2 |
| OPS-13 | **Observability golden signals tied to UI**: driver time-to-glass <1.5 s, cold start <2.5 s on Tecno/Infinix, map ≥50 FPS | UBAR01 NFR/observability | New | P2 |
| OPS-14 | **Event-loop/queue metrics** beyond HTTP | TRP-GH | New | P2 |
| OPS-15 | **Dependency audit gate** — current install reports 37 advisories (5 critical) | This audit | New | P0 (security triage) |
| OPS-16 | **Bidi/RTL CI screenshot tests** | YAS W5 | New | P1 |
| OPS-17 | **Feature flags consumed by clients + per-city overrides** | UC CompetitiveFeatures; YAS | Partial — public endpoint exists, no client use/per-city | P1 |
| OPS-18 | **Saved places duality consolidation** | UC GapAnalysis | Partial — two working endpoint families | P2 |
| OPS-19 | **Admin capability matrix refresh** | UC docs | New (doc) | P2 |
| OPS-20 | **Docs truth pass** (stale Stripe/languages/app count/testing claims) | This audit | New (doc) | P1 |

---

## 11. UX, localization, accessibility and design

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| UX-01 | **FR/AR RTL via logical properties**, Western digits override (`latn`), LTR numeric inputs, DZD formatting | UBAR bilingual | Partial — mobile forceRTL exists; web `dir` missing; bidi tests absent | P1 |
| UX-02 | **Darja locale `ar-DZ-darja`** with French code-switching, fallback French→MSA, tone by message class | MOTO darja | New | P2 |
| UX-03 | **Wilaya + commune selected before street**, 58 wilaya codes | UBAR wilaya-commune | Partial — cities exist; address hierarchy unclear | P2 |
| UX-04 | **Slide-to-confirm with keyboard/tap-accessible fallback**, 4-dot progress, status pills, tabular money | CHOP design-system | New | P2 |
| UX-05 | **Server-driven home config**: featureFlags + vehicleTypes + actionCards with priority/factory | KIM spec01/API contracts | New | P2 |
| UX-06 | **Share-ETA tracking link with 15-minute expiry** | KIM spec01 | New | P2 |
| UX-07 | **Per-screen spec template**: ASCII frame, states, API contract, accessibility, test hooks | CHOP screens | Partial — ScreenRegistry exists; not this depth | P2 |
| UX-08 | **Component trees per app** | KIM | New (doc) | P2 |
| UX-09 | **Executable design tokens + interactive RTL/theme prototype + measured WCAG critique** | YAS design/prototype | Partial — Aurora tokens exist; prototype/critique archive useful | P2 |
| UX-10 | **WCAG AA, 44 px targets, contrast checks, screen-reader keys** | UBAR01; UBAR | Partial | P1 |
| UX-11 | **Accessibility mode** with TTS directions + high contrast | KIM31 compliance | New | P3 |
| UX-12 | **Neomorphic dark UI** | KIM/IND/UC502 | **Rejected** — conflicts with Aurora design language, accessibility risk, bugs in source (all-black palettes) | — |
| UX-13 | **Merchant app missing from ScreenRegistry/design README** | This audit | Partial (doc) | P1 |

---

## 12. Test/design assets worth reusing

| ID | Asset | Source | Status | Priority |
|---|---|---|---|---|
| AST-01 | **Genetic E2E engine** with chromosomes, crossover/mutation/tournament/elitism and 12 fault types | MOTO `genetic-simulation` | New — promising but 19/20 generations scored 0; adapt, do not claim success | P2 |
| AST-02 | **Fault injector**: GPS drift/jump, WS disconnect, session expire, payment timeout/decline, slow query, flood, stale location, clock skew | MOTO | New | P2 |
| AST-03 | **Chaos journey catalogue** + standalone journey runner | RX | New | P1 |
| AST-04 | **Trip lifecycle k6 + WS load profiles** | U92 | New | P1 |
| AST-05 | **Security suites + OWASP checklist + ZAP/Snyk scripts** | TRP-GH; RX | New | P1 |
| AST-06 | **Playwright `ApiMock` + fixtures** | TRP-GH | New | P2 |
| AST-07 | **Time-of-day demand simulators** (rush/leisure/airport, seed generators) | ID2 | New | P2 |
| AST-08 | **Golden-path acceptance spec with negative/race matrix** | CHOP | New | P1 |
| AST-09 | **Per-screen spec + accessibility template** | CHOP | New | P2 |
| AST-10 | **Component trees** | KIM | New | P2 |
| AST-11 | **Executable tokens + RTL prototype + measured contrast** | YAS | New/partial | P2 |
| AST-12 | **OpenAPI/AsyncAPI/RBAC/schema contracts** | YAS harness | New | P1 |
| AST-13 | **413 offline PIL mockup generator** (hardcoded path must be fixed) | UBAR01 | Rejected for now — existing mockups suffice | — |

---

## 13. Explicitly rejected or deferred ideas

| Idea | Source | Reason |
|---|---|---|
| Stripe/card payments, cloud maps, Firebase/Supabase, Vercel/DataDog/SendGrid as required services | KIM, IND, TRP, FRD | Conflicts with local-first, no-paid-cloud, cash/DZD strategy (UC ADR-0013) |
| 8–13 microservices, Kafka/Spark/Druid, Kubernetes/Istio/Patroni, multi-region | RX, UC502, IND, FRD | Huge operational cost at current single-city scale; modular Fastify monolith + Compose is correct |
| Three “single sources of truth” in one project; multiple status docs | U92, KIM, IND | Spec drift; consolidate before adding more |
| 11 verticals including home repair, freight, money delivery | TRP03 | Scope explosion; current verticals are already broad; stage later |
| DeepFace/Tesseract/Vosk/LibreTranslate/TFLite/Mahout AI stack | TRP03 | Heavy, legally risky biometrics, low MVP value |
| Face match / biometric KYC | TRP03 | Requires DPIA/legal basis; not without Algerian counsel |
| Money-delivery/cash transport | TRP03 | Insurance, licensing, trust-score prerequisites far beyond MVP |
| “111 tests, 98 % pass” / “production ready” claims | KIM31, KIM, MOTO | Evidence is file existence/string checks or 0-fitness simulations |
| Shared test password/OTP, demo login bypass | MOTO, KIM, TRP | Security holes |
| Neomorphic dark UI | KIM, IND, UC502 | Inconsistent with Aurora, accessibility and broken source palettes |
| Double-charging commission formula | UC502 | Arithmetic error; rider and driver both charged commission |
| Advertising auction now | MOTO | Needs marketplace liquidity first |
| Carbon/EV scoring now | KIM31 | Needs telemetry and loyalty redesign; low priority |
| Lagos/NGN defaults, $/911 assumptions | UBAR01, FRD | Wrong market; keep only the mechanics |
| RLS as the *only* authorization layer | UBAR | Server-side authz remains mandatory; RLS only as defence-in-depth if Postgres direct access grows |

---

## 13A. GitHub-only deltas found after the first harvest

These came from direct inspection of the cloned GitHub repositories because one harvest worker hit an external usage limit. They are not duplicates of the local-source rows above.

| ID | Idea and mechanic | Source | Status | Priority |
|---|---|---|---|---|
| GH-01 | **Premium matching criteria** — verified/top-rated drivers, vehicle quality, customer preference filters, 20–30 % premium fee | TRP-GH `premium_driver_matching_prd.md` | New — UberCole has premium vehicle type; no premium-only pool/preferences | P2 |
| GH-02 | **Profit/leakage dashboard** — revenue, margin, leakage alerts, optimisation recommendations | TRP-GH `profit_optimization_engine_prd.md` | New — admin analytics exists; no leakage/profit model | P3; reject ROI claims |
| GH-03 | **AI/rule-based support routing** — sentiment, priority, confidence, escalation rules, human agent assignment | TRP-GH `ai_support_technical_specification.md` | New — support tickets exist; no automated routing/confidence | P3; local rules first, no cloud LLM |
| GH-04 | **Canonical spec refactor** — locked vocabulary, module ownership, explicit API/event/schema contracts, deterministic state machines | TRP-GH `specs103.md` | New (document contract) | P1 |
| GH-05 | **Matching ETA cache** — precompute nearby-driver ETA for 1 minute; cached driver lists | TRP-GH testing/performance | New | P2 |
| GH-06 | **Phased RTM** with “not started / complete” milestone tracking and verification checklist | RF `RTM.md`, `UBER_CLONE_SPEC.md` | Partial — UberCole has log/roadmap; use RTM format for future work | P2 |
| GH-07 | **Driver subscriptions / advertising / data services** revenue split targets | API `docs/SPEC.md` | New | P3; overlaps MON-01/MON-06 |
| GH-08 | **Clerk, Stripe, Google Maps** stack | RF spec | **Rejected** — violates local-first/no-paid-cloud and UC cash-only ADR | — |

---

## 14. Net result

**Nothing valuable is lost:** the unique ideas are recorded with sources, and the raw supporting docs are archived.

**The implementation gap is narrower than the docs make it look.** UberCole already has the product breadth. The highest-value missing layer is *integrity and explainability*, not more verticals:

1. money ledger + cash reconciliation,
2. trust/safety governance + fraud signals,
3. dispatch fairness + decision traces,
4. immutable audit,
5. contract/load/security testing.

Those are sequenced in `03-implementation-backlog.md`.
