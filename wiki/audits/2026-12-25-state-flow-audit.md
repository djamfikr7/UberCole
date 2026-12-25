# 2026-12-25 Formal State-Flow Audit & Defect Register

> Scope: initial specs (`Prompt01-03.md`, `IDEA.md`, `wiki/BusinessRules.md`, `wiki/modules/*`) vs the ACTUAL implemented architecture of UberCole: PostgreSQL/Redis + Fastify backend, BullMQ workers, Socket.IO realtime layer, rider-mobile, driver-mobile, admin-web, dispatcher-web, shared packages, and simulator scripts.
> Method: 7 parallel read-only auditors + independent verification agent + reference-model research against the local commercial ride-hailing corpus (`docs/integration/sources/yassir`, `indrive02`, `ubar01`, `uberclone92`, `ubar`, `motodelivery`) and Uber Engineering published principles.
> Verdict: the previous audit closed 56 localized defects, but the **cross-component state machine itself is not yet server-authoritative**. This document formalizes the intended machine and registers every remaining logical gap.

---

## 1. Canonical Trip State Machine (spec + reference-model target)

```mermaid
stateDiagram-v2
    [*] --> MATCHING : Rider POST /trips (immediate) / create+startPin+promo lock+enqueue+registerDemand+dispatch:alert
    [*] --> SCHEDULED : Rider POST /trips (scheduledFor) / create+delayed BullMQ job
    [*] --> MATCHED : Rider accepts negotiation offer / $tx create+fare frozen+surge bypass

    REQUESTED --> MATCHING : System matching job (dead in prod: creation skips REQUESTED)
    SCHEDULED --> MATCHING : Worker due pickup-15m / CAS flip+trip:status(user:rider)+push

    state "SEARCHING / OFFERED (ephemeral Redis)" as OFFERED {
        [*] --> Subscribed : Worker subscribes trip:offer:{tripId}:{driverUserId}
        Subscribed --> Emitted : emit trip:offer to user:{driverUserId} / 30s server TTL
        Emitted --> Accepted : socket trip:accept OR POST /trips/:id/accept
        Emitted --> Declined : socket trip:decline OR 30s TTL
    }
    MATCHING --> OFFERED : Worker GEO 5/10/20km + ONLINE + ACTIVE vehicle + free driver
    OFFERED --> MATCHED : Atomic single-winner CAS MATCHING→MATCHED + removeDemand + match:found + push×2
    OFFERED --> NO_DRIVER_FOUND : 5 declines/timeouts or 0 eligible / CAS + match:failed + push
    OFFERED --> OFFERED : Next candidate driver (never re-offer same driver)

    MATCHING --> NO_DRIVER_FOUND : Worker CAS + match:failed + push
    MATCHING --> MATCHED : Dispatcher /dispatcher/assign or /dispatch/trips/:id/assign (CAS + driver lock + emit)
    REQUESTED --> MATCHED : Dispatcher assign
    NO_DRIVER_FOUND --> MATCHED : Dispatcher assign (re-dispatch)
    MATCHED --> MATCHED : Dispatcher /reassign (evict old driver from trip room + emit)

    MATCHED --> DRIVER_ARRIVING : Driver starts navigation (unimplemented in prod)
    MATCHED --> ARRIVED : Driver POST /trips/:id/arrive OR socket ARRIVED / CAS + driverArrivedAt
    DRIVER_ARRIVING --> ARRIVED : Driver /arrive / CAS + driverArrivedAt
    ARRIVED --> IN_PROGRESS : Assigned driver POST /trips/:id/start + 4-digit PIN / CAS + startedAt + billing clock + SOS
    IN_PROGRESS --> IN_PROGRESS : Driver /stops/:stopId/arrive (in sequence) / stopArrived emit

    IN_PROGRESS --> COMPLETED : Assigned driver POST /trips/:id/complete / $tx CAS + chargeTrip + stats + trip:status
    COMPLETED --> PAYMENT_PENDING : CASH / Payment PENDING + driver unconfirmedPayments++ + driver can confirm via /payments/:tripId/confirm
    PAYMENT_PENDING --> PAYMENT_SUCCESS : Driver confirms cash / CAS PENDING→SUCCESS + atomic wallet+ledger credit
    COMPLETED --> PAYMENT_SUCCESS : WALLET / atomic debit rider + credit driver + ledger
    PAYMENT_SUCCESS --> REFUNDED : Admin /payments/:tripId/refund / CAS + reverse wallet+driver+ledger

    MATCHING --> CANCELLED_BY_RIDER : Rider /cancel / CAS + removeDemand + notify + emit
    MATCHED --> CANCELLED_BY_RIDER : Rider /cancel (fee policy) / CAS + notify + emit
    MATCHED --> CANCELLED_BY_DRIVER : Driver /cancel / CAS + notify + emit + cancelledTrips30d++
    DRIVER_ARRIVING --> CANCELLED_BY_DRIVER : Driver /cancel
    ARRIVED --> CANCELLED_BY_SYSTEM : No-show / dispatcher override / stale reaper / CAS + emit + demand cleanup
    IN_PROGRESS --> CANCELLED_BY_SYSTEM : Emergency / dispatcher override / stale reaper / CAS + emit

    COMPLETED --> [*]
    NO_DRIVER_FOUND --> [*]
    CANCELLED_BY_RIDER --> [*]
    CANCELLED_BY_DRIVER --> [*]
    CANCELLED_BY_SYSTEM --> [*]
```

