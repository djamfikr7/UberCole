# Trip State Machine

**Last Updated:** 2026-04-14

---

## Overview

The trip lifecycle is governed by a **strict state machine** to prevent race conditions during driver assignment and cash transactions. Each state transition is validated and logged.

---

## State Diagram

```
┌─────────────┐
│  REQUESTED  │ ◄─── Passenger initiates trip
└──────┬──────┘
       │
       │ Driver assigned
       ▼
┌─────────────┐
│  ASSIGNED   │
└──────┬──────┘
       │
       │ Driver starts moving
       ▼
┌──────────────────────┐
│ EN_ROUTE_TO_PICKUP   │
└──────┬───────────────┘
       │
       │ Driver arrives at pickup
       ▼
┌─────────────┐
│   ARRIVED   │
└──────┬──────┘
       │
       │ Passenger gets in car
       ▼
┌─────────────┐
│ IN_PROGRESS │
└──────┬──────┘
       │
       │ Trip ends
       ▼
┌─────────────┐
│  COMPLETED  │
└─────────────┘

       ANY STATE
          │
          │ Cancellation
          ▼
     ┌─────────────┐
     │  CANCELLED  │
     └─────────────┘
```

---

## States

### REQUESTED
**Description:** Passenger has requested a trip, no driver assigned yet.

**Entry Conditions:**
- Passenger submits trip request via `POST /api/v1/trips/request`
- Valid pickup and destination coordinates
- Passenger account in good standing

**Actions:**
- Create trip record in database
- Broadcast to nearby drivers (WebSocket)
- Start 30-second assignment timer

**Exit Conditions:**
- Driver accepts → `ASSIGNED`
- No drivers available after 30s → `CANCELLED`
- Passenger cancels → `CANCELLED`

**Database State:**
```sql
state = 'REQUESTED'
driver_id = NULL
```

---

### ASSIGNED
**Description:** Driver has accepted the trip but hasn't started moving yet.

**Entry Conditions:**
- Driver accepts trip via WebSocket or REST API
- Redis lock acquired on `driver_id` (prevents double-assignment)

**Actions:**
- Update `trips.driver_id`
- Update `drivers.status = 'ASSIGNED'`
- Send confirmation to passenger (WebSocket)
- Send trip details to driver (WebSocket)

**Exit Conditions:**
- Driver starts navigation → `EN_ROUTE_TO_PICKUP`
- Driver cancels (penalty applied) → `REQUESTED` (reassign)
- Passenger cancels (no penalty) → `CANCELLED`

**Database State:**
```sql
state = 'ASSIGNED'
driver_id = <uuid>
```

**Concurrency Control:**
```kotlin
val locked = concurrencyService.tryLockDriver(driverId)
if (locked) {
    // Assign trip
} else {
    // Driver already assigned, try next driver
}
```

---

### EN_ROUTE_TO_PICKUP
**Description:** Driver is navigating to pickup location.

**Entry Conditions:**
- Driver taps "Start Navigation" in app
- GPS tracking enabled

**Actions:**
- Stream driver location to passenger (WebSocket, 2-5s interval)
- Calculate ETA using Valhalla routing
- Update passenger UI with driver position

**Exit Conditions:**
- Driver arrives within 50m of pickup → `ARRIVED`
- Driver cancels → `REQUESTED` (reassign with penalty)
- Passenger cancels → `CANCELLED` (penalty may apply)

**Database State:**
```sql
state = 'EN_ROUTE_TO_PICKUP'
```

---

### ARRIVED
**Description:** Driver has arrived at pickup location.

**Entry Conditions:**
- Driver within 50m of pickup coordinates
- Driver taps "I've Arrived" button

**Actions:**
- Notify passenger via push notification
- Display "Driver has arrived" in passenger app
- Start 5-minute wait timer

**Exit Conditions:**
- Passenger gets in car → `IN_PROGRESS`
- Passenger doesn't show up after 5 min → `CANCELLED` (no-show fee)
- Passenger cancels → `CANCELLED` (cancellation fee)

