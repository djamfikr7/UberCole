---
status: draft
last_updated: 2026-07-28
title: Phased Roadmap
---

# Phased Roadmap

UberCole is delivered in three phases: **MVP → V1 → V2**. Each phase has clear exit criteria.

## Phase Overview

```mermaid
gantt
    title UberCole Roadmap
    dateFormat YYYY-MM-DD
    section MVP
    Auth & User onboarding          :m1, 2026-07-01, 30d
    Trip request & matching         :m2, after m1, 30d
    Pricing & cash payments         :m3, after m1, 30d
    Realtime location               :m4, after m2, 20d
    Ratings & basic admin          :m5, after m3, 20d
    section V1
    Cash reconciliation & fleet ops :v1a, after m5, 30d
    Wallet & promotions             :v1b, after v1a, 30d
    Surge pricing                   :v1c, after v1a, 20d
    Multi-city & fleet ops          :v1d, after v1c, 30d
    section V2
    In-app messaging               :v2a, after v1d, 30d
    Support ticketing               :v2b, after v2a, 30d
    Analytics suite                 :v2c, after v2d, 30d
    Offline mode                    :v2d, after v1d, 30d
```

## MVP (Q3 2026)

**Goal:** Demonstrate end-to-end happy-path trip flow in a single city with cash-on-delivery payments (no online/card gateway — Algeria market).

- [x] [[Architecture]] spec approved
- [x] [[Business Rules]] spec approved
- [x] [[Functional Requirements]] approved
- [x] Monorepo scaffolding (npm workspaces, TypeScript strict)
- [x] [[modules/Authentication]]: register, login, JWT refresh tokens
- [x] [[modules/Users]]: rider & driver profiles
- [x] [[modules/Vehicles]]: vehicle registration, document upload
- [x] [[modules/Maps]]: geocoding (Photon), routing (OSRM) — service layer + API endpoints
- [x] [[modules/Trips]]: request → match → drive → complete (full lifecycle)
- [x] [[modules/Matching]]: nearest-driver greedy matching (BullMQ worker)
- [x] [[modules/Pricing]]: time + distance fare, base fare, surge, night surcharge, booking fee
- [x] [[modules/Realtime]]: driver location streaming via Socket.IO
- [x] [[modules/Payments]]: cash-on-delivery + wallet (driver-collected cash, driver confirms receipt, 75/25 settlement)
- [x] [[modules/Ratings]]: 1-5 star post-trip rating
- [x] [[modules/Admin]]: admin dashboard (user lookup, trip lookup, live KPIs)
- [x] Docker Compose dev environment complete
- [x] CI pipeline with lint, test, build
- [x] [[modules/Promotions]]: promo codes, validation, locking (pulled forward from V1)
- [x] Frontend wiring: all 4 apps (admin-web, dispatcher-web, rider-mobile, driver-mobile) call real API

**Exit Criteria:** A rider can register, request a trip, be matched, complete their trip, pay cash-on-delivery (driver confirms receipt), and rate the driver — all locally via Docker Compose.

## V1 (Q4 2026)

**Goal:** Production-ready in a single real city with multi-payment methods.

- [x] [[modules/CashPayments]]: cash-on-delivery, driver confirmation, 75/25 settlement, ledger reconciliation (delivered with the MVP cash pivot — see ADR-0013)
- [x] [[modules/Wallet]]: prepaid wallet, cash top-up reconciliation (admin-confirmed), balance ledger, driver withdrawal
- [x] [[modules/Promotions]]: referral discounts, first-ride-free (base promo codes/validation/locking already delivered in MVP)
- [x] [[modules/Pricing]]: dynamic supply/demand surge multiplier (Redis GEO-based) + zone-based surge (admin polygons)
- [x] [[modules/Matching]]: multi-zone dispatch (5→10→20 km fallback), auto-assign retry (5-driver cascade) — batched matching deferred to V2
- [x] [[modules/Notifications]]: in-app + Socket.IO realtime + FCM/SMS/SES channel stubs (actual SDK delivery V2)
- [x] [[modules/Dispatcher]]: manual assign/reassign override, available-drivers search, fleet ops dashboard
- [x] [[modules/Admin]]: surge zone CRUD, user ban/unban, analytics KPI dashboard
- [x] [[modules/Analytics]]: comprehensive KPI dashboard (trips, revenue, ratings, payment/vehicle/status breakdowns, 24h/7d/30d ranges)
- [x] Production deployment runbook documented

