# Scheduled Rides — Design

**Date:** 2026-09-05
**Status:** Approved (7-day window, 15-min matching lead, BullMQ delayed jobs).
**Motivation:** Planned/airport demand; riders' #2 asked-for feature class.

## Goal

Riders book 1h–7d ahead. Matching auto-starts 15 min before pickup so a
driver is arriving on time. No sweeper process — Redis-persisted delayed jobs.

## Schema (one migration `trip_scheduled`)

- `TripStatus += SCHEDULED`.
- `Trip.scheduledFor DateTime?` (null = ASAP ride).

## Flow

1. `POST /trips { …, scheduledFor? }`: no `scheduledFor` → today's immediate
   flow (status MATCHING + immediate job). With `scheduledFor`:
   - Validate `now+60min ≤ scheduledFor ≤ now+7d`, else 422 `SCHEDULE_INVALID`.
   - If `scheduledFor − now ≤ 15min` → immediate flow (status MATCHING).
   - Else status SCHEDULED + delayed `find-driver` job, `jobId = match-<tripId>`,
     `delay = scheduledFor − 15min − now`. No surge-demand registration yet
     (registered when matching starts).
2. Worker picks up delayed job → `SCHEDULED→MATCHING` (conditional), registers
   demand, proceeds with the normal offer cascade.
3. Cancel while SCHEDULED → CANCELLED_BY_RIDER + best-effort delayed-job
   removal. Worker no-ops when the trip is no longer SCHEDULED/MATCHING
   (stray-job safe).
4. SCHEDULED counts as the rider's active trip (one-active-trip guard).
   Fare locked at booking (existing rule; surge computed at booking too).

## UI

- Rider request-ride: "Now / Later" toggle + native datetime picker
  (min +1h, max +7d); scheduled trips show a clock badge + pickup time in
  lists; cancellable from tracking/history.
- Best-effort `RIDE_MATCHING_STARTED` notify when the delayed job fires.
- Driver: unchanged.

## Testing

Pure helpers unit-tested (window validation, delay computation, SCHEDULED
 Predicates); full suite green; migration on dev + staging DBs.

## Out of scope

Recurring rides, driver advance assignation to scheduled trips, ETA-based
(dynamic) lead time, schedule editing (cancel + rebook instead).