**Invariant:** every transition is a single server-side `CAS` (`UPDATE ... WHERE id=? AND status IN (allowedFrom)`), writes an append-only `TripEvent` row with actor/from/to/reason/timestamp, then emits `trip:status` to `user:{riderId}`, `user:{driverUserId}`, `trip:{tripId}`, and `role:DISPATCHER`.

---

## 2. Driver Availability, Offer & Payment Lifecycles

```mermaid
stateDiagram-v2
    state "DriverProfile.status" as D {
        OFFLINE --> ONLINE : socket driver:status OR PATCH /drivers/me / no active suspension + no active trip / GEOADD + requeue
        ONLINE --> OFFLINE : socket OR REST OR deferred 10s disconnect grace (no active trip) / GEOZREM
        ONLINE --> ON_TRIP : MATCHED (must be set by atomic assign) / stop new offers + GEOZREM
        ON_TRIP --> ONLINE : COMPLETED or CANCELLED_* / GEOADD + resume offers
        ONLINE --> BUSY : PATCH /drivers/me only (dead: worker ignores BUSY; reconciler removes from GEO)
        ONLINE --> SUSPENDED_TEMPORARY : applySuspension / 7d / GEOZREM + socket disconnect + reject
        ONLINE --> SUSPENDED_PERMANENT : applySuspension / GEOZREM + socket disconnect + reject
        SUSPENDED_TEMPORARY --> OFFLINE : admin lift OR hourly expiry cron
        SUSPENDED_PERMANENT --> OFFLINE : admin lift only
    }
    state "Payment" as P {
        [*] --> PENDING : CASH on COMPLETED / chargeTrip + ledger clearing
        [*] --> SUCCESS : WALLET on COMPLETED / atomic debit+credit+ledger
        PENDING --> SUCCESS : POST /payments/:tripId/confirm / CAS PENDING→SUCCESS + driver credit
        SUCCESS --> REFUNDED : Admin refund / CAS + reverse wallet+driver+ledger
        REFUNDED --> [*] : terminal, no re-charge
    }
    state "SOS" as S {
        [*] --> OPEN : POST /sos (live GPS) / dispatch:alert to role:DISPATCHER + role:ADMIN
        OPEN --> ACKNOWLEDGED : POST /admin/sos/:id/acknowledge (CAS OPEN→ACKNOWLEDGED)
        ACKNOWLEDGED --> RESOLVED : POST /admin/sos/:id/resolve (missing)
    }
```

---

## 3. Component / Event / Room Contract Matrix (actual)

