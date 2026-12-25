# Real-time

> **One WebSocket endpoint, auth in the handshake, rooms by user/restaurant/role.**
> Default implementation is **Socket.IO** in the same Fastify process (Phase 1).
> Cloud promotion is **Ably** (Phase 5) — same `RealtimeService` interface.

## 0. Endpoint

```
ws://localhost:3000/ws          (dev)
wss://api.uberchops.dz/ws       (prod, Phase 5)
```

Auth: `auth: { token: <jwt> }` in the handshake. The JWT is verified by the
`auth` plugin; the socket is then auto-joined to the rooms matching the user
(see §3).

## 1. Interface

```ts
// packages/adapters/realtime/interface.ts
export interface RealtimeService {
  emit(room: string, event: string, payload: unknown): Promise<void>;
  emitToUser(userId: string, event: string, payload: unknown): Promise<void>;
  join(socketId: string, room: string): Promise<void>;
  leave(socketId: string, room: string): Promise<void>;
  onConnection(handler: (socket: RealtimeSocket) => void): void;
}

export interface RealtimeSocket {
  id: string;
  userId: string;
  userType: 'CUSTOMER' | 'VENDOR' | 'RIDER' | 'ADMIN';
  emit(event: string, payload: unknown): void;
  on(event: string, handler: (payload: unknown) => void): void;
  disconnect(): void;
}
```

The Fastify plugin wires the concrete impl in:
```ts
// services/api/src/plugins/realtime.ts
app.decorate('realtime', Realtime);
```

## 2. Events

| Event | Direction | Payload | Emitted by | Received by |
|---|---|---|---|---|
| `order:created` | server → client | `{ order: Order }` | `POST /orders` | the order's `restaurantId` room |
| `order:status` | server → client | `{ orderId, status: OrderStatus }` | every transition | the customer + assigned rider + vendor |
| `order:assigned` | server → client | `{ orderId, rider: { id, firstName, phone, latitude?, longitude? } }` | dispatch (rider claim) | the customer |
| `rider:location` | client → server → client | `{ orderId, lat, lng, recordedAt }` | rider tick every 60 s | the order's customer |
| `rider:online` | server → client | `{ riderId, isOnline }` | rider toggle | all admins (`role:admin` room) |
| `restaurant:status` | server → client | `{ restaurantId, isOpen }` | vendor toggle | admins + customers with that restaurant in view |
| `dish:sold-out` | server → client | `{ dishId, isSoldOut }` | vendor | customers viewing that dish |

## 3. Rooms

| Room | Members |
|---|---|
| `user:<userId>` | The single user (across all their devices) |
| `restaurant:<restaurantId>` | The vendor who owns it + admins viewing it |
| `order:<orderId>` | The customer + the assigned rider + the vendor |
| `role:vendor` | Every online vendor (broadcasts) |
| `role:admin` | Every online admin |

A new socket is auto-joined to:
- `user:<self.id>`
- `role:<self.userType.toLowerCase()>` (e.g. `role:vendor`)
- `restaurant:<self.restaurantId>` (if vendor)
- `order:<orderId>` for every order the user is part of (joined lazily on first event)

## 4. Connection lifecycle

```
client                                   server
  │──── WS connect───────────────▶       │
  │     handshake.auth.token = jwt       │
  │                                       ├── verify jwt
  │                                       ├── load user from DB
  │                                       ├── join user:<id>, role:<x>
  │                                       │   (vendor: also restaurant:<id>)
  │◀─── connect ack { user } ───────     │
  │                                       │
  │──── emit rider:location ───────▶     │
  │                                       ├── validate payload
  │                                       ├── persist Rider.lat/lng
  │                                       ├── emit order:<id> { ... }
  │                                       │
  │◀──── order:status ─────────────      │
```

## 5. Backpressure & reconnection

- Socket.IO auto-reconnects with exponential backoff (default 1 s → 5 s cap).
- On reconnect, the client re-emits a `subscribe:order { orderId }` event so the
  server can re-join the `order:<id>` room.
- The client must **always** treat `order.status` as the source of truth
  (idempotent re-renders); never assume state from event ordering alone.
- On a fresh load of [[../screens/customer/10-order-tracking]], the client
  `GET /orders/:id` first, then opens the socket. Race-free.

## 6. What gets persisted vs ephemeral

| Info | Where |
|---|---|
| Order status | DB (`Order.orderStatus`) — **truth** |
| Rider location (latest) | DB (`Rider.lat/lng/lastLocationAt`) — for dispatch |
| Rider location trail | **Not persisted** in Phase 1; live only |
| Restaurant open/closed | DB (`Restaurant.isOpen`) — broadcast on change |
| Settlement | DB (`Settlement`) — for admin reconciliation |

WS is for **freshness**, not **truth**. The DB is always consulted on a fresh
screen load.

## 7. Cloud promotion (Phase 5)

When `REALTIME_TIER=cloud`:
- The same `RealtimeService` interface is implemented against Ably.
- Each emit becomes `ably.channels.get(room).publish(event, payload)`.
- Each client opens an Ably connection with a JWT scoped to the rooms they're
  allowed in (issued by `/auth/realtime-token`).

The codebase doesn't notice the swap. See [[../adapters/realtime]].

## 8. What this enables

- [[../screens/customer/10-order-tracking]] — live map + ETA + stepper.
- [[../screens/vendor/01-orders]] — orders arrive without refresh.
- [[../screens/rider/01-available]] — order disappears for other riders when one claims.
- [[../screens/admin/02-overview]] — rider online indicators refresh live.

## 9. Tests

- Unit: a fake `RealtimeService` records emits; tests assert events fire on
  the right transitions.
- Integration: spin up the Fastify server + Socket.IO, open two clients
  (vendor + customer), `POST /orders`, assert `order:created` is received on
  the vendor socket and `order:status` propagates.
- E2E (Playwright): see [[../golden-path]] step 12.