# 16. Ride State-Flow Contract (formalized 2026-12-25)

> Scope: the single server-authoritative ride state machine shared by `apps/backend`, Socket.IO realtime, rider-mobile, driver-mobile, admin-web, dispatcher-web, shared packages, and simulator scripts.
> Companion defect register and diagrams: `wiki/audits/2026-12-25-state-flow-audit.md`.
> Canonical code: `apps/backend/src/services/trip-state-machine.ts`, `packages/shared/src/trip-state-machine.ts`, `apps/rider-mobile/src/lib/trip-status.ts`.

---

## 1. Canonical trip state machine

```mermaid
stateDiagram-v2
    [*] --> MATCHING : Rider POST /trips (immediate) / create + price lock + enqueue + registerDemand + dispatch:alert
    [*] --> SCHEDULED : Rider POST /trips (scheduledFor) / create + delayed BullMQ job
    [*] --> MATCHED : Rider accepts negotiation offer / $tx create + fare frozen + surge bypass

    REQUESTED --> MATCHING : Matching job (creation skips REQUESTED in prod)
    SCHEDULED --> MATCHING : Worker due pickup-15m / CAS flip + trip:status + push

    state "SEARCHING / OFFERED (ephemeral Redis)" as OFFERED {
        [*] --> Subscribed : Worker subscribes trip:offer:{tripId}:{driverUserId}
        Subscribed --> Emitted : emit trip:offer to user:{driverUserId} / 30s server TTL
        Emitted --> Accepted : socket trip:accept OR POST /trips/:id/accept (offerToken)
        Emitted --> Declined : socket trip:decline OR 30s TTL
    }
    MATCHING --> OFFERED : Worker GEO [5,10,20] km + ONLINE + ACTIVE vehicle + free driver
    OFFERED --> MATCHED : Atomic single-winner CAS MATCHING→MATCHED + claimTripDriver + removeDemand + match:found + push×2
    OFFERED --> NO_DRIVER_FOUND : 5 declines/timeouts or 0 eligible / CAS + match:failed + push
    OFFERED --> OFFERED : Next candidate driver (never re-offer same driver)

    MATCHING --> NO_DRIVER_FOUND : Worker CAS + match:failed + push
    MATCHING --> MATCHED : Dispatcher /dispatcher/assign or /dispatch/trips/:id/assign (CAS + driver lock + emit)
    NO_DRIVER_FOUND --> MATCHED : Dispatcher assign (re-dispatch)
    MATCHED --> MATCHED : Dispatcher /reassign (evict old driver from trip room + emit)

    MATCHED --> DRIVER_ARRIVING : Driver starts navigation
    MATCHED --> ARRIVED : Driver POST /trips/:id/arrive OR socket ARRIVED / CAS + driverArrivedAt
    DRIVER_ARRIVING --> ARRIVED : Driver /arrive / CAS + driverArrivedAt
    ARRIVED --> IN_PROGRESS : Assigned driver POST /trips/:id/start + 4-digit PIN / CAS + startedAt + billing clock + SOS
    IN_PROGRESS --> IN_PROGRESS : Driver /stops/:stopId/arrive (in sequence) / stopArrived emit

    IN_PROGRESS --> COMPLETED : Assigned driver POST /trips/:id/complete / CAS + chargeTrip + stats + trip:status
    COMPLETED --> PAYMENT_PENDING : CASH / Payment PENDING + driver unconfirmedPayments++
    PAYMENT_PENDING --> PAYMENT_SUCCESS : Driver confirms cash / CAS PENDING→SUCCESS + atomic wallet + ledger credit
    COMPLETED --> PAYMENT_SUCCESS : WALLET / atomic debit rider + credit driver + ledger
    PAYMENT_SUCCESS --> REFUNDED : Admin /payments/:tripId/refund / CAS + reverse wallet + driver + ledger

    MATCHING --> CANCELLED_BY_RIDER : Rider /cancel / CAS + removeDemand + notify + emit
    MATCHED --> CANCELLED_BY_RIDER : Rider /cancel / CAS + notify + emit
    MATCHED --> CANCELLED_BY_DRIVER : Driver /cancel / CAS + notify + emit + cancelledTrips30d++
    DRIVER_ARRIVING --> CANCELLED_BY_DRIVER : Driver /cancel / CAS
    ARRIVED --> IN_PROGRESS : PIN start (only rider/driver exit from ARRIVED; no-show policy undecided)
    ARRIVED --> CANCELLED_BY_SYSTEM : Dispatcher override / stale reaper / CAS + emit
    IN_PROGRESS --> CANCELLED_BY_SYSTEM : Emergency / dispatcher override / stale reaper / CAS + emit

    COMPLETED --> [*]
    NO_DRIVER_FOUND --> [*]
    CANCELLED_BY_RIDER --> [*]
    CANCELLED_BY_DRIVER --> [*]
    CANCELLED_BY_SYSTEM --> [*]
```