| Event | Emitter | Room (actual) | Listener | Status |
|---|---|---|---|---|
| `trip:offer` | matching.worker.ts:272 | `user:{driverUserId}` | driver-store | OK |
| `trip:accept` / `trip:decline` | driver-store + driver REST accept | Redis `trip:offer:{tripId}:{userId}` | matching.worker | **Dual-path, no offer ownership** |
| `match:found` | matching.worker.ts:180, trip.routes.ts:885 | `user:{riderId}` + `trip:{id}` (sim: trip only) | rider-tracking | **Dispatcher assign/reassign: no emit** |
| `match:failed` | matching.worker.ts:309 | `user:{riderId}` + `trip:{id}` | **NONE** | **Dead** |
| `trip:status` | trip.routes.ts ×8, socket.handlers.ts:471 | `trip:{id}` only | rider-tracking, dispatcher-web | **Driver app: no listener. Dispatcher: no trip:join. Rider: no `user:` emit, no STATUS_ORDER guard** |
| `trip:status MATCHING` | matching.worker.ts:57 | `user:{riderId}` | **NONE** | **Dead** |
| `driver:location` | driver:location handler | `role:DISPATCHER` + `trip:{activeTrip.id}` | dispatcher map, rider-tracking | OK (1s throttle) |
| `rider:location` | rider:location handler | `trip:{activeTrip.id}` | driver-store | **Dead: driver main socket never joins trip room** |
| `driver:status` | socket + disconnect handler | `role:DISPATCHER` | dispatcher drivers page | **ID mismatch: emits `userId`, UI compares `profile.id`** |
| `dispatch:alert` | trip.routes.ts:308, communications.routes.ts:289 | `role:DISPATCHER` | dispatcher alerts | **ADMIN in dispatcher console gets nothing** |
| `trip:error` | socket.handlers.ts:420,445,455,460,510 | emitting socket | **NONE** | **Dead** |
| `driver:status:rejected` | socket.handlers.ts:310,330 | emitting socket | driver-store | **REST PATCH /drivers/me rejection does not emit** |
| `notification:new` | notification.service.ts:80 | `user:{userId}` | **NONE** | **Dead** |
| `negotiation:response`, `:accepted`, `:withdrawn` | negotiation.worker.ts:95,101,120 | `user:{riderId}` | **NONE** | **Dead** |
| `negotiation:expired` | negotiation.worker.ts:115 | `user:{riderId}` | driver-store | **Wrong room** |
| `message:new` | socket.handlers.ts:524, messaging.routes.ts:109 | `trip:{id}` | rider/driver chat | OK |
| `emitToUserAndTripRoom` | socket.handlers.ts:58 | helper | **Never called** | **Dead helper** |

---

## 4. Consolidated Defect Register (P0 = state corruption / money risk, P1 = flow dead-end / wrong state, P2 = contract/UX drift)