**Exit Criteria:** Live in 1 city with 1000+ trips/day, dispatch working across peak surge windows.

## V2 (Q1 2027)

**Goal:** Multi-city scale + enhanced customer experience.

- [ ] [[modules/Messaging]]: in-app rider-driver chat (Socket.IO-backed)
- [ ] [[modules/Support]]: support ticket lifecycle, CRM integration
- [ ] [[modules/Reviews]]: text reviews, moderation queue
- [ ] [[modules/OfflineSync]]: offline trip logging, optimistic queue
- [ ] [[modules/Maps]]: indoor navigation beta, route recalculation
- [ ] Multi-region deployment (Murakami blue/green)
- [ ] Federation: multi-operator platform
- [ ] Public API marketplace
- [x] [[modules/Negotiation]]: fare bargaining (offer → counter → rider pick → MATCHED trip; 60 s expiry; flag-gated) — ADR-0017
- [x] City model (ADR-0016): first-class `City` entity, pricing/promotion/zone FKs, admin CRUD, seed backfill
- [ ] [[modules/SharedRides]] (V2-b core IMPLEMENTED 2026-08-08; remaining: seat requests, threshold push notifications, ParcelSeat, VAN/MINIBUS onboarding): collectif lines + inter-wilaya shared rides + scheduled/gathering rides — seat-based, threshold semantics, BullMQ materialization
- [ ] [[modules/ServiceVerticals]] (MVP slices IMPLEMENTED 2026-08-08; remaining: merchant approval, slots, maintenance, parking zones, ParcelSeat): P2P moto, courier COD, food delivery, roadside, fleet scooters — cash-first, DZD, flag-gated

**Exit Criteria:** Operational in 3+ cities with federation ready.

## Milestone Tracking

