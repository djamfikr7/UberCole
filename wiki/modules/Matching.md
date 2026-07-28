---
title: Matching
status: implemented
last_updated: 2026-07-28
parent_module: Matching
---

# Matching

Driver-to-rider assignment engine using Redis GEO + multi-zone cascade + sequential offers.

---

## Overview

The Matching module implements the automated driver-finding algorithm. When a rider requests a trip, a BullMQ job is enqueued; the matching worker then searches for eligible drivers using progressively expanding geographic radii (multi-zone fallback) and offers the trip to candidates sequentially until one accepts or all options are exhausted.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Dispatcher]] · [[Realtime]]

## Architecture

```
src/workers/matching.worker.ts     ← BullMQ worker (algorithm core)
src/routes/trip.routes.ts          ← POST /trips enqueues matching job
src/realtime/socket.handlers.ts    ← trip:offer / trip:accept / trip:decline events
Redis GEO set: drivers:locations   ← driver positions (updated via Socket.IO)
```

## Algorithm

```
1. Trip created → BullMQ 'matching' queue → worker picks up job
2. Multi-zone radius fallback:
   for radius in [5km, 10km, 20km]:
     a. GEORADIUS drivers:locations (pickup coords, radius, ASC)
     b. DB filter: status=ONLINE, activeVehicle.type=vehicleType, status=ACTIVE
     c. If eligible drivers found → break
3. If no eligible drivers after all radii → NO_DRIVER_FOUND
4. Sequential offer cascade (up to 5 drivers):
   a. Subscribe Redis channel trip:offer:{tripId}:{driverUserId}
   b. Emit Socket.IO 'trip:offer' to user:{driverUserId}
   c. Wait 30s for 'accept' / 'decline' on Redis channel
   d. If accepted → trip.status = MATCHED, notify rider + driver
   e. If declined/timeout → try next driver
5. All drivers declined → NO_DRIVER_FOUND, notify rider
```

## Configuration

| Constant | Value | Purpose |
|----------|-------|---------|
| `SEARCH_RADII_KM` | [5, 10, 20] | Progressive radius expansion |
| `MAX_DRIVER_ATTEMPTS` | 5 | Max sequential offers per trip |
| `OFFER_TIMEOUT_MS` | 30,000 | Time to wait for driver response |
| BullMQ concurrency | 8 | Parallel matching jobs |

## Trip Status Transitions (Matching)

```
MATCHING → MATCHED          (driver accepted offer)
MATCHING → NO_DRIVER_FOUND  (all radii exhausted or all drivers declined)
```

Manual override via [[Dispatcher]] can also transition:
```
REQUESTED / MATCHING / NO_DRIVER_FOUND → MATCHED  (dispatcher assign)
```

## Realtime Events

| Event | Direction | Room | Payload |
|-------|-----------|------|---------|
| `trip:offer` | Server → Driver | `user:{driverUserId}` | tripId, timeout, fare, distance, addresses, vehicleType, paymentMethod |
| `trip:accept` | Driver → Server | Socket event | tripId (publishes 'accept' to Redis channel) |
| `trip:decline` | Driver → Server | Socket event | tripId (publishes 'decline' to Redis channel) |
| `match:found` | Server → Rider | `user:{riderId}` | tripId, driverId |
| `match:failed` | Server → Rider | `user:{riderId}` | tripId, reason |

## Notifications

Matching events trigger persistent notifications via [[Notifications]]:
- `RIDE_MATCHED` → rider (driver found)
- `TRIP_ASSIGNED` → driver (new trip)
- `NO_DRIVER_FOUND` → rider (no drivers available)

## Business Rules

- Only ONLINE drivers with an ACTIVE vehicle matching the requested type are eligible.
- Offers are sequential (closest first); parallel offers are V2 scope.
- The 30s timeout prevents indefinite blocking; a declined offer moves immediately to the next driver.
- Redis pub/sub subscription is confirmed BEFORE emitting the offer (prevents race where a fast 'accept' is lost).
- `markNoDriverFound` uses `updateMany` with `status: 'MATCHING'` guard to avoid overwriting simulator/manual assignments.
- Multi-zone fallback ensures rural/suburban pickups still find drivers at wider radii.

## Testing

- Unit: worker logic tested implicitly via E2E smoke test (sim-assign path).
- Integration: `scripts/smoke-test.sh` exercises the full trip lifecycle.
- Manual: multi-panel simulator with driver Socket.IO connected → real matching cascade.

## Known Risks

| Risk | Mitigation |
|------|-----------|
| No Redis GEO data (drivers not connected) | Multi-zone fallback + dispatcher manual override |
| All drivers timeout (30s × 5 = 2.5 min) | Acceptable for V1; V2 adds parallel offers |
| Race: manual assign while worker is offering | Status precondition guards on both paths |
| GEO set stale (driver went offline) | DB status filter catches; disconnect handler removes from GEO |

## Future Improvements

- V2: Parallel offers (offer top-3 simultaneously, first accept wins)
- V2: ML-based ETA scoring (prefer drivers with better predicted arrival)
- V2: Zone-based priority (airport queues, downtown surge zones)
- V2: Batch matching (group nearby requests, assign optimally)
- V2: Driver preference / destination filtering

## Related

- [[Dispatcher]]
- [[Trips]]
- [[Realtime]]
- [[Notifications]]
- [[../../Architecture]]