**Closed whitelist (`VALID_TRIP_TRANSITIONS` in production):**

| From | Allowed `to` |
|---|---|
| `REQUESTED` | `MATCHING`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_SYSTEM` |
| `SCHEDULED` | `MATCHING`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_SYSTEM` |
| `MATCHING` | `MATCHED`, `NO_DRIVER_FOUND`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_SYSTEM` |
| `MATCHED` | `DRIVER_ARRIVING`, `ARRIVED`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_DRIVER`, `CANCELLED_BY_SYSTEM` |
| `DRIVER_ARRIVING` | `ARRIVED`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_DRIVER`, `CANCELLED_BY_SYSTEM` |
| `ARRIVED` | `IN_PROGRESS`, `CANCELLED_BY_SYSTEM` |
| `IN_PROGRESS` | `COMPLETED`, `CANCELLED_BY_SYSTEM` |
| `NO_DRIVER_FOUND`, `COMPLETED`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_DRIVER`, `CANCELLED_BY_SYSTEM` | *(terminal, immutable)* |

**Core invariant:** every trip status change goes through `transitionTrip()` — verify current status, CAS `updateMany({ where: { id, status } })`, write an append-only `TripEvent` row (`tripId, fromStatus, toStatus, actorRole, actorId, reason, createdAt`) in the same transaction, then fan out `trip:status` to `user:{riderId}`, `user:{driverUserId}`, `trip:{tripId}`, `role:DISPATCHER`. `from` arrays never include terminal states.

---

## 2. Driver availability, offer & payment lifecycles

```mermaid
stateDiagram-v2
    state "DriverProfile.status" as D {
        OFFLINE --> ONLINE : socket driver:status OR PATCH /drivers/me / no active suspension + no active trip / GEOADD + requeue
        ONLINE --> OFFLINE : socket OR REST OR deferred 10s disconnect grace (no active trip) / GEOZREM
        ONLINE --> ON_TRIP : MATCHED (atomic claimTripDriver / claimTripDriverOnAssign) / stop offers + GEOZREM
        ON_TRIP --> ONLINE : COMPLETED or CANCELLED_* / releaseDriverIfIdle + GEOADD
        ONLINE --> BUSY : PATCH /drivers/me only (worker ignores BUSY; reconciler removes from GEO)
        ONLINE --> SUSPENDED_TEMPORARY : applySuspension / 7d / GEOZREM + socket disconnect + reject
        ONLINE --> SUSPENDED_PERMANENT : applySuspension / GEOZREM + socket disconnect + reject
        SUSPENDED_TEMPORARY --> OFFLINE : admin lift OR hourly expiry cron
        SUSPENDED_PERMANENT --> OFFLINE : admin lift only
    }
    state "Payment" as P {
        [*] --> PENDING : CASH on COMPLETED / chargeTrip + ledger clearing
        [*] --> SUCCESS : WALLET on COMPLETED / atomic debit + credit + ledger
        PENDING --> SUCCESS : POST /payments/:tripId/confirm / CAS PENDING→SUCCESS + driver credit
        SUCCESS --> REFUNDED : Admin refund / CAS + reverse wallet + driver + ledger
        REFUNDED --> [*] : terminal, no re-charge
    }
    state "SOS" as S {
        [*] --> OPEN : POST /sos (live GPS) / dispatch:alert to role:DISPATCHER + role:ADMIN
        OPEN --> ACKNOWLEDGED : POST /admin/sos/:id/acknowledge (CAS OPEN→ACKNOWLEDGED)
        ACKNOWLEDGED --> RESOLVED : POST /admin/sos/:id/resolve (CAS)
    }
```

