# 08 · Ride journey flow

**What this is:** the structural audit of one complete ride cycle in UberCole — states, transitions, inputs/outputs, events, logs, money and the driver-suspension hooks. The executable end-to-end suites are the runtime proof (see §7).

**Audit date:** 2026-12-15 · **Method:** read-only source and test inspection (no Docker, no tests, no installs were run for this document).

> **Current-state note (2026-12-25):** this is a historical source snapshot. Use the [cross-component ride state-flow contract](16-ride-state-flow-contract.md), the [2026-12-24 remediation audit](../../wiki/audits/2026-12-24-comprehensive-audit.md), and the [2026-12-25 state-flow defect register](../../wiki/audits/2026-12-25-state-flow-audit.md) for current findings. Do not carry old issue statements forward without checking the current source.

**Primary sources**

| Area | File |
|---|---|
| Trip HTTP API | `apps/backend/src/routes/trip.routes.ts` |
| Payment HTTP API | `apps/backend/src/routes/payment.routes.ts` |
| Active-status definition | `apps/backend/src/services/trip-status.ts` |
| Matching worker | `apps/backend/src/workers/matching.worker.ts` |
| Realtime / sockets | `apps/backend/src/realtime/socket.handlers.ts` |
| Stale-state reaper | `apps/backend/src/workers/stale-state.worker.ts` |
| Cancellation policy engine | `apps/backend/src/services/cancellation.service.ts` |
| Payment + settlement | `apps/backend/src/services/payments.service.ts` |
| Double-entry ledger | `apps/backend/src/services/ledger.service.ts` |
| Audit hash chain | `apps/backend/src/services/audit-chain.service.ts` |
| Driver suspension | `apps/backend/src/services/driver-suspension.service.ts` |
| Data model | `apps/backend/prisma/schema.prisma` |
| E2E suite | `tests/e2e/all-in-one-e2e.ts`, `tests/e2e/run-e2e.ts`, `tests/e2e/coverage-gap.ts` |
| UI E2E | `tests/e2e/simulator.spec.ts` + `tests/mobile-simulator/index.html` |

**File codes used in tables**

`TRIP` = trip.routes.ts · `PAY` = payment.routes.ts · `PAYSVC` = payments.service.ts · `MATCH` = matching.worker.ts · `SOCK` = socket.handlers.ts · `STALE` = stale-state.worker.ts · `CANCEL` = cancellation.service.ts · `LEDGER` = ledger.service.ts · `AUDIT` = audit-chain.service.ts · `SUSP` = driver-suspension.service.ts · `DISP` = dispatcher.routes.ts · `DOPS` = dispatch.routes.ts · `SETTLE` = settlement.routes.ts · `SCHEMA` = prisma/schema.prisma.

**Coverage labels used in §4**

`E2E-AIO` = `tests/e2e/all-in-one-e2e.ts` · `E2E-MA` = `tests/e2e/run-e2e.ts` · `E2E-GAP` = `tests/e2e/coverage-gap.ts` · `UI-E2E` = Playwright simulator suite · `UNIT:<file>` = a Vitest file · `NONE` = no test asserts this behaviour.

---

## 1. Terms

| Term | Meaning here |
|---|---|
| **Trip** | One ride record (`Trip` in `SCHEMA:342-426`), from request to a terminal state. |
| **State machine** | The rules for which status may follow which. In this codebase the rules live inline in each route, not in one shared engine. |
| **Terminal state** | A status no journey transition leaves: `COMPLETED`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_DRIVER`, `CANCELLED_BY_SYSTEM`, `NO_DRIVER_FOUND`. |
| **Active trip** | Any non-terminal status, including `SCHEDULED` (`trip-status.ts:13-21`). A rider may have at most one. |
| **Matching** | The BullMQ worker that searches Redis GEO for nearby online drivers and offers the trip sequentially (`MATCH:1-201`). |
| **Offer / accept** | The driver receives a `trip:offer` socket event; accepting publishes `accept` on a Redis channel the worker is subscribed to. |
| **PIN** | Four-digit pickup code generated at trip creation. The rider sees it from `MATCHED` onward; the driver must enter it to start the ride (`trip-pin.ts`). |
| **Cash / wallet** | `PaymentMethod`: the rider pays the driver in cash, or the rider wallet is debited at completion. |
| **Settlement** | The 75/25 split of the fare between driver earning and platform fee (`PAYSVC:81-88`), plus the rider's tier reward bonus. |
| **Ledger / double-entry** | Append-only money records where every transaction's debits equal its credits (`LEDGER:1-33`). `Wallet.balance` is a derived cache during the dual-write period. |
| **Idempotency key** | A unique string per business event; replaying it posts nothing new (`LEDGER:182-191`). |
| **Audit chain** | A DB-maintained hash chain over `AuditLog` rows; any edit, delete or insertion is detectable (`AUDIT:1-23`). |
| **Suspension** | Automated or manual blocking of a driver's account for low rating, unconfirmed cash, complaints or cancellations (`SUSP:1-16`). |
| **Grace period** | The first minutes of a trip during which cancellation is free (`CANCEL:22`). |
| **Stale** | A non-terminal trip with no progress for 24 h (or a `SCHEDULED` trip whose pickup time passed) (`STALE:26-33`). |

---

## 2. Component map

| Concern | Code | Notes |
|---|---|---|
| Create / list / read trips | `TRIP:85-396` | Rider-only create; role-scoped list; detail |
| Matching | `MATCH:36-201` | Radius 5→10→20 km, up to 5 sequential offers, 30 s each |
| Driver offers over sockets | `SOCK:198-226` | `trip:offer`, `trip:accept`, `trip:decline` |
| Pickup arrival / PIN start | `TRIP:733-800`, `SOCK:263-308` | REST is the production path; socket may only set `ARRIVED` |
| Completion + charge | `TRIP:399-476` → `PAYSVC:236-359` | Status first, then payment |
| Cash confirmation | `PAY:75-124` → `PAYSVC:368-461` | Driver confirms receipt |
| Cancel | `TRIP:551-623` | Status update only; no fee engine call |
| System cancel | `DOPS:386-398`, `STALE:45-72`, `TRIP:809-820` | Dispatcher override, 24 h reaper, dev cleanup |
| Scheduled rides | `TRIP:195-207, 286-302`, `MATCH:44-66` | Delayed job fires at pickup − 15 min |
| Ratings / tips | `TRIP:626-729` | Post-completion only |
| Payment / ledger / audit / suspension | `PAYSVC`, `LEDGER`, `AUDIT`, `SUSP` | See §6 |

---

## 3. The canonical ride lifecycle

### 3.1 States

| Status | Meaning | Written by |
|---|---|---|
| `REQUESTED` | Prisma default only | **Nothing** (no route creates it) |
| `SCHEDULED` | Booked for a future pickup | `POST /trips` with `scheduledFor` |
| `MATCHING` | Searching for a driver | `POST /trips` (immediate); worker flips `SCHEDULED` |
| `MATCHED` | Driver assigned | Matching worker, dispatcher, simulator, negotiation |
| `DRIVER_ARRIVING` | Driver en route to pickup | **Simulator only** (`sim-advance`) |
| `ARRIVED` | Driver at pickup, waiting for PIN | Driver (`/arrive` or socket) |
| `IN_PROGRESS` | Rider on board | Driver (`/start` with PIN) |
| `COMPLETED` | Ride finished, payment created | Driver (`/complete`) |
| `NO_DRIVER_FOUND` | Matching exhausted | Matching worker |
| `CANCELLED_BY_RIDER` | Rider cancelled (or dev cleanup) | Rider cancel, dev cleanup |
| `CANCELLED_BY_DRIVER` | Driver cancelled | Driver cancel |
| `CANCELLED_BY_SYSTEM` | Operator, reaper or dispatcher override | Dispatch console, stale reaper |

### 3.2 State machine (ASCII)

```
                   POST /trips
        ┌───────────────┴────────────────┐
        │ scheduledFor                   │ immediate
        ▼                                ▼
  ┌──────────────┐                 ┌──────────────┐
  │  SCHEDULED   │── delayed job ─▶│   MATCHING   │
  └──────────────┘   (pickup−15m)  └──────────────┘
                                      │        │
                          accept /    │        │ no eligible driver /
                          dispatch    │        │ all offers declined
                                      ▼        ▼
                                ┌──────────┐  ┌────────────────┐
                                │ MATCHED  │◀─│ NO_DRIVER_FOUND│  (dispatcher assign / sim-assign)
                                └──────────┘  └────────────────┘
                                   │     │
                     POST /arrive  │     │  sim-advance (dev only)
                                   │     ▼
                                   │  ┌────────────────┐
                                   │  │ DRIVER_ARRIVING│
                                   │  └────────────────┘
                                   │        │ POST /arrive
                                   ▼        ▼
                                ┌─────────────┐
                                │   ARRIVED   │
                                └─────────────┘
                                      │ POST /start {pin}
                                      ▼
                                ┌─────────────┐
                                │ IN_PROGRESS │
                                └─────────────┘
                                      │ POST /complete
                                      ▼
                                ┌─────────────┐
                                │  COMPLETED  │
                                └─────────────┘

  Cancellation branch (any of REQUESTED, MATCHING, SCHEDULED, MATCHED, DRIVER_ARRIVING):
    POST /trips/:id/cancel          ─▶ CANCELLED_BY_RIDER | CANCELLED_BY_DRIVER
    POST /dispatch/trips/:id/cancel ─▶ CANCELLED_BY_SYSTEM
    24 h stale reaper (10-min tick)  ─▶ CANCELLED_BY_SYSTEM (STALE_AUTO_CANCEL)