### P0 — Server-authoritative state machine
| ID | Defect | Evidence | Impact |
|---|---|---|---|
| **S01** | `VALID_TRANSITIONS` exists only in a test file; no production transition gate, no Postgres trigger, no `TripEvent` append-only log | `services/trip-state-machine.test.ts:31-43`; `schema.prisma:342-426`; `wiki/BusinessRules.md:66` | Illegal/backward/skip transitions possible; no forensic timeline for disputes |
| **S02** | 12 of 18 trip mutations use read-then-`update` without status predicate (cancel, arrive, start, socket ARRIVED, dispatcher assign/reassign, reaper, sim-advance, dispatch cancel) | `trip.routes.ts:606,781,796,821,874,902`; `socket.handlers.ts:465`; `dispatcher.routes.ts:139,208`; `dispatch.routes.ts:396`; `stale-state.worker.ts:61` | Concurrent cancel/accept/complete/reaper overwrite each other; double `driverArrivedAt` + double emit |
| **S03** | Dev simulator endpoints let any authenticated user set arbitrary statuses and bulk-cancel any active trip; driver app actually calls `/sim-advance` for `IN_PROGRESS` | `trip.routes.ts:831-914`; `driver-mobile/active-trip.tsx:366,369` | PIN/payment/state guards bypassed in staging; production drift |
| **S04** | No DB partial unique indexes for one active trip per rider or per driver; no `@@unique([tripId,fromUserId])` on Rating; `Trip.paymentId` has no FK; `Trip.conversationId` never assigned | `schema.prisma:342-426,682-701`; `trip.routes.ts:118-130,228,688-693` | Double-booking under concurrency; duplicate ratings; payment mirror divergence |
| **S05** | Accept is Redis pub/sub with no offer ownership or single-winner lock; driver fires both socket + REST accept, socket payload lacks `tripId`; duplicate BullMQ jobs via reconnect requeue | `trip.routes.ts:549-569`; `socket.handlers.ts:374-384`; `driver-store.ts:101-108`; `matching.worker.ts:166-173`; `socket.handlers.ts:98-133` | Phantom accepts, arbitrary-driver claim, two concurrent offer promises |
| **S06** | Cash confirm non-atomic: `tx.payment.update({where:{tripId}})` without `status:'PENDING'`; `creditDriverWalletTx` read-then-write balance; `chargeTrip` upsert across methods/statuses can re-charge `REFUNDED` | `payments.service.ts:259,331-358,403,426,443,552-553`; `ledger.service.ts:373` | Double cash credit, wallet/ledger divergence, resurrection of refunded payments |
| **S07** | `/complete` commits COMPLETED before `chargeTrip`; on charge error returns 422 with trip COMPLETED and no Payment; `unconfirmedPayments` skipped | `trip.routes.ts:437-461,470` | Completed-but-unpayable cash trip; driver never sees pending cash |
| **S08** | Driver status split across socket + REST + GEO + reconciler; `ON_TRIP` never set; `BUSY` added to GEO but ignored by matching; suspension does not zrem/emit; matching ignores active trips | `driver.routes.ts:46-81`; `socket.handlers.ts:285-369,580-583`; `driver-geo.service.ts:15-37`; `matching.worker.ts:96-104`; `driver-suspension.service.ts:171-176` | One driver on two trips; suspended driver wins in-flight offer; GEO flapping |
| **S09** | Dispatcher assign/reassign and dispatch cancel are non-atomic, check only `status='ONLINE'` (no active-trip lock), emit no `trip:status`/`match:found`, do not evict old driver from trip room | `dispatcher.routes.ts:111-255`; `dispatch.routes.ts:359-401`; `socket.handlers.ts:402-428` | Double-assignment, stale rider UI, privacy leak to replaced driver |
| **S10** | Socket JWT/role cached at handshake; suspended/deleted user keeps mutating state; `trip:status` socket ARRIVED is a second unguarded write path | `socket.handlers.ts:138-163,202,287,374,436-481` | Stale authorization, double ARRIVED emit |