---

## 3. Component / event / room contract (target = deployed)

| Event | Emitter | Room | Listener | Notes |
|---|---|---|---|---|
| `trip:offer` | matching.worker | `user:{driverUserId}` | driver-store | 30s server TTL + `offerToken` |
| `trip:accept` / `trip:decline` | driver-store | Redis `trip:offer:{tripId}:{userId}` | offer.service / matching.worker | single-winner `claimOfferToken` + `claimTripDriver` CAS |
| `match:found` | offer.service, dispatcher/dispatch routes | `user:{riderId}`, `user:{driverUserId}`, `trip:{id}` | rider-tracking, driver-store | driver `trip:join` emitted |
| `match:failed` | matching.worker | `user:{riderId}`, `trip:{id}` | rider-tracking | triggers `NO_DRIVER_FOUND` reset |
| `trip:status` | `emitTripStatus` (canonical) | `user:{riderId}`, `user:{driverUserId}`, `trip:{id}`, `role:DISPATCHER` | rider, driver, dispatcher | monotonic `STATUS_ORDER` guard on both apps |
| `driver:location` | socket.handlers | `role:DISPATCHER`, `trip:{activeTrip.id}` | dispatcher map, rider-tracking | 1s throttle |
| `rider:location` | socket.handlers | `trip:{activeTrip.id}` | driver-store | role check + throttle, 2s cadence |
| `driver:status` | socket + disconnect + reconciler | `role:DISPATCHER` | dispatcher drivers page | compare `userId`, reconcile idempotently |
| `dispatch:alert` | trip.routes, communications.routes | `role:DISPATCHER`, `role:ADMIN` | dispatcher alerts | persisted `DISPATCH_ALERT_ACK` |
| `trip:error` | socket.handlers, route guards | emitting socket / `user:{riderId}` | rider-tracking, driver-store | `409 ACTIVE_TRIP_EXISTS` triggers reset |
| `notification:new` | notification.service | `user:{userId}` | notification bell | |
| `message:new` | socket.handlers, messaging.routes | `trip:{id}` | rider/driver chat | |
| `negotiation:expired` | negotiation.worker | `user:{riderId}` | driver-store | aligned room |

---

## 4. Database invariants (migration `20261225000000_state_flow_invariants`)

- `Trip_one_active_rider_idx` — partial unique index: one non-terminal trip per rider.
- `Trip_one_active_driver_idx` — partial unique index: one assigned trip per driver.
- `Rating_trip_from_unique` — one rating per `(tripId, fromUserId)`.
- `SOSEvent_one_open_user_trip_idx` — one open SOS per `(userId, tripId)`.
- `TripEvent_tripId_createdAt_idx` — append-only forensic timeline index.
- `TripEvent` table: `id, tripId, fromStatus, toStatus, actorRole, actorId, reason, createdAt`.

---

## 5. Offer ownership (S05)

`offer.service.ts` issues a 30-second Redis `ACTIVE` offer token keyed to `(tripId, driverUserId, token)`. `acceptTripOffer` atomically reclaims the token (single winner), then `claimTripDriver` claims `DriverProfile.status = ON_TRIP` and CAS `Trip MATCHING → MATCHED` in one Prisma transaction. Declines call `claimOfferToken` and requeue the next eligible driver. Duplicate socket + REST accepts lose cleanly with `409`/`INVALID_STATE`.

---

## 6. Money / cash confirmation (S06–S07, F06)

- `chargeTrip` defaults to `DZD`; never upserts across payment methods or resurrects `REFUNDED` rows.
- Cash on completion creates `Payment(status: PENDING)` and increments `DriverProfile.unconfirmedPayments`.
- `confirmCashPayment` CAS `PENDING → SUCCESS` plus atomic wallet credit + ledger entry; idempotent on repeat calls.
- Driver dashboard lists `GET /payments/pending` / `/drivers/me/pending-payments` with `Collect cash & confirm`; Continue on the completed trip screen is gated until no pending cash remains.
- Rider `trip-summary.tsx` shows explicit payment finality (`SUCCESS` / `PENDING` / failure) labels; `/complete` uses CAS with a compensating revert if `chargeTrip` fails.

---

## 7. Driver / rider mobile contracts (F01–F06, F12–F14)

