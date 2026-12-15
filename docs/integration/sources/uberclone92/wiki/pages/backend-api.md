# Backend API Reference

**Last Updated:** 2026-04-14  
**Base URL:** `https://localhost/api/v1`  
**Protocol:** REST + WebSocket

---

## Authentication

All authenticated endpoints require a JWT token in the `Authorization` header:

```
Authorization: Bearer <jwt_token>
```

---

## REST Endpoints

### Authentication

#### POST `/api/v1/auth/login`
Authenticate user and receive JWT token.

**Request:**
```json
{
  "email": "driver@example.com",
  "password": "securepassword"
}
```

**Response (200 OK):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "role": "driver",
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "expiresIn": 900
}
```

**Implementation Status:** 🟡 Mock (returns hardcoded token)

---

### Geocoding

#### GET `/api/v1/geocoding/reverse`
Convert coordinates to human-readable address.

**Query Parameters:**
- `lat` (required) — Latitude (-90 to 90)
- `lng` (required) — Longitude (-180 to 180)

**Example:**
```bash
curl "https://localhost/api/v1/geocoding/reverse?lat=-1.2833&lng=36.8167"
```

**Response (200 OK):**
```json
{
  "address": "Nairobi, Kenya"
}
```

**Implementation Status:** ✅ Complete (uses Nominatim)

---

### Drivers

#### GET `/api/v1/drivers/nearby` 🔒
Find available drivers within radius.

**Query Parameters:**
- `lat` (required) — Passenger latitude
- `lng` (required) — Passenger longitude
- `radius` (optional) — Search radius in meters (default: 5000)

**Example:**
```bash
curl -H "Authorization: Bearer <token>" \
  "https://localhost/api/v1/drivers/nearby?lat=-1.2833&lng=36.8167&radius=3000"
```

**Response (200 OK):**
```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "John Doe",
    "distance": 1234.56
  },
  {
    "id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    "name": "Jane Smith",
    "distance": 2345.67
  }
]
```

**Implementation Status:** ✅ Complete (PostGIS spatial query)

**SQL Query:**
```sql
SELECT id, name, ST_Distance(current_location, ST_MakePoint(?, ?)::geography) as distance
FROM drivers
WHERE status = 'IDLE' 
AND ST_DWithin(current_location, ST_MakePoint(?, ?)::geography, ?)
ORDER BY distance ASC
LIMIT 10
```

---

### Trips

#### POST `/api/v1/trips/request` 🔒
Create a new trip request.

**Request:**
```json
{
  "pickupLat": -1.2833,
  "pickupLng": 36.8167,
  "destinationLat": -1.2921,
  "destinationLng": 36.8219,
  "paymentMethod": "CASH"
}
```

**Response (201 Created):**
```json
{
  "tripId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "REQUESTED",
  "fareEstimate": 15.00,
  "estimatedDuration": 12
}
```

**Implementation Status:** 🟡 Partial (body parsing not implemented)

---

#### GET `/api/v1/trips/{id}` 🔒
Get trip details by ID.

**Path Parameters:**
- `id` — Trip UUID

**Example:**
```bash
curl -H "Authorization: Bearer <token>" \
  "https://localhost/api/v1/trips/7c9e6679-7425-40de-944b-e07fc1f90ae7"
```

**Response (200 OK):**
```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "riderId": "550e8400-e29b-41d4-a716-446655440000",
  "driverId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "state": "IN_PROGRESS",
  "pickupLocation": {
    "lat": -1.2833,
    "lng": 36.8167
  },
  "destinationLocation": {
    "lat": -1.2921,
    "lng": 36.8219
  },
  "fareEstimate": 15.00,
  "createdAt": "2026-04-14T17:30:00Z"
}
```

**Implementation Status:** 🟡 Mock (returns hardcoded data)

---

#### PATCH `/api/v1/trips/{id}/state` 🔒
Transition trip to next state.

**Path Parameters:**
- `id` — Trip UUID

**Request:**
```json
{
  "newState": "EN_ROUTE_TO_PICKUP"
}
```

**Valid State Transitions:**
```
REQUESTED → ASSIGNED
ASSIGNED → EN_ROUTE_TO_PICKUP
EN_ROUTE_TO_PICKUP → ARRIVED
ARRIVED → IN_PROGRESS
IN_PROGRESS → COMPLETED
ANY → CANCELLED
```

**Response (200 OK):**
```json
{
  "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "newState": "EN_ROUTE_TO_PICKUP",
  "timestamp": "2026-04-14T17:35:00Z"
}
```

**Implementation Status:** 🟡 Mock (no validation)

---

## WebSocket Protocol

### Connection

**Endpoint:** `wss://localhost/ws/{userId}`