```

> `MATCHED → ARRIVED` directly is the implemented production path. `DRIVER_ARRIVING` is optional and has no production writer. `REQUESTED` is a ghost state (see §3.6).

### 3.3 Forward transitions

| # | From → To | Trigger | Endpoint / event | Input (required) | Output | DB writes | Side effects |
|---|---|---|---|---|---|---|---|
| C1 | ∅ → `MATCHING` | Rider | `POST /api/v1/trips` (`TRIP:85`) | pickup lat/lng/address, destination lat/lng/address; optional `stops[]` ≤2, `vehicleType`, `paymentMethod`, `promoCode` | `201 {trip, fare{estimate,breakdown,surge,promoDiscount}, tier, message}` | `Trip.create` (status `MATCHING`, generated `startPin`, fare breakdown, `routeEncoded` best-effort, promo fields, stops); `UsedPromotion` if a promo locked | BullMQ `find-driver` job; Redis surge demand (`registerDemand`); `AnalyticsEvent trip_requested` |
| C2 | ∅ → `SCHEDULED` | Rider | `POST /api/v1/trips` with `scheduledFor` (`TRIP:195-207`) | C1 fields + ISO datetime 60 min – 7 days ahead | same 201 shape | `Trip.create` (`SCHEDULED`, `scheduledFor`) | Delayed BullMQ job, `jobId = match-<tripId>`; **no** surge demand |
| C3 | `SCHEDULED` → `MATCHING` | Matching worker (delayed job) | no HTTP; emits socket `trip:status` (`MATCH:44-66`) | job `{tripId, pickupLat, pickupLng, vehicleType}` | socket `trip:status {tripId, status:'MATCHING'}` to `user:<riderId>` | `Trip.updateMany` where `SCHEDULED` → `MATCHING` (guarded) | `registerDemand`; `Notification RIDE_MATCHING_STARTED`; skips if the guarded update loses |
| C4 | `MATCHING` → `MATCHED` | Driver accepts | server→driver `trip:offer`; driver→server `trip:accept {tripId}` **or** `POST /trips/:id/accept` (`TRIP:528`) | `tripId`; driver JWT; trip must be `MATCHING` | REST `200 {message, tripId}`; socket `match:found {tripId, driverId}` to rider | `Trip.update {status:'MATCHED', driverId, matchedAt}` (`MATCH:153-156`) | `removeDemand`; `Notification RIDE_MATCHED` (rider), `TRIP_ASSIGNED` (driver); driver status unchanged |
| C5 | `MATCHING`/`REQUESTED`/`NO_DRIVER_FOUND` → `MATCHED` | Dispatcher or admin | `POST /dispatcher/assign` (`DISP:111`) or `POST /dispatch/trips/:tripId/assign` (`DOPS:360`) | `tripId` + `driverProfileId` (dispatcher) / `driverId` = user id (dispatch) | `200 {trip}` (dispatcher adds `message`) | `Trip.update {MATCHED, driverId, matchedAt}`; `AuditLog DISPATCH_ASSIGN` (dispatcher route only) | Rider + driver notifications (dispatcher route only); **no socket emit** |
| C6 | `MATCHING`/`REQUESTED`/`NO_DRIVER_FOUND` → `MATCHED` | Dev caller | `POST /trips/:id/sim-assign` (`TRIP:822`, non-production) | trip id; driver JWT or `driverProfileId` in body | `200 {trip, message}` | `Trip.update` | socket `trip:status MATCHED` + `match:found` |
| C7 | `MATCHING` → `NO_DRIVER_FOUND` | Matching worker | no HTTP; socket `match:failed` out (`MATCH:272-297`) | internal | socket `match:failed {tripId, reason}` to rider | `Trip.updateMany` where `MATCHING` (guarded) | `removeDemand`; `Notification NO_DRIVER_FOUND` |
| C8 | `MATCHED`/`DRIVER_ARRIVING` → `ARRIVED` | Driver | `POST /trips/:id/arrive` (`TRIP:779`) or socket `trip:status {tripId, status:'ARRIVED'}` (`SOCK:263-308`) | trip id; driver JWT; current status `MATCHED`/`DRIVER_ARRIVING` | `200 {trip}`; socket `trip:status ARRIVED` to `trip:<id>` | `Trip.update {ARRIVED, driverArrivedAt}` | socket emit |
| C9 | `MATCHED` → `DRIVER_ARRIVING` | Dev caller | `POST /trips/:id/sim-advance {status}` (`TRIP:863`, non-production) | `status` | `200 {trip}` | `Trip.update` | socket `trip:status`; **no production writer** |
| C10 | `ARRIVED` → `IN_PROGRESS` | Driver | `POST /trips/:id/start {pin}` (`TRIP:733`) | 4-digit `pin` (unless legacy `startPin` is null) | `200 {trip}`; `422 PIN_MISMATCH`; `429 PIN_ATTEMPTS_EXCEEDED`; `409 TRIP_NOT_ARRIVED`; `403` | success: `{IN_PROGRESS, startedAt, pinAttempts:0}`; mismatch: `pinAttempts++` | socket `trip:status IN_PROGRESS` |
| C11 | `IN_PROGRESS` → `COMPLETED` | Driver | `POST /trips/:id/complete` (`TRIP:399`) | trip id; driver JWT; status `IN_PROGRESS` | `200 {trip, payment{status, driverEarning, requiresConfirmation}}` | `Trip.updateMany` guarded → `COMPLETED` + `completedAt`; `Payment` upsert; Trip `paymentStatus/paymentId/fareFinal`; DriverProfile counters; possibly `DriverSuspension`; wallet + `WalletTransaction` + `LedgerTxn` (wallet pay) | `chargeTrip`; quest progress (fire-and-forget); `Notification TRIP_COMPLETED`; socket `trip:status COMPLETED` |

### 3.4 Exception, cancellation and recovery transitions

| # | From → To | Trigger | Endpoint / event | Input (required) | Output | DB writes | Side effects |
|---|---|---|---|---|---|---|---|
| C12 | any of `REQUESTED`, `MATCHING`, `SCHEDULED`, `MATCHED`, `DRIVER_ARRIVING` → `CANCELLED_BY_RIDER` / `CANCELLED_BY_DRIVER` | Rider or driver | `POST /trips/:id/cancel {reason?}` (`TRIP:551`) | trip id; ownership; cancellable status | `200 {trip}`; `409 CANNOT_CANCEL`; `403` | `Trip.update {status, cancelledAt, cancelReason}` | Remove delayed job (`SCHEDULED`); `removeDemand` (`MATCHING`); notification to other party; socket `trip:status`. **No fee, no driver metrics, no re-match** |
| C13 | any active → `CANCELLED_BY_SYSTEM` (dev cleanup: `CANCELLED_BY_RIDER`) | Dispatcher/admin, reaper, dev | `POST /dispatch/trips/:tripId/cancel` (`DOPS:386`); reaper every 10 min (`STALE:45-72`); `POST /trips/cleanup-active` (`TRIP:809`) | trip id | `200 {trip}` or none | `Trip.update` status + `cancelledAt` + reason (`Dispatcher override`, `STALE_AUTO_CANCEL`); cleanup writes status only | **None**: no notification, no audit |
| C14 | `NO_DRIVER_FOUND` → `MATCHED` | Dispatcher/admin/dev | same as C5 / C6 | same as C5 / C6 | same | same | same |
| C15 | `MATCHED`/`DRIVER_ARRIVING`/`ARRIVED` → `MATCHED` (new driver) | Dispatcher/admin | `POST /dispatcher/reassign` (`DISP:178`) | `tripId`, `newDriverProfileId` | `200 {trip, message}` | `Trip.update {driverId, matchedAt, status:'MATCHED'}`; `AuditLog DISPATCH_REASSIGN` | Notifications: old driver released, new driver assigned, rider told; no socket emit |

### 3.5 Post-terminal actions (no status change)

| # | Trip state | Actor | Endpoint | Input | Output | DB writes | Side effects |
|---|---|---|---|---|---|---|---|
| P1 | `COMPLETED` | Driver | `POST /payments/:tripId/confirm` (`PAY:75`) | trip id; driver JWT; cash payment `PENDING` | `200 {confirmed, paymentId, driverEarning, wasLate, message}`; `404/409/403/422` | `Payment → SUCCESS` (+ `confirmedAt/By`, `settledAt`), `Trip.paymentStatus SUCCESS`, driver wallet + ledger, `unconfirmedPayments--`, `lateConfirmations++` if >24 h | `Notification PAYMENT_CONFIRMED` |
| P2 | `COMPLETED` | Rider or driver | `POST /trips/:id/rate` (`TRIP:626`) | `score` 1–5, optional `comment` | `200 {rating, newAverage, ratingSummary}`; `409 ALREADY_RATED` | `Rating` row; Trip `riderRating`/`driverRating`; profile `ratingAvg` (recency-weighted); possible suspension | Suspension re-evaluation when a rider rates a driver |
| P3 | `COMPLETED` | Rider | `POST /trips/:id/tip` (`TRIP:703`) | integer `amount` 1–10 000 | `200 {tip{amount, riderBalanceAfter, driverBalanceAfter}}`; `409 TIP_ALREADY_GIVEN` | rider wallet debit, driver wallet credit, two `WalletTransaction`s, two ledger movements, driver `totalEarnings++` | `Notification TIP_RECEIVED` |

### 3.6 Structural findings about the state machine

1. **`REQUESTED` is never written.** Both trip creators pass an explicit status (`TRIP:255`, `negotiation.service.ts:279`); only Prisma's default would produce `REQUESTED` (`SCHEMA:377`). The wiki diagram (`wiki/modules/Trips.md:138`) still shows it.
2. **`DRIVER_ARRIVING` has no production writer.** Only `sim-advance` sets it (`TRIP:863-887`). Production goes `MATCHED → ARRIVED`.
3. **No shared guard engine.** Rules are re-implemented per route; `trip-state-machine.test.ts:1-159` re-declares a private copy of the rules and tests the copy, not the routes.
4. **The post-accept write is unguarded** (`MATCH:153-156`): it overwrites whatever happened during the 30 s offer wait (cancel, dispatcher assign).
5. **Cancellation policy is not wired.** `cancellation.service.ts` (`evaluateCancellation` / `applyCancellationFinancials`) has no caller; the cancel route only updates status.
6. **No no-show transition.** `ARRIVED` is not cancellable by either party (`TRIP:559`), so a rider who never appears leaves the driver with no exit except a dispatcher override or the 24 h reaper.
7. **Scheduled trips block immediate ones.** `SCHEDULED` is in `ACTIVE_TRIP_STATUSES`, so the same rider cannot request an ASAP ride while one is booked.

---

## 4. Step-by-step use cases and coverage

Each table lists the expected behaviour and what actually asserts it. "Covered" means an assertion exists, not merely that the path was exercised incidentally.

### 4.1 Request (`POST /trips`)

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Immediate request | `201`, `MATCHING`, fare breakdown, PIN hidden, matching job enqueued | Partial E2E | `E2E-AIO` C5 (`near`, `G6`, `J3`, `K1`): 201 + tier + numeric fare; `E2E-MA` full-ride-cycle step 2. Job/Redis assertions: none |
| Scheduled request | `201`, `SCHEDULED`, delayed job | Unit only | `UNIT:scheduled-ride.test.ts`; no E2E |
| Schedule out of window | `422 SCHEDULE_TOO_SOON/TOO_FAR/INVALID` | Unit | `UNIT:scheduled-ride.test.ts` |
| Non-rider calls | `403 FORBIDDEN` | **None** | — |
| Missing / invalid body | `400 VALIDATION_ERROR` | **None** | — |
| Rider already has an active trip | `409 ACTIVE_TRIP_EXISTS` | **None asserted** | `E2E-MA` tolerates a non-201; `E2E-AIO` pre-cleans instead |
| More than 2 intermediate stops | `422 TOO_MANY_STOPS` | **None** at route level | `UNIT:trip-stops.test.ts` only covers the constant/helper |
| Trip longer than tier cap | `403 TRIP_DISTANCE_EXCEEDS_TIER` | E2E | `E2E-AIO` C5 (40 km > BRONZE 30 km) |
| Invalid promo code | Silently ignored, no discount | Unit (pricing) | `UNIT:pricing.service.test.ts` `validatePromo`; no route E2E |
| OSRM routing down | Still `201`, `routeEncoded` null | **None** | Code is best-effort (`TRIP:222-225`) |
| Repeat request after completion | New `201` | **None** | — |
| Multi-stop fare | Summed leg-chain distance | Unit | `UNIT:trip-stops.test.ts` |

### 4.2 Matching (`MATCHING → MATCHED` / `NO_DRIVER_FOUND`)

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Offer delivered to nearest eligible driver | `trip:offer` on the driver socket | E2E | `E2E-MA` full-ride-cycle (real matching) |
| Driver accepts | `MATCHED`, `match:found`, notifications | Partial E2E | `E2E-MA` polls status only; `match:found` / notification rows not asserted |
| Driver declines | Next driver offered immediately | **None** | — |
| 30 s offer timeout | Next driver | **None** | — |
| All drivers declined / timed out | `NO_DRIVER_FOUND`, `match:failed`, notification | **None** | `E2E-MA` treats it as a matching failure, not a scenario |
| No drivers in 5/10/20 km | `NO_DRIVER_FOUND` with reason | **None** | — |
| Drivers nearby, wrong vehicle | Specific reason + adapted notification | **None** | — |
| Two drivers / late accept race | Exactly one assignment, loser gets a definitive answer | **None** | Backlog P1-4 (`docs/integration/03-implementation-backlog.md`) |
| REST accept when not offered | Should be rejected | **None** | `TRIP:528-548` always returns 200 if the trip is `MATCHING` |
| Dispatcher manual assign | `MATCHED`, audit entry, notifications | E2E (status only) | `E2E-AIO` A4; audit/notification not asserted |
| Driver offline | Not eligible | **None** | `MATCH:96-104` filters `ONLINE` |
| Driver already on a trip | Must not be offered another | **Not implemented** | No active-trip filter; nothing sets `BUSY` automatically |
| Rider cancels during the offer | Trip stays cancelled | **None** | `MATCH:153` overwrites unconditionally |
| Cancelled trip must not match | Stays cancelled; no driver assigned | **None** | `MATCH:153` overwrites unconditionally |

### 4.3 Pickup (`ARRIVED`, `IN_PROGRESS`)

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Driver marks arrival (REST) | `ARRIVED`, `driverArrivedAt`, socket event | E2E | `E2E-AIO` J3a |
| Driver marks arrival (socket) | Same, only from `MATCHED`/`DRIVER_ARRIVING` | Unit (constants only) | `UNIT:socket-guards.test.ts` |
| Wrong driver arrives | `403` | **None** | — |
| Arrival from a non-arrivable status | `409 TRIP_NOT_ARRIVABLE` | **None** | — |
| Start with correct PIN | `IN_PROGRESS`, `startedAt` | E2E | `E2E-AIO` J3c |
| Wrong PIN | `422 PIN_MISMATCH`, `pinAttempts++` | Unit helper only | `UNIT:trip-pin.test.ts`; route path **None** |
| Five wrong PINs | `429 PIN_ATTEMPTS_EXCEEDED` | Unit helper only | `UNIT:trip-pin.test.ts`; route path **None** |
| Start before arrival | `409 TRIP_NOT_ARRIVED` | **None** | — |
| PIN hidden from driver / pre-match rider | `startPin: null` | Unit | `UNIT:trip-pin.test.ts` |
| Negotiated / legacy trip (`startPin` null) | Starts without PIN | **None** | `TRIP:752-760`; all negotiation trips take this branch (`negotiation.service.ts:257-283` creates no PIN) |
| Double start | Only one transition | **None** | Update is unconditional |

### 4.4 Complete and pay

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Driver completes | `COMPLETED`, `completedAt`, `Payment`, socket + notification | E2E | `E2E-AIO` A2/J3; `E2E-MA` |
| Non-driver completes | `403` | **None** | — |
| Complete when not `IN_PROGRESS` | `409` | **None** | — |
| Cash payment | `PENDING`, driver earning = 75% | E2E + unit | `E2E-AIO` A2 wallet delta; `UNIT:payments.service.test.ts` `calculateSettlement` |
| Wallet payment | Rider wallet debited, payment `SUCCESS` | Unit only | `UNIT:payments.service.test.ts` (insufficient-balance path); no E2E wallet ride |
| Wallet insufficient at completion | Error surfaced, trip still completed | Unit only | `unit:chargeTrip` rejects; route returns `200` with a pending note (`TRIP:466-475`) |
| Driver confirms cash | `SUCCESS`, wallet +75%, ledger posted | E2E | `E2E-AIO` A2; no unit for `confirmCashPayment` |
| Double confirm | `409 ALREADY_CONFIRMED` | **None** | — |
| Non-assigned driver confirms | `403 NOT_ASSIGNED_DRIVER` | **None** | — |
| Late confirmation (>24 h) | `lateConfirmations++` | **None** | — |
| Refund | Wallet rider re-credit, driver reversal | Unit (partial) | `UNIT:payments.service.test.ts` rejects pending/missing; no success test |
| Admin refund endpoint | `200` | **None** | — |
| Ledger balanced after payment | Debits = credits | Unit + DB integration | `UNIT:ledger.service.test.ts`, `ledger.integration.test.ts`; no E2E ledger assertion |
| Wallet cache matches ledger | No drift | DB integration + script | `ledger.integration.test.ts`, `npm run ledger:reconcile` |
| Concurrent double complete | One wins, other `409` | **None** (code is guarded) | `TRIP:417-423` |

### 4.5 Post-trip

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Rider rates driver | Rating row, profile average, suspension re-check | Partial E2E + unit | `E2E-MA` (accepts 200 or 409); `UNIT:rating.service.test.ts`, `UNIT:driver-suspension.service.test.ts` |
| Duplicate rating | `409 ALREADY_RATED` | **None** | — |
| Rate a non-completed trip | `409 TRIP_NOT_COMPLETED` | **None** | — |
| Wrong rider/driver rates | `403` | **None** | — |
| Tip transfer | Rider wallet → driver wallet, ledger, notification | **None** | `UNIT:tip.test.ts` validates amounts only; `tipTrip` transfer untested |
| Duplicate tip | `409 TIP_ALREADY_GIVEN` | **None** | — |
| Tip with insufficient balance | `422 INSUFFICIENT_WALLET_BALANCE` | **None** | — |
| Payment summary | `GET /payments/:tripId` returns summary | E2E (reachability) | `E2E-AIO` A2 |
| Driver pending payments | `GET /drivers/me/pending-payments` (also `GET /payments/pending`) | E2E | `E2E-MA` scenario 4 |

### 4.6 Cancel, no-driver, scheduled, disconnect, no-show

| Case | Expected | Coverage | Evidence |
|---|---|---|---|
| Rider cancels before match | `CANCELLED_BY_RIDER`, can re-request | E2E (loose) | `E2E-MA` scenario 2 asserts status starts with `CANCELLED` or `NO_DRIVER_FOUND` |
| Rider cancels after match | Driver notified, no fee (today) | **None** | — |
| Driver cancels | Rider notified and re-matched | **None** | Re-match is not implemented despite the message at `TRIP:614` |
| Cancel after grace period | Fee + driver compensation | **None** | Engine `CANCEL:40-152` has no caller; no test file |
| Cancel from `ARRIVED`/`IN_PROGRESS` | `409` | **None** | — |
| Cancel someone else's trip | `403` | **None** | — |
| Scheduled cancel removes the delayed job | Job gone | **None** | `TRIP:584-592` |
| No-driver result | `NO_DRIVER_FOUND` + rider notification | **None** | — |
| Stale trip reaped after 24 h | `CANCELLED_BY_SYSTEM` | Unit only | `UNIT:stale-state.worker.test.ts` predicates; no integration |
| Dispatcher override cancel | `CANCELLED_BY_SYSTEM` | **None** | — |
| Driver disconnects mid-trip | Escalation / reassignment | **None** | Socket keeps the driver `ONLINE` while a trip is active (`SOCK:378-397`) |
| Rider no-show | Timer → fee → cancel | **Not implemented** | No code, no test |

---

## 5. Sequence: one cash ride

```
 Rider app                 Backend API                 Matching worker              Driver app
     │                         │                             │                         │
     │  POST /trips            │                             │                         │
     │────────────────────────▶│  Trip.create(MATCHING)      │                         │
     │                         │  BullMQ matching.add ──────▶│                         │
     │◀─ 201 {trip, fare} ─────│                             │  GEO 5 → 10 → 20 km     │
     │                         │                             │  trip:offer ───────────▶│
     │                         │                             │◀── trip:accept ─────────│
     │                         │                             │  Trip.update(MATCHED)   │
     │◀─ match:found ──────────│◀────────────────────────────│                         │
     │   Notification RIDE_MATCHED / TRIP_ASSIGNED           │                         │
     │                         │                             │                         │
     │                         │◀── POST /trips/:id/arrive ────────────────────────────│
     │◀─ trip:status ARRIVED ──│                             │                         │
     │   (rider reads PIN)     │                             │                         │
     │                         │◀── POST /trips/:id/start {pin} ───────────────────────│
     │◀─ trip:status IN_PROGRESS                           │                         │
     │                         │                             │                         │
     │                         │◀── POST /trips/:id/complete ──────────────────────────│
     │                         │  Trip.update(COMPLETED)     │                         │
     │                         │  chargeTrip → Payment PENDING (CASH)                  │
     │◀─ Notification TRIP_COMPLETED ─────────────────────────────────────────────────│
     │                         │◀── POST /payments/:tripId/confirm ────────────────────│
     │                         │  Payment SUCCESS · driver wallet +75% · ledger        │
     │                         │                                                        │
     │  POST /trips/:id/rate   │                                                        │
     │────────────────────────▶│  Rating · driver ratingAvg · suspension check         │
     │  POST /trips/:id/tip    │                                                        │
     │────────────────────────▶│  rider wallet → driver wallet (100%)                  │