### P1 — Flow dead-ends, stale state & realtime wiring
| ID | Defect | Evidence | Impact |
|---|---|---|---|
| **F01** | Driver main socket never emits `trip:join`; `rider:location` and `trip:{id}` status/cancel events never reach driver; no `trip:status`/`trip:error` listener; only chat socket joins trip room | `driver-store.ts:309-325`; `active-trip.tsx:30`; `trip-chat.tsx:151-157`; `socket.handlers.ts:269,471` | Live rider pin dead; driver blind to cancellations/status refusals |
| **F02** | `emitToTripRoom` emits to `trip:{id}` only; dispatcher listens `trip:status` but never joins trip room; rider misses `trip:status` before trip-tracking mounts; `match:failed` and `trip:status MATCHING` have no listeners | `socket.handlers.ts:53-55`; `dispatcher-web/app/page.tsx:124`; `matching.worker.ts:57,309`; `rider-tracking.tsx:480-529` | Cancellations and no-driver-found invisible in realtime; UI depends on polls |
| **F03** | Rider `trip:status` and 3s poll apply status without `STATUS_ORDER` guard or request sequencing; terminal states equal rank; `SERVER_TO_STORE` omits `COMPLETED` | `rider-tracking.tsx:79-118,382-395,480-495`; `trip-store.ts:101-113,262` | Delayed event can regress COMPLETED → IN_PROGRESS and persist to cache |
| **F04** | Rider cannot cancel at `ARRIVED`/`IN_PROGRESS`; backend refuses; `resetTripState` cancels uncancellable trips (409) and unrelated `SCHEDULED` rides; 409 recovery only one retry | `rider-tracking.tsx:718-740,916-966`; `trip-store.ts:313-336`; `request-ride.tsx:667-702`; `trip.routes.ts:580-582` | Rider dead-end if driver stalls/abandons; permanent `ACTIVE_TRIP_EXISTS` loop |
| **F05** | Driver `complete()` can run with pending intermediate stops; `completedRef` keyed to screen not trip id; poll can regress phase; `acceptOffer` clears offer before server confirms; 3 overlapping GPS streams; logout OFFLINE not awaited; `statusRejection` never cleared | `active-trip.tsx:154,199-225,420-437,865-896`; `driver-store.ts:82-111,206-208,299-307`; `lib/auth.ts:45-79`; `background-location.ts:23` | Lost cash/rating frame, phantom accept, OFFLINE ghost, duplicate listeners |
| **F06** | No driver cash-confirmation closure: `GET /payments/pending` / `/drivers/me/pending-payments` never called; Continue ungated on cash confirm; rider app has no payment-confirmation/payment-failure state | `active-trip.tsx:420-453,789-794`; `driver.routes.ts:181-197`; `payment.routes.ts:130-153`; `rider trip-summary.tsx:324` | Uncollected cash lingers; driver suspension risk; silent wallet charge failure |
| **F07** | Cancellation fee/refund matrix and `cancellation.service.ts` are dead; `cancelledTrips30d` never incremented; `DRIVER_ARRIVING` and `REQUESTED` have no production writer; 90s auto-start and 50m auto-arrival unimplemented | `trip.routes.ts:571-650`; `cancellation.service.ts:40,88`; `driver-suspension.service.ts:120-126`; `BusinessRules.md:50-56,75-79` | Spec rules unenforced; cancellation suspension rule unreachable |
| **F08** | Surge demand `surge:demand` never removed on dispatcher cancel, stale reaper, assign/reassign, or complete; dispatcher alert `LONG_WAIT` never acknowledged on match; `acknowledgedAlerts` in-memory Set | `stale-state.worker.ts:61-66`; `dispatcher.routes.ts:111-255`; `dispatch.routes.ts:25,193-197`; `trip.routes.ts:308` | Demand leak, false surge, alerts shared across operators and lost on restart |
| **F09** | Stale reaper uses `requestedAt` (not `updatedAt`) even for `IN_PROGRESS`; cancels without status predicate or emit; `SCHEDULED` reaped before delayed job fires | `stale-state.worker.ts:29-66`; `services/trip-status.ts:24` | Can cancel an active/completing trip after 24h |
| **F10** | SOS uses pickup coords in both chat paths instead of live GPS; `safety.tsx` early return leaves `sendingSos=true`; `dispatch:alert` excludes `role:ADMIN`; SOS re-ACK allowed, no RESOLVED endpoint | `rider trip-chat.tsx:325-341`; `driver trip-chat.tsx:282-298`; `rider safety.tsx:45-51`; `communications.routes.ts:289-333` | Misleading emergency location, omitted admins, inconsistent incident state |
| **F11** | Dispatcher `driver:status` live update compares `profile.id` to emitted `userId`; `trip:status` listener dead; admin web has zero socket client; admin payments page optimistic `REFUNDED` with swallowed error and no polling | `dispatcher-web/app/drivers/page.tsx:58-60`; `socket.handlers.ts:360`; `admin-web/app/(dashboard)/payments/page.tsx:42-45` | Live driver status never updates; stale refund UI indefinitely |
| **F12** | Duplicate socket initializers leak listeners and re-emit `driver:status` on every reconnect/GPS fix; `getValidAccessToken()` can return `''` causing handshake loop while UI shows ONLINE; no `AppState` handling | `driver-store.ts:206,238-253`; `lib/auth.ts:37`; `background-location.ts:23`; `api-client.ts:76-83` | Replay/double side effects, silent offline driver |
| **F13** | Rider/driver `trip-chat.tsx` network errors unhandled; `initiateCall` reads wrong error field; no global trip ownership/socket outside `trip-tracking.tsx`; `rider:location` no role check or throttle | `rider trip-chat.tsx:149-158,215-247`; `socket.handlers.ts:258-278` | Stuck loading states, backgrounded app loses state, spoofable location |
| **F14** | Negotiation `negotiation:expired` sent to wrong room; driver `negotiationOffer` never clears; `chosenTripId` never cleared; no decline path | `negotiation.worker.ts:114-117`; `driver-store.ts:279-284,313`; `negotiation-offer.tsx:26-44` | Zombie negotiation cards |
| **F15** | `WORKERS_INLINE=false` without Socket.IO Redis adapter silently drops all worker emits; GEO reconciler only starts when `workersInline` | `index.ts:300-303,307,343`; `worker.ts:39-49` | Split-process deployment loses realtime + GEO reconciliation |

