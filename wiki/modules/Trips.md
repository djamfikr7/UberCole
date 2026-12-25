---
title: Trips
status: implemented
last_updated: 2026-08-25
parent_module: Trips
---

# Trips

Trip lifecycle, state machine, fare calculation, matching, and completion with payment settlement.

---

## Overview

The Trips module manages the full ride lifecycle from rider request through driver matching, in-progress transit, and completion with payment. It integrates with [[Pricing]] for fare estimation, [[Matching]] for driver assignment, [[Payments]] for settlement, and [[Ratings]] for post-trip feedback. It is owned by the Trips team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[../../BusinessRules]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All entities validate input via Zod schemas
- A rider can only have one active trip at a time (status not in terminal states)
- Fare is calculated at request time using the [[Pricing]] engine (distance, duration, surge, promo, night surcharge, booking fee)
- Promo codes are validated and locked atomically with trip creation to prevent double-use
- Matching is enqueued to BullMQ; the matching worker handles driver assignment
- Surge demand is registered in Redis GEO for the pickup location
- Trip completion triggers payment creation via `chargeTrip` and updates driver stats
- Rating a trip updates receiver's average and may trigger driver suspension evaluation
- Simulator endpoints exist for E2E testing (non-production only)
- **Route polyline persistence (2026-08-25):** Trip creation fetches OSRM route geometry and stores in `routeEncoded` field; best-effort operation (trip succeeds even if OSRM unavailable)
- **Auto-navigation to rating (2026-08-25):** Rider app auto-navigates to trip-summary screen 2.5s after trip completion, where rating prompt is displayed

## Architecture

Pattern: Route plugin registered on Fastify prefix `/api/v1/trips`.

```
src/
  routes/trip.routes.ts       # HTTP handlers + Zod validation
  services/pricing.service.ts # Fare calculation engine
  services/payments.service.ts # Payment + settlement
  workers/matching.worker.ts  # BullMQ driver matching
```

## Database

Prisma models: `apps/backend/prisma/schema.prisma` — relevant model: `Trip`.

**Trip** — full ride record. Key fields: `riderId`, `driverId` (nullable until matched), locations (`pickupLat/Lng`, `destinationLat/Lng`, addresses), route (`routeEncoded`, `distanceMeters`, `estimatedDurationSec`, `actualDurationSec`), vehicle type, fare breakdown (`fareEstimate`, `fareFinal`, `surgeMultiplier`, `baseFare`, `distanceFare`, `timeFare`, `surgeFare`, `promoDiscount`), status (TripStatus enum), timing (`requestedAt`, `matchedAt`, `driverArrivedAt`, `startedAt`, `completedAt`, `cancelledAt`, `cancelReason`), payment (`paymentMethod`, `paymentStatus`, `paymentId`), ratings (`riderRating`, `driverRating`), `conversationId`, `promoCode`.

**routeEncoded field (2026-08-25):** Stores OSRM route geometry (polyline) for map display. Populated during trip creation via `getRoute()` call. Nullable — trip creation succeeds even if OSRM is unavailable (best-effort). Used by rider-mobile trip-tracking screen to render route polyline on map.

## API

