# WebSocket Event Catalog

**Status:** implemented  
**Last updated:** 2026-07-25  
**Module:** Realtime

## Overview

All realtime communication uses Socket.IO on port 3002 (separate from REST API on 3001). Clients authenticate via JWT query parameter on connection.

## Connection

```
ws://host:3002?token=<JWT>
```

On connect, the socket joins room `user:<userId>`. Drivers additionally join `drivers:online`.

## Event Catalog

### Server → Client (Emit)

| Event | Payload | Trigger | Audience |
|-------|---------|---------|----------|
| `trip:offer` | `{ tripId, timeout, fare, distanceMeters, pickupAddress, destinationAddress, vehicleType, paymentMethod }` | Matching worker offers trip | Driver |
| `match:found` | `{ tripId, driverId }` | Driver accepts trip | Rider |
| `match:failed` | `{ tripId, reason }` | No driver found after all attempts | Rider |
| `trip:status` | `{ tripId, status, updatedAt }` | Any trip FSM transition | Rider + Driver |
| `driver:location` | `{ driverId, lat, lng, heading, speed }` | Driver GPS update (throttled 3s) | Rider (active trip) |
| `driver:arriving` | `{ tripId, eta }` | Driver within 200m of pickup | Rider |
| `trip:completed` | `{ tripId, fareFinal, distanceMeters, durationSec }` | Trip ends | Rider + Driver |
| `surge:update` | `{ zoneId, multiplier }` | Surge multiplier changes | All riders in zone |
| `notification:new` | `{ id, type, title, body, data }` | Persistent notification created | User |
| `message:new` | `{ conversationId, message }` | Chat message sent | Trip participants |

### Client → Server (On)

| Event | Payload | Description |
|-------|---------|-------------|
| `driver:location:update` | `{ lat, lng, heading, speed }` | Driver reports GPS position |
| `driver:status` | `{ status: 'ONLINE' \| 'OFFLINE' \| 'BUSY' }` | Driver availability change |
| `trip:accept` | `{ tripId }` | Driver accepts offered trip |
| `trip:decline` | `{ tripId }` | Driver declines offered trip |
| `trip:cancel` | `{ tripId, reason }` | Rider/driver cancels trip |
| `message:send` | `{ tripId, content, type }` | Send chat message |
| `typing:start` | `{ conversationId }` | Typing indicator |
| `typing:stop` | `{ conversationId }` | Typing indicator |

## Rooms

| Room Pattern | Members | Purpose |
|-------------|---------|---------|
| `user:<userId>` | Single user | Personal events (offers, notifications) |
| `drivers:online` | All online drivers | Broadcast surge updates |
| `trip:<tripId>` | Rider + Driver | Trip-scoped events (location, chat) |

## Reliability

- **Reconnection:** Socket.IO auto-reconnect with exponential backoff (1s → 30s max)
- **Missed events:** On reconnect, client fetches current trip state via REST (`GET /api/v1/trips/:id`)
- **Heartbeat:** Socket.IO ping/pong every 25s; disconnect after 60s silence
- **Persistence:** All critical events (trip status, notifications) are also stored in PostgreSQL via the Notification model

## Scaling Notes (V2)

- Socket.IO Redis adapter for multi-instance horizontal scaling
- Sticky sessions via load balancer (Caddy `lb_policy ip_hash`)
- Event deduplication via monotonic sequence numbers
