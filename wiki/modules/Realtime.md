---
title: Realtime
status: implemented
last_updated: 2026-08-25
parent_module: Realtime
---

# Realtime

Socket.IO server with JWT authentication, driver location tracking via Redis GEO, trip event broadcasting, in-trip messaging, and connection lifecycle management.

---

## Overview

The Realtime module provides bidirectional communication between riders, drivers, and dispatchers via Socket.IO on a dedicated port (default 3002). It handles driver location updates (broadcast to dispatchers and active-trip riders), trip status events, in-trip chat messaging, and driver online/offline lifecycle. Redis is used for geo-spatial driver location storage and pub/sub for matching offer accept/decline signals. It is owned by the Realtime team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Matching]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../PerformanceTargets]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All connections require a valid JWT access token (verified via `jsonwebtoken` library)
- Connections join role-based rooms (`role:RIDER`, `role:DRIVER`, `role:DISPATCHER`) and personal rooms (`user:{userId}`)
- Driver locations are stored in Redis GEO set (`drivers:locations`) for nearby queries by the matching worker
- **Driver disconnect grace period (2026-08-25):** Driver disconnects do NOT immediately set status to OFFLINE. Instead:
  - If driver has active trip (MATCHED, DRIVER_ARRIVING, ARRIVED, IN_PROGRESS) → keep ONLINE
  - Otherwise, start 10-second grace timer (`GRACE_MS = 10_000`)
  - If driver reconnects within 10s → cancel timer, stay ONLINE
  - If timer expires → mark OFFLINE, remove from Redis GEO, notify dispatchers
- Chat messages are capped at 500 characters and persisted to the `Message` model
- Trip accept/decline signals use Redis pub/sub channels (`trip:offer:{tripId}:{driverUserId}`)
- Dispatcher rooms receive all driver location and status broadcasts
- **Real-time driver location broadcast (2026-08-25):** Driver location updates are broadcast to active trip room (rider + dispatcher) via Socket.IO `driver:location` event, supplementing HTTP polling

## Architecture

Socket.IO runs on a separate HTTP server (not the Fastify HTTP server) on `SOCKET_IO_PORT` (default 3002).

```
src/
  realtime/socket.handlers.ts  # All Socket.IO event handlers
  services/notification.service.ts  # Socket-based notification delivery
```

**Server setup** (in `index.ts`):
- `createServer()` → `new SocketIOServer(httpServer, { cors: { origin: '*' } })`
- `setupSocketHandlers(io, prisma, redis)` — registers all event handlers
- `initNotificationService(io)` — enables push notification delivery via socket

## Database

No dedicated Prisma models for realtime. Uses:
- `Conversation` / `Message` — for in-trip chat persistence
- `DriverProfile` — updated on connect/disconnect (status, location)
- `Trip` — updated on trip:status events

## Socket.IO Events

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `driver:location` | `{ lat, lng, heading? }` | Driver reports GPS position |
| `driver:status` | `'ONLINE' \| 'OFFLINE'` | Driver goes online or offline |
| `trip:accept` | `{ tripId }` | Driver accepts a trip offer |
| `trip:decline` | `{ tripId }` | Driver declines a trip offer |
| `trip:join` | `tripId` | Join a trip room for event broadcasting |
| `trip:leave` | `tripId` | Leave a trip room |
| `trip:status` | `{ tripId, status }` | Update trip status (broadcasts to trip room) |
| `message:send` | `{ tripId, content }` | Send a chat message to trip room |

### Server → Client

| Event | Payload | Target |
|-------|---------|--------|
| `driver:location` | `{ driverId, lat, lng, heading }` | Dispatchers + active trip room |
| `driver:status` | `{ driverId, status }` | Dispatchers |
| `trip:status` | `{ tripId, status, timestamp }` | Trip room participants |
| `message:new` | `{ id, senderId, content, createdAt }` | Trip room participants |

### Rooms

- `role:{RIDER|DRIVER|DISPATCHER|ADMIN}` — role-based broadcasts
- `user:{userId}` — targeted personal events (trip offers, match notifications)
- `trip:{tripId}` — trip-specific events (status changes, chat messages, driver location)

## Connection Lifecycle

1. Client connects with JWT token in `socket.handshake.auth.token`
2. Middleware verifies JWT, sets `socket.data.{userId, role, driverProfileId}`
3. Client joins `role:{role}` and `user:{userId}` rooms
4. **Driver connect:** Location tracked in Redis GEO set
5. **Driver disconnect (2026-08-25):**
   - Check for active trip (MATCHED, DRIVER_ARRIVING, ARRIVED, IN_PROGRESS)
   - If active trip exists → keep ONLINE, log "Driver disconnected but has active trip — keeping ONLINE"
   - Otherwise → start 10s grace timer
   - On timer expiry → remove from Redis GEO set, set status OFFLINE, notify dispatchers
   - On reconnect within 10s → cancel timer
6. Rider/admin/dispatcher disconnect: Room cleanup handled automatically by Socket.IO

**Implementation:** `apps/backend/src/realtime/socket.handlers.ts` lines 272-308. Grace period prevents false OFFLINE status during transient network issues.

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `Authentication required` | No token in handshake auth | Send valid JWT |
| `Invalid token` | JWT verification fails | Re-authenticate, get new token |
| Silent drop | Invalid payload (wrong types, missing fields) | Client sends correct payload |
| Silent drop | Message content > 500 chars or empty | Client truncates message |

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant Driver
    participant SocketIO
    participant Redis
    participant Dispatcher
    Driver->>SocketIO: connect (JWT token)
    SocketIO->>Redis: Verify JWT + lookup driverProfileId
    SocketIO-->>Driver: Connected, joined rooms
    Driver->>SocketIO: driver:location {lat, lng}
    SocketIO->>Redis: GEOADD drivers:locations
    SocketIO->>Dispatcher: emit driver:location
    Driver->>SocketIO: trip:accept {tripId}
    SocketIO->>Redis: PUBLISH trip:offer:{tripId}:{userId} "accept"
```

## Testing

- Unit: Vitest with mocked Socket.IO and Redis
- Integration: E2E simulator tests verify real-time trip flow
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Unauthenticated connections | JWT middleware rejects invalid tokens |
| Stale driver locations | Disconnect handler removes from Redis GEO (after grace period) |
| Message flooding | 500-char limit; rate limiting on Fastify API |
| **False OFFLINE during active trip (2026-08-25)** | Active trip check before grace timer; driver stays ONLINE if trip in progress |
| **Grace period race condition (2026-08-25)** | Timer cancelled on reconnect; only fires if driver truly offline for 10s |

## Future Improvements

- V2: Redis adapter for multi-instance Socket.IO (horizontal scaling)
- V2: WebRTC for voice/video calls
- V2: Typing indicators and read receipts for chat
- V2: Message types: image, location sharing

## Related

- [[../../docs/integration/16-ride-state-flow-contract]]
- [[../../Architecture]]
- [[../../APIStandards]]
- [[Matching]]
- [[Messaging]]
- [[Notifications]]
- [[Trips]]
