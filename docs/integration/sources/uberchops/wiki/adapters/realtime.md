# Realtime adapter

> **Socket.IO in the same Fastify process** by default (Phase 1).
> **Ably** as the cloud promotion. Same `RealtimeService` interface.

## 0. Files

```
packages/adapters/realtime/
├── interface.ts
├── ws.ts               ← Socket.IO + @fastify/websocket (Phase 1 default)
├── ably.ts             ← Ably Channels (Phase 5)
└── index.ts
```

## 1. Interface (recap)

```ts
export interface RealtimeService {
  emit(room: string, event: string, payload: unknown): Promise<void>;
  emitToUser(userId: string, event: string, payload: unknown): Promise<void>;
  join(socketId: string, room: string): Promise<void>;
  leave(socketId: string, room: string): Promise<void>;
  onConnection(handler: (socket: RealtimeSocket) => void): void;
}
```

The full event catalogue is in [[../specs/realtime]].

## 2. Local impl (`ws.ts`)

- Registers `@fastify/websocket` with Fastify.
- On connection, verifies the JWT in `auth.token`, loads the user, and
  joins `user:<id>`, `role:<userType>`, and (vendors) `restaurant:<id>`.
- For each emitted event, fans out to the room.

### Single-process caveat

- Phase 1 is single-instance: any emit reaches every connected client.
- Phase 5 (cloud) uses Ably for multi-instance; the adapter swap is
  invisible to the rest of the codebase.

## 3. Cloud impl (`ably.ts`, Phase 5)

- Each room becomes an Ably channel.
- Each emit becomes `ably.channels.get(room).publish(event, payload)`.
- Clients get an Ably token from `/auth/realtime-token` (server-side,
  scoped to the rooms the user is allowed in).

## 4. Env vars

```bash
REALTIME_TIER=local

# Cloud:
# REALTIME_TIER=ably
# ABLY_API_KEY=…
```

## 5. What this enables

- [[../specs/realtime]] — the full event catalogue.
- [[../screens/customer/10-order-tracking]] — live map updates.
- [[../screens/vendor/01-orders]] — orders arrive without refresh.
- [[../screens/rider/01-available]] — orders disappear when claimed.
- [[../screens/admin/02-overview]] — live KPIs.
- [[../screens/admin/05-transactions]] — settlement toast.