- Driver main socket emits `trip:join`; listens to `trip:status`, `trip:error`, `rider:location`, `match:found`, `dispatch:alert`; `refreshDriverRealtimeState` + `syncDriverStatusFromServer` reconcile DB status before any reconnect/foreground re-emit so cold-start `OFFLINE` never wipes an `ONLINE` driver.
- Rider `trip:status`, poll, and `match:failed` apply a monotonic `STATUS_ORDER` guard (`packages/rider trip-status.ts`), and `SERVER_TO_STORE` includes `COMPLETED`.
- Both apps support cancel at `ARRIVED`; rider `resetTripState` clears Zustand + SecureStore snapshot, cancels only cancellable non-terminal server trips, and auto-recovers from `409 ACTIVE_TRIP_EXISTS`.
- GPS-only SOS sends live coordinates; `safety.tsx` clears `sendingSos` on early return.
- `◎` recenter on rider home/request-ride/trip-tracking and driver active-trip centers the map on real GPS via `useCurrentLocation()` (returns real GPS or `null`; never fabricates Algiers coordinates).

---

## 8. Admin / dispatcher / web contracts (F11, D01–D08)

- Shared `packages/types` and `packages/shared/i18n.ts` align with Prisma (`TripStatus`, `VehicleType`, `PaymentMethod`, socket event map); client `trip:status` is not an allowed client-emit event.
- Dispatcher `driver:status` live update compares `userId`; `trip:status` listener active with `trip:join` on connect.
- Admin payments refund shows real server result and polls instead of optimistic `REFUNDED` with swallowed error.
- Simulator scripts (`platform-sim.js`, `platform-orchestrator.js`) use HTTP transition endpoints; `SIMULATOR_ENABLED=true` + role required; `sim-advance` restricted to `DRIVER_ARRIVING`/`ARRIVED`.
- Cookie-presence middleware remains a UI convenience; real JWT + role checks run server-side via `/api/v1/auth/me` and `authorize([...])`.

---

## 9. Verification checklist per release

1. Typecheck all 5 apps + root (`typecheck-simple.cmd`).
2. Backend vitest (`backend-vitest.cmd`): `216 passed | 25 skipped (241)`; 3 integration suites need local Postgres.
3. VPS `prisma migrate deploy` (23/23), `npm run build`, `systemctl restart ubercole-api`, `/health/ready` `postgres:ok, redis:ok`.
4. Fresh standalone release APKs installed on emulator + real phone via `/data/local/tmp/` + `pm install -r -g`; Doze/whitelist applied.
5. Full two-app live ECONOMY and BIKE ride workflows, `TripEvent` count > 0, cash confirm closure, ◎ recenter, GPS-only SOS, `dispatch:alert`, `409 ACTIVE_TRIP_EXISTS` auto-reset, offer expiry.
6. UFW unchanged: 22, 80, 443, 8443–8446 only.

---

## 10. Open decisions / documented follow-ups

- **Canonical no-show policy (undecided):** blueprint says 5-minute wait after arrival; `wiki/BusinessRules.md` gives 2/5-minute thresholds from trip creation; `cancellation.service.ts` defaults to 3 minutes. No fee/status invented until resolved.
- `cancellation.service.ts` fee/refund matrix is not wired to cancellation transitions; `ARRIVED` no-show deadline/outcome unimplemented.
- Single-transaction completion + charge (current compensating revert uses `COMPLETED → IN_PROGRESS` outside the canonical whitelist).
- Transactional outbox / monotonic `tripVersion` event envelope; `TripEvent` is append-only but Socket.IO delivery is not outbox-backed.
- Separate-worker mode (`WORKERS_INLINE=false` without Socket.IO Redis adapter) still drops worker emits; negotiation expiry room and separate-worker GEO reconciler remain open.
- Backend admin approval enforcement (`documents.length>0 && vehicles.length>0`) still needs document/vehicle status checks.

---

## 11. 2026-12-25 remediation verification (deployed)

All six parallel workstreams (A backend FSM, B matching/driver status, C realtime/dispatch/payments, D rider mobile, E driver mobile, F web/packages/scripts) are now implemented, typechecked, tested and deployed.

