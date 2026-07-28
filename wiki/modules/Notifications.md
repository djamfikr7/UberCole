---
title: Notifications
status: implemented
last_updated: 2026-07-28
parent_module: Notifications
---

# Notifications

In-app notification center + realtime Socket.IO push + external delivery channel stubs (FCM, SMS, Email).

---

## Overview

The Notifications module provides a centralized dispatcher that persists in-app notifications, pushes them in realtime via Socket.IO, and fans-out to external delivery channels (FCM push, Twilio SMS, AWS SES email). External channels are graceful stubs that log-and-skip when their env config is absent — no external dependencies are required for local dev or CI.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Realtime]]

## Architecture

```
src/services/notification.service.ts   ← central dispatcher (notifyUser)
src/routes/notification.routes.ts      ← read-only REST API (list, mark-read, unread count)
src/realtime/socket.handlers.ts        ← Socket.IO rooms (user:{userId})
```

### Dispatch Flow

```
Domain Event (trip matched, payment confirmed, etc.)
  → notifyUser(prisma, userId, { type, title, body, data })
    → 1. Prisma: create Notification row
    → 2. Socket.IO: emit `notification:new` to room `user:{userId}`
    → 3. External channels (fire-and-forget, skip if unconfigured):
         • FCM push   (env: FCM_SERVER_KEY)
         • Twilio SMS (env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER)
         • AWS SES    (env: SES_REGION, SES_FROM_EMAIL)
```

## Notification Types

| Type | Trigger | Recipient |
|------|---------|-----------|
| `RIDE_MATCHED` | Matching worker assigns driver | Rider |
| `TRIP_ASSIGNED` | Matching worker assigns driver | Driver |
| `NO_DRIVER_FOUND` | Matching worker exhausts candidates | Rider |
| `TRIP_COMPLETED` | Driver completes trip | Rider |
| `TRIP_CANCELLED` | Rider or driver cancels | Other party |
| `PAYMENT_CONFIRMED` | Driver confirms cash received | Rider |
| `TOPUP_CONFIRMED` | Admin confirms wallet top-up | User |
| `TOPUP_REJECTED` | Admin rejects wallet top-up | User |
| `SYSTEM` | Reserved for broadcast/admin messages | Any |

## Database

```prisma
model Notification {
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  type      String    // RIDE_MATCHED, TRIP_COMPLETED, PAYMENT_CONFIRMED, etc.
  title     String
  body      String
  data      Json?     // structured metadata (tripId, amount, etc.)
  readAt    DateTime?
  createdAt DateTime  @default(now())
  @@index([userId, readAt])
}
```

## API

REST endpoints (versioned `/api/v1/notifications`):

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/v1/notifications | List (paginated, newest first) |
| GET | /api/v1/notifications/unread-count | Unread badge count |
| POST | /api/v1/notifications/:id/read | Mark single as read |
| POST | /api/v1/notifications/mark-all-read | Mark all as read |

All endpoints require authentication. Notifications are created exclusively by backend services — there is no client-facing create endpoint.

Errors follow [[../../APIStandards#error-format]].

## Realtime Events

| Socket.IO Event | Room | Payload |
|-----------------|------|---------|
| `notification:new` | `user:{userId}` | `{ id, type, title, body, data, createdAt }` |

Clients join their personal room (`user:{userId}`) on connect (handled in `socket.handlers.ts`).

## External Delivery Channels (V1 Stubs)

Each channel checks required env vars at call time. When absent, it logs at debug level and returns (zero-cost in dev/CI).

| Channel | Provider | Required Env | Integration Point |
|---------|----------|--------------|-------------------|
| Push | Firebase Cloud Messaging | `FCM_SERVER_KEY` | `firebase-admin` → `admin.messaging().send()` |
| SMS | Twilio | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | `twilio` SDK → `client.messages.create()` |
| Email | AWS SES | `SES_REGION`, `SES_FROM_EMAIL` | `@aws-sdk/client-ses` → `SendEmailCommand` |

**V2 scope:** add provider SDKs, device-token storage (User.fcmTokens), preference/opt-out management, delivery status tracking.

## Business Rules

- Notifications are fire-and-forget: failures never block the calling domain operation.
- All notification creates are wrapped in try/catch — errors are logged, not propagated.
- `notifyUser()` is idempotent-safe (no dedup in V1; duplicate events may produce duplicate rows — acceptable at current scale).
- External channels only fire when fully configured; partial config = skip.

## Testing

- Unit: notification.service tested implicitly through integration tests (trip lifecycle creates notifications).
- Integration: smoke-test.sh verifies trip lifecycle; notification rows can be asserted via `GET /api/v1/notifications`.
- Socket.IO: manual verification via multi-panel simulator (rider sees `notification:new` events).

## Known Risks

| Risk | Mitigation |
|------|-----------|
| Notification storm on bulk operations | V1 volume is low; V2 adds batching + rate limiting |
| Socket.IO miss (user offline) | In-app row persists; client fetches on reconnect via REST |
| External provider outage | Channels are async + isolated; in-app + socket always deliver |

## Future Improvements

- V2: Device token management + FCM actual delivery
- V2: Twilio SMS actual delivery with opt-out
- V2: SES email templates (HTML)
- V2: Notification preferences (per-type opt-out)
- V2: BullMQ `notifications` queue for async processing at scale
- V2: Push notification deduplication + collapse keys

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[Realtime]]
- [[Trips]]
- [[Payments]]
- [[Wallet]]