```

---

## 6. Money and logs

### 6.1 Payment paths

| Method | When money moves | `Payment` row | Wallet / ledger | Failure mode |
|---|---|---|---|---|
| `CASH` | Rider pays driver physically; driver confirms in the app | `PENDING` at completion → `SUCCESS` on confirm → `REFUNDED` (admin) | On confirm: `DRIVER_PAYABLE` +75% (+ tier bonus), `PLATFORM_REVENUE` +25% (− bonus), `CASH_CLEARING` +100% | Driver never confirms → `unconfirmedPayments` grows and can suspend them after 15 (`PAYSVC:62`) |
| `WALLET` | Immediately at completion | `SUCCESS` at completion → `REFUNDED` (admin) | Rider `USER_WALLET` −fare → `PLATFORM_FLOAT` +fare; then `DRIVER_PAYABLE` +75% ← `PLATFORM_FLOAT` | Insufficient balance → no `Payment` row; trip stays `COMPLETED` with `paymentStatus PENDING` |

`FAILED` and `PROCESSING` exist in the enum (`SCHEMA:69-75`) but are never written.

### 6.2 Money cycle (ASCII)

```
                          CASH RIDE
  rider ──(cash fare, 100%)──▶ driver (physical cash)
                                  │
                                  │ driver confirms in app
                                  ▼
   Payment SUCCESS ──▶ DRIVER_PAYABLE +75% (+ tier bonus) ──▶ payout (admin) ──▶ driver
                   └─▶ PLATFORM_REVENUE +25% (− tier bonus)
                   └─▶ CASH_CLEARING +100%   (asset: cash the driver holds for the platform;
                                               no remittance step exists today)

                          WALLET RIDE
  rider ──(wallet fare, 100%)──▶ PLATFORM_FLOAT ──75%──▶ DRIVER_PAYABLE ──▶ payout ──▶ driver
                                                └─25% stays in PLATFORM_FLOAT
                                                   (no PLATFORM_REVENUE posting)

                          TOP-UP / TIP / PAYOUT
  cash to agent ──▶ USER_WALLET (+)                [top-up confirmed by admin]
  USER_WALLET ──▶ PLATFORM_FLOAT ──▶ DRIVER_PAYABLE [tip, 100% to driver]
  DRIVER_PAYABLE ──▶ PLATFORM_FLOAT ──▶ cash out    [payout confirmed by admin]