**Database State:**
```sql
state = 'ARRIVED'
```

---

### IN_PROGRESS
**Description:** Trip is active, passenger is in the car.

**Entry Conditions:**
- Driver taps "Start Trip" after passenger boards
- GPS tracking continues

**Actions:**
- Stream driver location to backend (2-5s interval)
- Calculate real-time fare based on distance/time
- Update passenger UI with route progress

**Exit Conditions:**
- Driver arrives at destination → `COMPLETED`
- Emergency cancellation → `CANCELLED` (manual review)

**Database State:**
```sql
state = 'IN_PROGRESS'
```

**Fare Calculation:**
```kotlin
val baseFare = 5.00
val perKm = 1.50
val perMinute = 0.50
val totalFare = baseFare + (distance * perKm) + (duration * perMinute)
```

---

### COMPLETED
**Description:** Trip finished successfully.

**Entry Conditions:**
- Driver arrives at destination
- Driver taps "End Trip"
- Passenger confirms arrival

**Actions:**
- Calculate final fare
- Process payment (cash or digital)
- Update driver earnings
- Prompt for rating/review
- Update `drivers.status = 'IDLE'`

**Exit Conditions:**
- None (terminal state)

**Database State:**
```sql
state = 'COMPLETED'
actual_fare = <calculated_value>
completed_at = CURRENT_TIMESTAMP
```

---

### CANCELLED
**Description:** Trip was cancelled by passenger, driver, or system.

**Entry Conditions:**
- Passenger cancels before `ARRIVED` (no penalty)
- Passenger cancels after `ARRIVED` (cancellation fee)
- Driver cancels (penalty + reassignment)
- System timeout (no drivers available)

**Actions:**
- Release driver lock (Redis)
- Update `drivers.status = 'IDLE'`
- Process cancellation fee if applicable
- Log cancellation reason

**Exit Conditions:**
- None (terminal state)

**Database State:**
```sql
state = 'CANCELLED'
cancellation_reason = 'PASSENGER_CANCEL' | 'DRIVER_CANCEL' | 'NO_DRIVERS' | 'NO_SHOW'
cancelled_at = CURRENT_TIMESTAMP
```

---

## State Transition Rules

### Valid Transitions

| From State | To State | Trigger | Validation |
|------------|----------|---------|------------|
| `REQUESTED` | `ASSIGNED` | Driver accepts | Driver is `IDLE`, lock acquired |
| `REQUESTED` | `CANCELLED` | Timeout or passenger cancel | No penalty |
| `ASSIGNED` | `EN_ROUTE_TO_PICKUP` | Driver starts navigation | GPS enabled |
| `ASSIGNED` | `REQUESTED` | Driver cancels | Penalty applied, reassign |
| `ASSIGNED` | `CANCELLED` | Passenger cancels | No penalty |
| `EN_ROUTE_TO_PICKUP` | `ARRIVED` | Driver arrives | Within 50m of pickup |
| `EN_ROUTE_TO_PICKUP` | `CANCELLED` | Passenger/driver cancel | Penalty may apply |
| `ARRIVED` | `IN_PROGRESS` | Passenger boards | Driver confirms |
| `ARRIVED` | `CANCELLED` | No-show or cancel | Fee applied |
| `IN_PROGRESS` | `COMPLETED` | Trip ends | At destination |
| `IN_PROGRESS` | `CANCELLED` | Emergency | Manual review |
| `ANY` | `CANCELLED` | System error | Logged for review |

### Invalid Transitions

These transitions are **rejected** by the backend:

- `REQUESTED` → `IN_PROGRESS` (must go through `ASSIGNED` → `EN_ROUTE_TO_PICKUP` → `ARRIVED`)
- `COMPLETED` → any state (terminal)
- `CANCELLED` → any state (terminal)
- `IN_PROGRESS` → `REQUESTED` (cannot revert)

---

## Implementation

### State Transition Endpoint

