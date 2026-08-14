# Module: Communications — Chat, Voice Calls, AI Assist, SOS (P02)

**Status:** Implemented (2026-08-09)
**ADRs:** ADR-0017 (sibling services), this module extends the existing Messaging core
**Backend:** `apps/backend/src/routes/communications.routes.ts` (+ `messaging.routes.ts` core)
**Frontend:** rider/driver `trip-chat.tsx`, `call-history.tsx`, safety screen SOS
**Data:** `CallSession`, `SOSEvent` (+ existing `Conversation`, `Message`)

## Purpose

In-trip communication between rider and driver that is **auditable**:
text chat is the primary channel; voice calls are logged with duration and
optional recording; AI assistance steers disputes to text (written record) and
escalates to support tickets; SOS events reach dispatchers/admins for ack.

## Domain model

```
Conversation (per trip, participantIds) ── Message (senderId, content, type, readAt)
CallSession: tripId*, callerId, calleeId, status RINGING→ACTIVE→ENDED|MISSED|REJECTED,
             durationSec, recordingPath (dev: local uploads/recordings; V1: MinIO/S3)
SOSEvent: userId, tripId*, type (SOS|MEDICAL|ACCIDENT|HARASSMENT), lat/lng,
          status OPEN→ACKNOWLEDGED→RESOLVED, acknowledgedBy
```

Rules enforced by the API:
- One active call per trip (`ACTIVE_CALL_EXISTS` 409); self-call rejected (422).
- Only trip participants may call / message / assist (403 otherwise).
- Only the callee may answer (403); only parties may end a call.
- `POST /calls/:id/recording` is multipart (25 MB cap), stored on disk in dev.
- Chat assist is a **deterministic rule-based MVP** behind the future LLMAdapter:
  conflict keywords (EN/AR/FR) → `conflictDetected`, `guidance: CONFLICT_RESOLUTION`,
  per-locale suggested replies, `escalation → SUPPORT_TICKET`.
- SOS events are visible in `GET /admin/sos` (ADMIN/DISPATCHER) and acknowledged
  via `POST /admin/sos/:id/acknowledge`.

## Endpoints (all under `/api/v1`, JWT auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/messages/conversation/:tripId` | get-or-create + marks read |
| POST | `/messages/conversation/:tripId/send` | `{content, type}` |
| GET | `/messages/unread` | unread counter |
| POST | `/calls` | `{tripId, calleeId}` |
| POST | `/calls/:id/answer` · `/calls/:id/end` | lifecycle |
| POST | `/calls/:id/recording` | multipart `audio` |
| GET | `/calls/history` | my calls + trip context + `hasRecording` |
| POST | `/chat/assist` | `{tripId, messages[]}` → summary/flags/suggestions |
| POST | `/sos` · GET `/sos/me` | create / my history |
| GET | `/admin/sos` · POST `/admin/sos/:id/acknowledge` | dispatcher/admin |

## Clients

- **Rider** — trip-tracking "Message" opens `trip-chat` (poll 4s); call panel
  polls `/calls/history` every 2.5s; AI panel inserts suggestions into the input;
  SOS icon posts the event then opens the Safety toolkit. `call-history` screen
  lists calls with direction/duration/recording.
- **Driver** — active-trip rider card has call/chat/SOS round buttons → same
  `trip-chat` mirror; dashboard unaffected.
- **Admin web** — `/loyalty` page hosts the SOS queue (badges + acknowledge).
- **Dispatcher web** — Alerts page shows a live "🆘 Live SOS" section (6s poll).

## Localization

All UI strings + AI suggestions are AR/EN/FR via `@ubercole/shared` i18n;
`translateErrorCode()` maps backend codes (`ACTIVE_CALL_EXISTS`, `SELF_CALL`, …)
to localized messages.

## Verification

- E2E Part C (`tests/e2e/all-in-one-e2e.ts`): chat send/read-back/unread,
  assist conflict + 404, call lifecycle + guards, recording upload,
  history + trip ctx, SOS create/admin-ack. **All pass (59/59 suite).**
- Browser press-button pass: rider & driver chat round-trip, SOS nav, no console errors.