```

### 6.3 Ledger hook points

`postLedgerTx` is the single writer (`LEDGER:182`); `postWalletMovement` mirrors one `WalletTransaction` (`LEDGER:363-394`). Idempotency keys are `wallet-tx:<walletTxId>` or `payment:<paymentId>:cash`.

| Journey moment | Caller | Ledger txn type | Postings (normal side) | Key |
|---|---|---|---|---|
| Wallet trip payment | `PAYSVC:301` | `TRIP_PAYMENT` | `USER_WALLET` −fare / `PLATFORM_FLOAT` +fare | wallet tx id |
| Driver earning (cash or wallet) | `PAYSVC:498`, `PAYSVC:547` | `TRIP_EARNING` | `DRIVER_PAYABLE` +earning / `PLATFORM_FLOAT` −earning | wallet tx id |
| Cash confirmation | `PAYSVC:431-445` | `CASH_SETTLEMENT` | `CASH_CLEARING` +fare / `PLATFORM_FLOAT` +(fare−revenue) / `PLATFORM_REVENUE` +revenue | `payment:<id>:cash` |
| Tip | `PAYSVC:188`, `PAYSVC:208` | `TIP_SENT` / `TIP_RECEIVED` | `USER_WALLET` −tip / `PLATFORM_FLOAT` +tip; then `PLATFORM_FLOAT` −tip / `DRIVER_PAYABLE` +tip | wallet tx id |
| Refund | `PAYSVC:615`, `PAYSVC:649` | `REFUND` | rider `USER_WALLET` +refund / `PLATFORM_FLOAT` −refund; driver `USER_WALLET` −earning / `PLATFORM_FLOAT` +earning | wallet tx id |
| Payout confirm | `SETTLE:130-138` | `WITHDRAWAL` | `USER_WALLET` −amount / `PLATFORM_FLOAT` +amount | wallet tx id |
| Driver cash-out (direct) | `wallet.routes.ts:90-96` | `WITHDRAWAL` | same | wallet tx id |
| Cash top-up confirm | `admin.routes.ts:567` | `TOPUP` | `USER_WALLET` +amount / `PLATFORM_FLOAT` −amount | wallet tx id |
| Cancellation fee (unwired) | `CANCEL:112`, `CANCEL:138` | `CANCELLATION_FEE` / `CANCELLATION_COMPENSATION` | `USER_WALLET` −fee / `PLATFORM_REVENUE` +fee; `PLATFORM_FLOAT` −comp / `DRIVER_PAYABLE` +comp | wallet tx id |

The database enforces the balance invariant with a deferred constraint trigger (`LedgerEntry_balanced`, migration `20261214210624_ledger_core`) and makes entries append-only. `Wallet.balance` remains a cache; `reconcileWalletCaches` (`LEDGER:426-457`) compares it with the sum of `USER_WALLET + DRIVER_PAYABLE + MERCHANT_PAYABLE`.

### 6.4 Audit trail hook points

`AuditLog` rows are written by admin and dispatcher routes only. The DB trigger appends a hash-chain row per insert (`20261214000000_audit_hash_chain`); `verifyAuditChain` (`AUDIT:181-212`) re-derives the hashes and reports the first break; `GET /api/v1/admin-ext/audit-logs/verify` returns 200 when intact and 409 on tamper (`admin-extended.routes.ts:52-70`).

| Journey action | Writes `AuditLog`? | Where |
|---|---|---|
| Rider creates / schedules trip | No | — |
| Matching / accept / no-driver | No | — |
| Arrive / start / complete | No | — |
| Rider or driver cancels | **No** (despite the policy comment at `CANCEL:11`) | — |
| Dispatcher assigns | Yes | `DISP:150-158` |
| Dispatcher reassigns | Yes | `DISP:219-227` |
| Dispatcher override cancel | **No** | `DOPS:386-398` |
| Dispatch console assign | **No** | `DOPS:360-380` |
| Admin suspension / top-up / payout / refund | Yes | `admin.routes.ts`, `SETTLE` |

So the immutable trail proves **operator** actions, not the ride lifecycle itself.

### 6.5 Driver suspension hooks

| Hook | Where | Effect |
|---|---|---|
| Trip completion | `TRIP:440-453` | `totalTrips++`, `completedTrips30d++`, `unconfirmedPayments++` (cash), then `checkAndApplyAutoSuspension` |
| Rider rating | `TRIP:678-697` | Recompute recency-weighted `ratingAvg`, then `checkAndApplyAutoSuspension` |
| Cash confirmation | `PAYSVC:447-457` | `unconfirmedPayments--`, `lateConfirmations++`; **no** re-evaluation |
| Matching eligibility | `MATCH:96-104` | Only `status = ONLINE` drivers are offered trips |
| Manual admin action | `admin.routes.ts` (`/drivers/:id/suspend`, `/lift-suspension`) | Creates/lifts suspension, audited |
| Expiry sweep | `apps/backend/src/index.ts:290-303` | Hourly `processExpiredSuspensions` |
| Driver self-status | `driver.routes.ts:52-67` checks suspension for `PATCH /drivers/me`; **`SOCK:170-196` does not** | A suspended driver can emit `driver:status ONLINE` over the socket and become matchable again |

Thresholds come from `PAYSVC:59-74`: rating < 3.0 with 10+ trips, 15+ live unconfirmed cash payments, 10+ complaints, cancellation rate > 40% with 20+ recent trips; three temporary suspensions escalate to permanent. (The header comment in `SUSP:11-15` still says “5+ unconfirmed cash payments”; the enforced constant is 15.)

### 6.6 Events and logs catalogue

| Signal | Producer | Payload / fields | Persisted? | Journey moment |
|---|---|---|---|---|
| `trip:offer` | Matching worker → `user:<driverId>` | `tripId, timeout, fare, distanceMeters, pickupAddress, destinationAddress, vehicleType, paymentMethod` | No (socket) | Offer |
| `trip:accept` / `trip:decline` | Driver socket → Redis publish | `tripId` | No | Accept / decline |
| `match:found` | Worker → `user:<riderId>` | `tripId, driverId` | No | Matched |
| `match:failed` | Worker → `user:<riderId>` | `tripId, reason` | No | No driver |
| `trip:status` | Routes/worker → trip room (scheduled flip: rider room) | `tripId, status` (+ `stopArrived`) | No | Every transition |
| `driver:location` | Driver socket → dispatcher room + trip room | `driverId, lat, lng, heading` | Redis GEO + `DriverProfile.currentLat/Lng` | En route / in ride |
| `driver:status` | Driver socket → dispatcher room | `driverId, status` | `DriverProfile.status` | Online / offline |
| `Notification` rows | `notifyUser` | Types: `RIDE_MATCHING_STARTED`, `RIDE_MATCHED`, `TRIP_ASSIGNED`, `NO_DRIVER_FOUND`, `TRIP_CANCELLED`, `TRIP_COMPLETED`, `PAYMENT_CONFIRMED`, `TIP_RECEIVED` | DB + push/SMS/email attempts (`NotificationDelivery`) | Throughout |
| `AnalyticsEvent` | `trackEvent` | Only `trip_requested` for this journey (`TRIP:305`); plus `login_success` | DB | Request |
| `AuditLog` | Admin/dispatcher routes | See §6.4 | DB + hash chain | Operator actions |
| Pino logs | Fastify, worker, sockets | Request ids, matching decisions, errors | Console/file only | Throughout |
| BullMQ job records | `matching` queue | Job data, attempts, failures | Redis | Matching |
| Trip timestamps | `Trip` columns | `requestedAt, matchedAt, driverArrivedAt, startedAt, completedAt, cancelledAt` | DB (one value each, no history) | Milestones |

There is **no trip-status history table and no domain event log**, so a cycle can only be reconstructed from timestamps, notifications and logs.

### 6.7 Money findings

1. **Currency is inconsistent.** `chargeTrip` defaults `currency` to `USD` (`PAYSVC:273`) and the complete route does not pass one (`TRIP:434-438`), while the `Payment` schema default is `DZD` (`SCHEMA:615`), the ledger defaults to `DZD` (`LEDGER:186`), and user-facing text mixes `$` (`TRIP:459`) with `DZD` (`TRIP:725`).
2. **`fareFinal` is the estimate.** Completion charges `fareEstimate`; `actualDurationSec` is never written and the fare is never recomputed from the actual route.
3. **Wallet commission is not recognized as revenue.** The wallet path leaves the 25% in `PLATFORM_FLOAT`; only the cash path posts `PLATFORM_REVENUE`.
4. **Cash is not cleared.** `CASH_CLEARING` records the driver holding the fare, but there is no remittance step (the `outstandingPlatformFee` field on `DriverProfile` is never written), so a driver can keep the cash and withdraw the 75% wallet credit.
5. **Payouts debit the wrong account kind.** Withdrawals (`SETTLE:130`, `wallet.routes.ts:90`) call `postWalletMovement` with type `WITHDRAWAL`, which maps to `USER_WALLET` (`LEDGER:339-352`), while earnings accrue to `DRIVER_PAYABLE` / `MERCHANT_PAYABLE`. A payout can therefore hit `INSUFFICIENT_FUNDS` on `USER_WALLET` even when the wallet cache has balance; reconciliation hides this because it sums the three spendable kinds.
6. **Cancellation money is dormant.** The fee/compensation engine exists but is never invoked, so late cancellations cost nothing and compensate nobody.

---

## 7. Proof plan

This section defines how to turn the structural audit into runtime proof. Nothing here was executed while writing this document.

### 7.1 Preconditions

```powershell
# Infrastructure
docker compose -f infrastructure/docker-compose.yml up -d