```kotlin
// PATCH /api/v1/trips/{id}/state
patch("/{id}/state") {
    val id = call.parameters["id"]?.let { UUID.fromString(it) }
        ?: return@patch call.respond(HttpStatusCode.BadRequest, mapOf("error" to "Invalid trip ID"))
    
    val request = call.receive<StateTransitionRequest>()
    
    val result = tripService.transitionState(id, request.newState)
    
    if (result.success) {
        call.respond(HttpStatusCode.OK, result)
    } else {
        call.respond(HttpStatusCode.Conflict, mapOf("error" to result.error))
    }
}
```

### State Validation Logic

```kotlin
fun isValidTransition(currentState: String, newState: String): Boolean {
    return when (currentState) {
        "REQUESTED" -> newState in listOf("ASSIGNED", "CANCELLED")
        "ASSIGNED" -> newState in listOf("EN_ROUTE_TO_PICKUP", "REQUESTED", "CANCELLED")
        "EN_ROUTE_TO_PICKUP" -> newState in listOf("ARRIVED", "CANCELLED")
        "ARRIVED" -> newState in listOf("IN_PROGRESS", "CANCELLED")
        "IN_PROGRESS" -> newState in listOf("COMPLETED", "CANCELLED")
        "COMPLETED", "CANCELLED" -> false // Terminal states
        else -> false
    }
}
```

---

## Concurrency Handling

### Driver Assignment Lock

Uses Redis distributed lock to prevent double-assignment:

```kotlin
class ConcurrencyService(redisUrl: String = "redis://redis:6379") {
    private val client: RedissonClient

    fun tryLockDriver(driverId: String): Boolean {
        val lock = client.getLock("assign:driver:$driverId")
        return try {
            // Wait up to 500ms to acquire, then hold for 30s
            lock.tryLock(500, 30000, TimeUnit.MILLISECONDS)
        } catch (e: Exception) {
            false
        }
    }

    fun unlockDriver(driverId: String) {
        val lock = client.getLock("assign:driver:$driverId")
        if (lock.isHeldByCurrentThread) {
            lock.unlock()
        }
    }
}
```

**Lock Duration:** 30 seconds (assignment window)

---

## Cancellation Policies

### Passenger Cancellation

| State | Penalty | Reason |
|-------|---------|--------|
| `REQUESTED` | None | Driver not yet assigned |
| `ASSIGNED` | None | Driver hasn't started moving |
| `EN_ROUTE_TO_PICKUP` | Small fee | Driver already en route |
| `ARRIVED` | Cancellation fee | Driver waited at pickup |
| `IN_PROGRESS` | Full fare | Trip already started |

### Driver Cancellation

| State | Penalty | Action |
|-------|---------|--------|
| `ASSIGNED` | Warning | Trip reassigned |
| `EN_ROUTE_TO_PICKUP` | Rating penalty | Trip reassigned |
| `ARRIVED` | Severe penalty | Trip reassigned |
| `IN_PROGRESS` | Account review | Manual investigation |

---

## WebSocket Notifications

State changes trigger real-time notifications:

```json
{
  "type": "TRIP_STATE_CHANGED",
  "payload": {
    "tripId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "oldState": "ASSIGNED",
    "newState": "EN_ROUTE_TO_PICKUP",
    "timestamp": "2026-04-14T17:35:00Z",
    "driverLocation": {
      "lat": -1.2840,
      "lng": 36.8170
    }
  }
}
```

---

## Related Documentation

- [Backend API Reference](./backend-api.md)
- [Real-Time Communication](./realtime-communication.md)
- [Concurrency & Locking](./concurrency.md)

---

## Implementation Files

- [TripService.kt](../../backend/src/main/kotlin/com/uberclone92/service/TripService.kt)
- [ConcurrencyService.kt](../../backend/src/main/kotlin/com/uberclone92/service/ConcurrencyService.kt)
- [Routes.kt](../../backend/src/main/kotlin/com/uberclone92/plugins/Routes.kt)