### P2 — Contract & spec drift
| ID | Defect | Evidence |
|---|---|---|
| **D01** | Shared types diverge from Prisma: `PaymentMethod.CARD` unsupported, `VehicleType` missing `VAN`/`MINIBUS`, `Trip` missing 5 fields, socket event map omits 12 events and wrongly permits client `trip:status`; no shared FSM module | `packages/types/src/index.ts:48-76,89-117,234-250`; `schema.prisma:31-84` |
| **D02** | i18n status labels and dispatcher `STATUS_COLORS` missing `SCHEDULED`/`CANCELLED_BY_SYSTEM`; invalid `trip.status.CANCELLED`; admin driver styles treat `PENDING` as driver status | `packages/shared/src/i18n.ts:134-144`; `dispatcher-web/lib/types.ts:37-48`; `admin-web/drivers/page.tsx:47-53` |
| **D03** | Payload drift: `TripStatusUpdate.timestamp` required by types but omitted by REST; `ChatMessage.conversationId` required but omitted by socket emits; `match:found.eta` declared but never emitted | `packages/types/src/index.ts:129-144,239`; `trip.routes.ts:487`; `socket.handlers.ts:524-529` |
| **D04** | Currency drift: `chargeTrip` and `chargeSchema` default `'USD'`, `$` in notifications, while `Wallet.currency`/`Payment.currency` default `'DZD'`; spec says DZD/DA | `payments.service.ts:286`; `payment.routes.ts:26`; `trip.routes.ts:482`; `schema.prisma:555,615`; `BusinessRules.md:17-18` |
| **D05** | Three conflicting dispatcher assignment ID semantics (`driverProfileId` vs `userId`) and hardcoded Algiers zone polygon / radius 20 | `dispatcher.routes.ts:24-27`; `dispatch.routes.ts:362`; `dispatcher-web/zones/page.tsx:22`; `driver-picker.tsx:37-39` |
| **D06** | Spec contradictions: PIN vs 90s auto-start; 5km vs [5,10,20]km; surge 3.0 vs 2.5; unconfirmed cash 5 vs 15; rating last-100 vs 90-day half-life; `BUSY`/`ON_TRIP` vs `ONLINE`/`OFFLINE`; `Reviews.md` draft placeholder | `BusinessRules.md:45,76,83,96,129`; `DecisionLog.md:392-396`; `wiki/modules/Reviews.md:3` |
| **D07** | Simulator scripts execute raw `UPDATE "Trip" SET status = ...` bypassing all invariants | `scripts/platform-sim.js:135-174`; `scripts/platform-orchestrator.js:117-130,271,405` |
| **D08** | Cookie-only middleware, unauthenticated role check in dispatcher for ADMIN (no `role:ADMIN` socket room); admin approval requires only `documents.length>0 && vehicles.length>0` | `middleware.ts` in both web apps; `dispatcher-web/app/page.tsx:41`; `admin-web/drivers/page.tsx:206-207`; `admin.routes.ts:235-255` |