# Database + seed
cd apps/backend
npx prisma migrate deploy
npx tsx prisma/seed.ts

# Backend (API :3001, Socket.IO :3002, matching worker)
npm run dev
```

The suites log in as seeded users (`rider@ubercole.test`, `driver@ubercole.test`, `admin@ubercole.test`, `dispatcher@ubercole.test`, `negdriver@ubercole.test`, `merchant@ubercole.test`). E2E also writes directly to the database, so it must run against the seeded dev database, not a throwaway one.

### 7.2 Commands

```powershell
# ── Unit + DB-backed integration tests (Vitest) ────────────────────────────
cd apps/backend
$env:TEST_DATABASE_URL = 'postgresql://ubercole:ubercole@localhost:5432/ubercole_test'
$env:DATABASE_URL      = 'postgresql://ubercole:ubercole@localhost:5432/ubercole_test?schema=public'
npx prisma migrate deploy --schema prisma/schema.prisma
npx vitest run

# ── Multi-agent journey E2E (real matching, sockets, cash payment) ────────
cd ../..            # repo root
npx tsx tests/e2e/run-e2e.ts        # leaves its dashboard :9473 alive by design

# ── All-in-one cross-vertical + stress E2E ─────────────────────────────────
npx tsx tests/e2e/all-in-one-e2e.ts