Milestones tracked in [`GitHub Projects`](https://github.com) board. Each milestone is a milestone object with:

- Owner
- Due date
- Linked wiki pages (`[[modules/X]]`)
- Exit criteria checklist

## Change Log

| Date | Change |
|---|---|
| 2026-07-11 | Initial roadmap creation |
| 2026-07-13 | MVP checklist — all items checked off. Promotions pulled forward from V1. Frontend wired. Maps service + API added. |
| 2026-07-28 | Cash-only pivot (ADR-0013): Stripe removed. MVP goal/exit criteria and gantt updated card→cash. V1 CashPayments + Wallet checked off (delivered with the cash pivot); Promotions V1 re-scoped to referral/first-ride-free. |
| 2026-08-08 | V2 pulled forward: [[modules/Negotiation]] (fare bargaining, ADR-0017) + City model (ADR-0016) implemented behind `negotiable_pricing` flag. Migration `20260808120000_add_city_and_negotiation` (additive SQL applied via `db execute` due to pre-existing DB drift from a parallel checkout). |
| 2026-08-08 | DB drift fully reconciled (no data loss): parallel-checkout tables adopted into schema (DeviceToken, DriverQuest/Progress, DriverSubscription, NotificationPreference/Delivery, fee columns, UNDER_REVIEW), 3 foreign migration records reconstructed + checksums re-recorded, unfinished duplicate record removed, soft-delete migration applied, raw unmodeled geometry dropped — `migrate status` clean, `migrate diff` empty. Mobile wiring shipped: rider negotiate screen (polling) + driver negotiation-offer screen (socket) — realtime loop verified live. |
| 2026-08-08 | Algeria expansion designs accepted: ADR-0018 (SharedRides — collectif/inter-wilaya/scheduled gathering, seat-based) + ADR-0019 (ServiceVerticals — moto, courier, food, roadside, scooters; cash-first DZD). Specs in [[modules/SharedRides]] + [[modules/ServiceVerticals]]; implementation pending (V2-b onward). |
| 2026-08-08 | Vertical IMPLEMENTATION shipped (flags on): shared-rides (routes/templates/departures/bookings/cash-confirm + 5-min materialization worker), courier COD, food MVP, roadside jobs, fleet scooters — with rider screens (shared-rides/courier/food/roadside/fleet), driver screens (shared-rides + Jobs hub), admin Cities CRUD. Verified via API smoke (30 checks) + browser-driven flows on rider/driver/admin. Fixes: driver api-client Content-Type/400 bug, driver:status socket crash, stale worktree dev servers restarted from this workspace. Cities moved to DZD. |
| 2026-08-09 | All-in-one E2E + stress suite shipped (`tests/e2e/all-in-one-e2e.ts`): 30/30 checks — full journey (negotiation→trip→cash 75/25→admin/dispatcher visibility→shared rides→courier→food→roadside→fleet) + stress (8-rider negotiation flood, seat-booking race, unlock race, 10-way assign races, 300-event socket location flood, status flapping, trip burst; p95 70 ms, backend stable). Stress found + fixed TWO real races: seat booking oversold (7/4) and fleet unlock double-claim — both now atomic conditional updates. Press-button browser passes on all 4 apps (rider 5/5, driver PASS incl. live fare-offer socket banner, admin 7/7, dispatcher first-pass). Fixes from those passes: driver app socket auth (autoConnect+handshake token), driver location streaming (GEO + DB persistence), `negotiation:expired` UI clearing, dispatcher token refresh + Content-Type bug, 3 new `/dispatch/trips/:id` routes (detail/assign/cancel) — trips detail page now loads. |
| 2026-08-09 | **8-point expansion shipped** (P02–P08): (1) Communications — in-trip chat (messages core fixed: participant userId resolution), voice calls with lifecycle+guards+recording, rule-based AI chat assist (AR/EN/FR suggestions, conflict steering), SOS with admin/dispatcher ack — [[modules/Communications]]; (2) Grocery vertical — Merchant.kind + pickup slots + capacity guard (`SLOT_FULL`) + pickupWindow — [[modules/ServiceVerticals]] §Grocery; (3) Loyalty tiers — rider/driver BRONZE→PLATINUM with booking-fee discount, distance gate (403 TRIP_DISTANCE_EXCEEDS_TIER), heatmap gating, driver payout bonus — [[modules/LoyaltyTiers]]; (4) Localization — AR/EN/FR + DZD/units in `@ubercole/shared` i18n (reactive store + React provider), language switcher + RTL in both mobile apps, tab labels localized; (5) UI — trip-chat/call-history/safety-SOS (rider), active-trip chat/SOS buttons + tier card (driver), grocery + loyalty screens (rider), admin Loyalty & SOS page, dispatcher Live SOS section; (6) [[MapsServiceProposal]] + ADR-0020 (MapLibre + Valhalla, phased, $0); (7) E2E extended to **59/59 checks** (Part C: chat/assist/calls/recording/SOS/tiers/distance-gate/heatmap/grocery + errors), p95 63 ms; (8) browser press-button passes on all 4 apps (rider 13/13 incl. AR switch + cross-app chat, driver PASS, admin PASS, dispatcher PASS). Fixes found by E2E: messaging routes `rider.userId` → `rider.id` (500 on real trips), grocery merchant re-registration idempotency in harness, driver tsconfig composite false for shared imports. Migration `comms_grocery_loyalty` applied; `migrate status` clean. |
| 2026-08-09 | **Super-app hub + merchant app shipped** (P-M05): (1) deep research on Yassir/Careem/Grab/Gojek multi-service UX → [[MultiServiceUX]] (service tile registry, unified Orders hub, resume cards, live strip, city-scoped tiles); (2) **apps/merchant-mobile** — third actor app (MERCHANT role added to UserRole + auth register + migration), Expo same architecture as rider/driver incl. web dev mode (:8083), tabs: Dashboard (stats + order inbox with status filters), Menu (items CRUD + availability toggle), Slots (pickup windows), Settings (language switcher); backend additions: `GET /merchants/me/orders` (paginated inbox), `GET /merchants/me/stats`, `PATCH /merchants/me/items/:id`, `GET /merchants/orders/me` (rider Orders hub), merchant view now includes slots; (3) **unified rider home** — Careem-style hub: map backdrop + city/loyalty top bar + unified search + 9-tile service registry (flag-gated by design) + trip/order resume card + live strip (scooters/stores counts) + 5th tab **Orders** (unified activity feed); (4) E2E **76/76** (Part D: 17 merchant checks incl. role register, onboarding, owner-guarded PATCH, inbox/stats, full rider→merchant order loop); (5) browser passes: rider hub 7/7 (tiles, Orders hub with DZD, AR switch), merchant app PASS (login redirect, dashboard, menu toggle, slots, AR) — fixes from passes: react-query key collision (`['merchant','me']` shared across incompatible shapes → `items.map` crash), post-login redirect to `/(tabs)/dashboard`, expo-router workspace symlink + react-18 resolveRequest pinning + CORS :8083. |

## Related

- [[Overview]]
- [[Vision]]
- [[Decision Log]]
