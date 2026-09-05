# Trip-Start PIN Verification — Design

**Date:** 2026-09-05
**Status:** Approved (stored random PIN, one migration).
**Motivation:** Rider safety (wrong-car pickups) + the endpoint doubles as the
real production start-trip transition (drivers currently use dev-only
`sim-advance`, absent in production).

## Goal

Random 4-digit pickup PIN per trip. Rider sees it from MATCHED on; driver
enters it at pickup to start the trip. Drivers can never read the PIN
(role-redacted). Legacy trips without a PIN still start (no PIN required).

## Schema (one migration `trip_start_pin`)

`Trip.startPin String?` (4 digits, crypto-random at creation) +
`Trip.pinAttempts Int @default(0)`.

## API

`POST /trips/:id/start { pin?: string }` (driver auth, must own trip):

| Case | Response |
|---|---|
| Trip missing | 404 `NOT_FOUND` |
| Caller not the trip driver | 403 `FORBIDDEN` |
| Status not ARRIVED | 409 `TRIP_NOT_ARRIVED` |
| `startPin` null (legacy) | 200, starts trip, no PIN check |
| pin wrong, attempts < 5 | 422 `PIN_MISMATCH` (+attempts) |
| attempts ≥ 5 | 429 `PIN_ATTEMPTS_EXCEEDED` |
| pin correct | 200 `{ trip }` IN_PROGRESS + `startedAt` + `trip:status` emit + attempts reset |

## Redaction (critical)

`GET /trips` and `GET /trips/:id` strip `startPin` for every role except
RIDER-trip-owner (and ADMIN/DISPATCHER support views). Driver payloads never
contain it. Rider sees the PIN only from MATCHED on (before that: null).

## UI

- Rider trip-tracking (enroute/arrived): big `Pickup PIN • 1 2 3 4` card.
- Driver active-trip arrived frame: 4-digit entry → real endpoint first,
  existing sim-advance/socket fallbacks kept. Wrong-PIN and lockout errors
  shown inline; success advances phase.

## Testing

Pure PIN helpers unit-tested (format, attempts, lockout predicate); full suite
green; migration applied to dev DB + staging DB (`migrate deploy`);
role-redaction covered by unit test on the redactor helper.

## Out of scope

Auto-start timer changes, PIN rotation/resend, voice/PIN-less accessibility
alternative (follow-up), dispatcher-forced start.