# ── Coverage-gap suite ────────────────────────────────────────────────────
npx tsx tests/e2e/coverage-gap.ts

# ── UI E2E (Playwright; simulator is auto-started on :9474) ───────────────
npx playwright test

# ── Everything, orchestrated (Git Bash / WSL on Windows) ──────────────────
bash scripts/run-all-tests.sh      # or: npm run test:all

# ── Money + audit proof ──────────────────────────────────────────────────
cd apps/backend
npm run ledger:reconcile          # exit 0 = no wallet/ledger drift

# Admin audit-chain verification (PowerShell)
$login = Invoke-RestMethod -Method Post -Uri http://localhost:3001/api/v1/auth/login `
  -ContentType 'application/json' -Body '{"email":"admin@ubercole.test","password":"admin12345"}'
Invoke-RestMethod -Uri http://localhost:3001/api/v1/admin-ext/audit-logs/verify `
  -Headers @{ Authorization = "Bearer $($login.accessToken)" }
```

> Note: `npm run db:test:reset` uses POSIX inline env syntax. On Windows, set `$env:DATABASE_URL` first and run `npx prisma migrate reset --force --skip-seed --schema prisma/schema.prisma` directly, or run it under Git Bash.

### 7.3 PASS criteria per phase

| Phase | Command | A PASS report must contain |
|---|---|---|
| Unit | `npx vitest run` | Summary `Test Files … passed` and `Tests … passed` with **zero failed**, exit code 0; the run includes the DB-backed files `ledger.integration.test.ts`, `audit-chain.integration.test.ts`, `auth-sessions.test.ts` (otherwise the DB proofs were skipped). |
| Journey E2E (multi-agent) | `npx tsx tests/e2e/run-e2e.ts` | `Scenarios: 6 passed, 0 failed`, `Steps: N/N passed`, `🚗 Full Ride Cycle (Cash Payment)` marked ✅, and the p95 latency line. **The process stays alive on purpose**; the exit code is not the verdict — read the summary, then stop it. |
| Journey E2E (all-in-one) | `npx tsx tests/e2e/all-in-one-e2e.ts` | Final `RESULT: N/N passed` and exit code 0; no line starting `✗ FAIL`; sections A1–A9, C1–C6, D1–D6, E1–E5, F1–F5, G6, H1–H5, I1–I6, J1–J6, K1–K4, S1–S9 all ✓; `total non-2xx` within the suite's expected tolerance (the tolerance is a bound, not a proof that every 4xx was deliberate). |
| Coverage-gap | `npx tsx tests/e2e/coverage-gap.ts` | `RESULT: N/N passed`, exit code 0. |
| UI E2E | `npx playwright test` | `1 passed`; screenshots written under `tests/e2e/screenshots/`; `captureLog` contains every stage in `EXPECTED_STAGES` (`TEST_START … TEST_COMPLETE`), including `PAYMENT_CONFIRM_DONE` and `RATING_DONE`. |
| Ledger | `npm run ledger:reconcile` | `ledger reconcile: OK — every Wallet.balance matches its ledger accounts`, exit 0. |
| Audit chain | `GET /admin-ext/audit-logs/verify` | HTTP 200 with `ok: true`, `breaks: []`, and `checked == auditRows` (409 means tampering was detected). |
| Suspension | `npx vitest run driver-suspension` | All threshold, escalation, lift and expiry tests pass. |

### 7.4 Manual checks for what no suite covers

These are the assertions the gap register (§8) needs until automated tests exist. Run them against the dev DB after a scripted journey.

```sql
-- 1. No driver has two active trips (assignment lock)
SELECT "driverId", count(*) FROM "Trip"
WHERE "driverId" IS NOT NULL
  AND status IN ('MATCHED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS')