---

## 5. Reference-Model Invariants (from commercial/local corpus)

`docs/integration/sources/yassir/docs/06-data-model-and-state-machines.md` §4-6, `ubar01/wiki/60-data/01-state-machines.md` (Postgres `guard_ride_transition` trigger), `uberclone92/wiki/pages/trip-state-machine.md`, `ubar/knowledge-base/wiki/concepts/order-state-machine.md`, `indrive02/docs/use-cases/complete-ride-lifecycle.md`, `motodelivery/velocity-knowledge/wiki/concepts/order-state-machine.md` (REST CAS vs WebSocket bypass anti-pattern), Uber Engineering `https://www.uber.com/blog/protecting-against-retry-storms/`.

1. Closed transition whitelist enforced server-side (ideally DB trigger); clients render only.
2. Conditional `UPDATE ... WHERE id=? AND status IN (allowedFrom)` on every transition including WebSocket handlers.
3. Partial unique indexes for one active trip per rider AND per driver; unique rating per trip/user.
4. Atomic single-winner offer acceptance with server-authoritative TTL and `offerToken`.
5. Terminal states immutable; cancellations carry actor + enumerated reason code + timestamp.
6. Append-only transition event log written in the same transaction as the status change.
7. Cancellation fee/no-show policy as pure function of `(state, actor, elapsed, wait)`.
8. Pickup proof before billing (PIN/OTP), starting billing clock and enabling SOS.
9. Driver availability = `ONLINE` + heartbeat freshness + no active trip; `ON_TRIP` occupancy explicit.
10. Stale-state reaping with explicit reason codes and full cleanup (demand, GEO, offers, promos).
11. Idempotency keys on all money mutations; balanced immutable double-entry ledger.
12. Cash reconciliation as an explicit state (`PENDING → CONFIRMED | DISPUTED | REFUNDED`).
13. Role-gated audited operational overrides with eligibility re-check and realtime fan-out.
14. Local-first resilience: offline action queue, reconnect reconciliation, GPS-gap-tolerant fare.
15. Single canonical event contract generated from one shared schema.

---

## 6. Remediation Plan (parallel workstreams, disjoint file ownership)

| Workstream | Scope | Defects |
|---|---|---|
| **A — Backend core FSM** | `services/trip-state-machine.ts`, `prisma/migrations/*`, `services/trip-event.service.ts`, `routes/trip.routes.ts`, `workers/stale-state.worker.ts`, `services/cancellation.service.ts` | S01, S02, S03, S04, F07, F09 |
| **B — Backend matching + driver state** | `workers/matching.worker.ts`, `services/driver-status.service.ts`, `routes/driver.routes.ts`, `services/driver-geo.service.ts`, `services/driver-suspension.service.ts` | S05, S08, F08, F12 (server) |
| **C — Backend realtime + dispatch + payments** | `realtime/socket.handlers.ts`, `routes/dispatcher.routes.ts`, `routes/dispatch.routes.ts`, `routes/payment.routes.ts`, `services/payments.service.ts`, `routes/communications.routes.ts` | S06, S09, S10, F01, F02, F10, F11, F13 |
| **D — Rider mobile** | `apps/rider-mobile/src/**` | F02, F03, F04, F06, F10, F13, F14 |
| **E — Driver mobile** | `apps/driver-mobile/src/**` | F01, F05, F06, F12, F14 |
| **F — Web + packages + scripts** | `apps/admin-web/src/**`, `apps/dispatcher-web/src/**`, `packages/types/src/**`, `packages/shared/src/**`, `scripts/*` | D01-D08, F11 |

> Each workstream must be verified independently: typecheck, backend unit tests, then a full live two-app ride workflow on `emulator-5554` + VPS health.