REST endpoints (versioned `/api/v1/trips/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/trips | Rider | Request a new trip (fare calc + matching enqueue) |
| GET | /api/v1/trips | Any | List trips (rider: own, driver: assigned, admin: all) |
| GET | /api/v1/trips/:id | Any | Trip detail with rider/driver/payment/ratings |
| POST | /api/v1/trips/:id/complete | Driver | Complete trip → payment + driver stats update |
| POST | /api/v1/trips/:id/accept | Driver | Accept a trip offer (via Redis pub/sub) |
| POST | /api/v1/trips/:id/cancel | Any | Cancel trip (role-dependent behavior) |
| POST | /api/v1/trips/:id/rate | Any | Rate 1–5 stars + optional comment |
| POST | /api/v1/trips/cleanup-active | Simulator | Clean up active trips (test only) |
| POST | /api/v1/trips/:id/sim-assign | Simulator | Force-assign a driver (test only) |
| POST | /api/v1/trips/:id/sim-advance | Simulator | Advance trip to next state (test only) |

### POST /trips (Request Trip)

**Body:**
```json
{
  "pickupLat": 40.7128,
  "pickupLng": -74.006,
  "pickupAddress": "123 Main St",
  "destinationLat": 40.75,
  "destinationLng": -73.97,
  "destinationAddress": "456 Broadway",
  "vehicleType": "ECONOMY",
  "paymentMethod": "CASH",
  "promoCode": "SAVE10"
}
```

**Response (201):** `{ trip, fareEstimate, breakdown }`

**Flow:**
1. Check rider has no active trip
2. Count rider's completed trips (for new-user surge suppression)
3. Calculate fare with pricing service
4. Validate and lock promo code (if provided)
5. **Fetch OSRM route geometry (2026-08-25):** `getRoute(pickup, destination)` → `routeEncoded` (best-effort, non-blocking)
6. Create trip atomically with promo lock and `routeEncoded`
7. Enqueue matching job to BullMQ
8. Register demand in Redis GEO set

### POST /trips/:id/complete

Driver completes the trip. Triggers:
1. Transition status → COMPLETED
2. Call `chargeTrip` (creates PENDING cash payment or deducts wallet)
3. Update driver stats (`totalTrips`, `completedTrips30d`, `unconfirmedPayments` for cash)
4. Evaluate driver suspension thresholds

### POST /trips/:id/accept

Driver accepts a trip offer. Publishes `accept` to Redis channel `trip:offer:{tripId}:{driverUserId}`, which the matching worker listens for to finalize the MATCHED transition.

### POST /trips/:id/cancel

- Rider can cancel if status is REQUESTED, MATCHING, or MATCHED
- Driver can cancel if status is MATCHED, DRIVER_ARRIVING, or ARRIVED
- System cancels via matching timeout → `CANCELLED_BY_SYSTEM` or `NO_DRIVER_FOUND`
- Notifies the other party

### POST /trips/:id/rate

**Body:** `{ score: 1-5, comment?: string }`

Creates a Rating record, updates receiver's `ratingAvg` via aggregate, and re-evaluates driver suspension if the rated user is a driver.

Errors follow [[../../APIStandards#error-format]].

## State Machine

The cross-component lifecycle, command ownership, API/socket flow, payment sub-state, and implementation gaps are formalized in [Ride state flow contract](../../docs/integration/16-ride-state-flow-contract.md).

Current production create paths write immediate trips as `MATCHING` and future rides as `SCHEDULED`; they do not write `REQUESTED`. `SCHEDULED` moves to `MATCHING` when its delayed worker runs. A normal matched ride may go directly from `MATCHED` to `ARRIVED`; `DRIVER_ARRIVING` currently has no normal production writer. `NO_DRIVER_FOUND` is treated as terminal by rider clients and must not be silently revived by an operator assignment.

Terminal states: `COMPLETED`, `CANCELLED_BY_RIDER`, `CANCELLED_BY_DRIVER`, `CANCELLED_BY_SYSTEM`, `NO_DRIVER_FOUND`.

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `ACTIVE_TRIP_EXISTS` | Rider already has an active trip | Complete or cancel existing trip |
| `VALIDATION_ERROR` | Input fails Zod schema | Highlight fields |
| `TRIP_NOT_FOUND` | ID doesn't exist | Surface to user |
| `FORBIDDEN` | Wrong role or not a participant | Show 403 |
| `INVALID_STATUS_TRANSITION` | State machine rejected the transition | Refresh trip state |
| `PROMO_INVALID` / `PROMO_EXPIRED` | Promo code validation failed | Remove promo and retry |
| `RATING_EXISTS` | User already rated this trip | No action needed |

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant Rider
    participant API
    participant BullMQ
    participant Worker
    participant Driver
    Rider->>API: POST /trips {pickup, destination}
    API->>API: Calculate fare + validate promo
    API->>BullMQ: Enqueue matching job
    API-->>Rider: {trip, fareEstimate}
    Worker->>Worker: Find nearest drivers (5→10→20km)
    Worker->>Driver: Emit trip:offer via Socket.IO
    Driver->>Worker: trip:accept via Redis pub/sub
    Worker->>API: Finalize MATCHED
    API->>Rider: Emit match:found via Socket.IO
```

## Data Flow

```
Trip Request → Zod Validation → Auth → Fare Calculation → Promo Lock →
  Prisma Create → BullMQ Enqueue → Redis GEO Demand → Response
```

## Testing

- Unit: Vitest for fare calculation (pricing.service.test.ts)
- Integration: auth.routes.test.ts patterns with ephemeral DB
- E2E: Playwright simulator tests (6/6 scenarios passing)

QA checklist:

- [x] Happy path (request → match → complete → rate)
- [x] Cancellation by rider, driver, system
- [x] Promo code application and rejection
- [x] Surge pricing for new vs returning users
- [x] Concurrent trip request rejection
- [ ] Driver acceptance race condition

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Double-booking (rider requests while trip active) | Active trip check before creation |
| Promo double-use | Atomic lock within trip creation transaction |
| Matching timeout | BullMQ retries + NO_DRIVER_FOUND fallback |

## Future Improvements

- V2: Scheduled rides (advance booking)
- V2: Multi-stop trips
- V2: Trip pooling / shared rides
- V2: Route recalculation mid-trip

## Related

- [[../../docs/integration/16-ride-state-flow-contract]]
- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../BusinessRules]]
- [[Matching]]
- [[Pricing]]
- [[Payments]]
- [[Ratings]]