GROUP BY "driverId" HAVING count(*) > 1;                       -- expect 0 rows

-- 2. A cancelled trip was never matched afterwards (cancel-vs-match race)
SELECT id, status, "driverId", "matchedAt", "cancelledAt" FROM "Trip"
WHERE status LIKE 'CANCELLED%' AND "matchedAt" > "cancelledAt"; -- expect 0 rows

-- 3. Every completed trip has a payment row (payment failure visibility)
SELECT t.id FROM "Trip" t LEFT JOIN "Payment" p ON p."tripId" = t.id
WHERE t.status = 'COMPLETED' AND p.id IS NULL;                  -- expect 0 rows

-- 4. Terminal trips carry their terminal timestamp
--    (dev cleanup-active is a known exception: it sets status only;
--     NO_DRIVER_FOUND has no terminal timestamp by design)
SELECT id, status FROM "Trip"
WHERE (status = 'COMPLETED'  AND "completedAt" IS NULL)
   OR (status LIKE 'CANCELLED%' AND "cancelledAt" IS NULL);      -- expect 0 rows

-- 5. No spendable ledger account is negative
SELECT id, kind, balance FROM "LedgerAccount"
WHERE kind IN ('USER_WALLET','DRIVER_PAYABLE','MERCHANT_PAYABLE','CREDIT_GRANT')
  AND balance < 0;                                             -- expect 0 rows