**Authentication:** JWT token in query parameter or initial message

**Example (JavaScript):**
```javascript
const ws = new WebSocket('wss://localhost/ws/550e8400-e29b-41d4-a716-446655440000?token=<jwt>');
```

---

### Message Format

All messages use JSON with a `type` discriminator:

```json
{
  "type": "MESSAGE_TYPE",
  "payload": { ... }
}
```

---

### Client → Server Messages

#### LOCATION_UPDATE (Driver)
Driver sends GPS coordinates.

```json
{
  "type": "LOCATION_UPDATE",
  "payload": {
    "lat": -1.2833,
    "lng": 36.8167,
    "bearing": 180.5,
    "speed": 12.5,
    "accuracy": 5.0,
    "timestamp": "2026-04-14T17:40:00Z"
  }
}
```

**Frequency:** 2-5 seconds (active trip), 10 seconds (idle)

---

#### TRIP_ACTION (Driver/Passenger)
Accept, reject, or cancel trip.

```json
{
  "type": "TRIP_ACTION",
  "payload": {
    "tripId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "action": "ACCEPT"
  }
}
```

**Valid Actions:** `ACCEPT`, `REJECT`, `CANCEL`

---

### Server → Client Messages

#### TRIP_ASSIGNED (Driver)
New trip assigned to driver.

```json
{
  "type": "TRIP_ASSIGNED",
  "payload": {
    "tripId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "pickupLocation": {
      "lat": -1.2833,
      "lng": 36.8167,
      "address": "Nairobi CBD"
    },
    "destinationLocation": {
      "lat": -1.2921,
      "lng": 36.8219,
      "address": "Westlands"
    },
    "fareEstimate": 15.00,
    "passengerName": "Alice Johnson"
  }
}
```

---

#### TRIP_STATE_CHANGED (Passenger/Driver)
Trip state updated.

```json
{
  "type": "TRIP_STATE_CHANGED",
  "payload": {
    "tripId": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "oldState": "ASSIGNED",
    "newState": "EN_ROUTE_TO_PICKUP",
    "timestamp": "2026-04-14T17:35:00Z"
  }
}
```

---

#### DRIVER_LOCATION_UPDATE (Passenger)
Driver's real-time location.

```json
{
  "type": "DRIVER_LOCATION_UPDATE",
  "payload": {
    "driverId": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    "lat": -1.2840,
    "lng": 36.8170,
    "bearing": 180.5,
    "eta": 5
  }
}
```

---

## Error Responses

### Standard Error Format
```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "timestamp": "2026-04-14T17:40:00Z"
}
```

### HTTP Status Codes
- `200 OK` — Success
- `201 Created` — Resource created
- `400 Bad Request` — Invalid input
- `401 Unauthorized` — Missing/invalid JWT
- `403 Forbidden` — Insufficient permissions
- `404 Not Found` — Resource not found
- `409 Conflict` — State transition not allowed
- `500 Internal Server Error` — Server error

---

## Rate Limiting

**Status:** 🔴 Not Implemented

**Planned:**
- 5 requests/second for REST endpoints
- 1 request/second for GPS updates
- Token bucket algorithm per user ID or IP

---

## Implementation Files

- [Routes.kt](../../backend/src/main/kotlin/com/uberclone92/plugins/Routes.kt) — Endpoint definitions
- [TripService.kt](../../backend/src/main/kotlin/com/uberclone92/service/TripService.kt) — Business logic
- [GeocodingService.kt](../../backend/src/main/kotlin/com/uberclone92/service/GeocodingService.kt) — Nominatim integration
- [Security.kt](../../backend/src/main/kotlin/com/uberclone92/plugins/Security.kt) — JWT validation

---

## Related Documentation

- [Trip State Machine](./trip-state-machine.md)
- [Real-Time Communication](./realtime-communication.md)
- [Authentication & Security](./auth-security.md)