**Verified locally**
- `npx tsc --noEmit` PASS in `apps/backend`, `apps/rider-mobile`, `apps/driver-mobile`, `apps/admin-web`, `apps/dispatcher-web`, and root.
- Backend vitest: `216 passed | 25 skipped (241)`; only the 3 integration suites that require `localhost:5432` fail locally (VPS Postgres healthy).
- Migration `20261225000000_state_flow_invariants` applied cleanly to VPS (23/23 migrations).

**Implemented / deployed fixes reconciled against §7 and §9**
- S01/S02/S04: production `transitionTrip()` CAS + append-only `TripEvent`; partial unique indexes `Trip_one_active_rider_idx`, `Trip_one_active_driver_idx`, `Rating_trip_from_unique`, `SOSEvent_one_open_user_trip_idx`; all trip mutations migrated to `transitionTrip`.
- S03: `/sim-*` gated on `SIMULATOR_ENABLED=true` + role, `sim-advance` restricted to `DRIVER_ARRIVING`/`ARRIVED`; driver `/start` uses PIN only.
- S05: 30s Redis `ACTIVE` offer tokens + single-winner `acceptTripOffer` with `claimOfferToken` on decline and `claimTripDriver` CAS on accept.
- S06: `chargeTrip` DZD default, no cross-method/status upsert; `confirmCashPayment` CAS `PENDING → SUCCESS` + atomic wallet increment.
- S07: `/complete` uses CAS plus compensating revert on charge failure (single-transaction completion/charge remains a documented follow-up).
- S08/S09: unified `setDriverStatus` / `markDriverOnTrip` / `markDriverTripEnded`, `ON_TRIP` occupancy, GEO filter, atomic dispatcher assign/reassign/cancel with `emitTripStatus` + `emitMatchFound` + `removeDemand` + persisted `DISPATCH_ALERT_ACK`.
- S10/F01/F02: canonical `emitTripStatus` fans out to `user:{riderId}`, `user:{driverUserId}`, `trip:{tripId}`, `role:DISPATCHER`; active-user socket recheck; `trip:join` on driver and dispatcher; `match:failed`/`trip:error` listeners; `rider:location` role + throttle; `dispatch:alert` to both `DISPATCHER` and `ADMIN`; SOS `OPEN → ACKNOWLEDGED → RESOLVED`.
- F03/F04/F05/F06: monotonic rider/driver phase guards, cancel at `ARRIVED`, 409 retry recovery, cash-confirm closure gating Continue, live-GPS SOS, payment finality labels.
- D01–D05: shared types and i18n aligned with Prisma; no hardcoded Algiers polygon; simulator scripts use HTTP transition endpoints.

**2026-12-25 live reconnect fix (post-deploy)**
- `apps/backend/src/services/driver-status.service.ts`: `setDriverStatus` is idempotent for same-status sync (no `INVALID_STATE` on reconnect when DB already `ONLINE`).
- `apps/driver-mobile/src/app/(tabs)/dashboard.tsx`: alert title is “Account suspended” only for `DRIVER_SUSPENDED`/`USER_INACTIVE`; other status rejections use a neutral title.
- `apps/driver-mobile/src/store/driver-store.ts`: `syncDriverStatusFromServer()` reconciles local status with `GET /api/v1/drivers/me` before reconnect/foreground `driver:status` re-emission; cold-start `OFFLINE` store no longer downgrades an `ONLINE` driver.
- Verified on `emulator-5554`: clean ONLINE toggle, no false suspension alert; VPS `/health/ready` `postgres:ok, redis:ok`, `drivers:locations=2`, UFW unchanged.

**Still open (product decision / documented follow-up)**
- Canonical no-show policy: blueprint 5-minute wait, `BusinessRules.md` 2/5-minute thresholds, `cancellation.service.ts` 3-minute default; no fee/status invented.
- `cancellation.service.ts` fee/refund matrix not wired to cancellation transitions; `ARRIVED` no-show deadline/outcome unimplemented.
- Single-transaction completion + charge (current compensating revert uses `COMPLETED → IN_PROGRESS` outside the canonical whitelist).
- Transactional outbox / monotonic `tripVersion` event envelope; `TripEvent` is append-only but Socket.IO delivery is not yet outbox-backed.
- Separate-worker mode (`WORKERS_INLINE=false` without Socket.IO Redis adapter) still drops worker emits.
- Negotiation expiry room and separate-worker GEO reconciler remain open.