-- 6. Cash awaiting driver confirmation
SELECT t."driverId", count(*), sum(p.amount)
FROM "Payment" p JOIN "Trip" t ON t.id = p."tripId"
WHERE p.method = 'CASH' AND p.status = 'PENDING' GROUP BY 1;

-- 7. Cash the drivers hold for the platform vs. what was remitted
SELECT kind, balance FROM "LedgerAccount" WHERE kind IN ('CASH_CLEARING','PLATFORM_REVENUE');
```

---

## 8. Gap register

| Scenario | Expected behaviour | Current coverage | Risk |
|---|---|---|---|
| Assignment race (worker accept vs. dispatcher assign / cancel) | One winner; loser gets 409; no overwrite | **None** — `MATCH:153` updates unconditionally; backlog P1-4 | **High** — a cancelled trip can be resurrected or a driver silently replaced |
| Driver double-booking | A driver on a trip is never offered another | **None** — no active-trip filter in `MATCH:96-104`; `BUSY` is never set automatically | **High** |
| Driver disconnect mid-trip | Escalation, reassignment or timeout to the rider | **None** — driver kept `ONLINE`; trip waits for the 24 h reaper | **High** |
| Rider no-show at `ARRIVED` | Timer → fee → cancel | **Not implemented**; neither party can cancel `ARRIVED` | **High** — driver has no exit |
| Wallet payment failure at completion | Rider is told and can retry; payment is not silently skipped | Unit only (`chargeTrip`); route returns 200 with a pending note | **High** — completed but unpaid trips accumulate |
| Suspension bypass | A suspended driver cannot become available | **None** — `SOCK:170-196` has no suspension check (REST does) | **High** |
| Ride lifecycle audit | Every transition is in the immutable trail | **None** — only operator actions write `AuditLog` | **High** (compliance claim) |
| Accept race / late accept | Driver gets a definitive accepted/rejected answer | **None** — REST accept always 200; a late accept is silently lost | Medium |
| Cancel after grace period | Fee charged, driver compensated | **None** — `CANCEL` engine has no caller and no test | Medium |
| Driver cancel → rider re-match | Rider is automatically matched again | **None** — only a notification, despite `TRIP:614` | Medium |
| No-driver outcome | `NO_DRIVER_FOUND`, rider notified, retry works | Code exists; **no test forces it** | Medium |
| Scheduled ride lifecycle | `SCHEDULED → MATCHING` at pickup − 15 min; cancel removes job | Unit validators only; worker flip untested | Medium |
| Invalid PIN / lockout | `422` ×5 then `429`; no start | PIN helpers unit-tested; route untested | Medium |
| Currency consistency | `DZD` across Payment, ledger, UI text | **None** — `USD` default in `chargeTrip` | Medium |
| Fare finalization | Final fare from actual distance/time | **None** — estimate copied; `actualDurationSec` never written | Medium |
| Cash remittance / commission collection | Driver settles the 25% they hold | **None** — `CASH_CLEARING` grows; no job or endpoint | Medium |
| Wallet commission revenue | 25% posted to `PLATFORM_REVENUE` | **None** — stays in `PLATFORM_FLOAT` | Medium |
| Payout account kind | Withdrawal debits the earned payable account | **None** — `WITHDRAWAL` maps to `USER_WALLET` | Medium |
| Trip detail authorization | Only rider, assigned driver, admin/dispatcher can read | **None** — `TRIP:390-393` guards riders only; any driver can read any trip's rider phone | Medium |
| Repeated request | `409 ACTIVE_TRIP_EXISTS` | **None asserted** | Low |
| Tip transfer | One wallet tip, balanced ledger | Amount validation only (`UNIT:tip.test.ts`) | Low |
| Multi-stop stop arrival | In-order, idempotent | Route exists; **no test** | Low |
| Dev cleanup data quality | `cancelledAt` set on cleanup | **None** — `TRIP:815-818` writes status only | Low |
| Stale reaper user notice | Rider told the trip was cancelled | **None** — silent DB update | Low |

---

## 9. Summary

1. The forward journey is implemented end to end (request → matching → accept → arrival → PIN start → completion → cash/wallet charge → ledger → suspension hooks), and its happy path is exercised by the E2E suites and the simulator.
2. The state machine is enforced ad hoc per route rather than by one guarded engine, and the audit found real race and dead-end gaps: unguarded post-accept writes, no assignment lock, no driver-disconnect escalation, no rider no-show exit, an unwired cancellation-fee engine, a socket path that bypasses suspension, and lifecycle events missing from the immutable audit trail.
3. Use this document as the structural contract, then prove each phase with the commands in §7 and the manual SQL checks in §7.4; a phase is only "verified" when its PASS criteria in §7.3 are met, not when a scenario merely runs.
