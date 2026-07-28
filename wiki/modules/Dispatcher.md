---
title: Dispatcher
status: implemented
last_updated: 2026-07-28
parent_module: Dispatcher
---

# Dispatcher

Live fleet view, manual assignment override, reassignment, and zone-aware driver search.

---

## Overview

The Dispatcher module gives dispatchers and admins full manual control over trip-to-driver assignment. It complements the automated [[Matching]] engine: when the algorithm fails (NO_DRIVER_FOUND) or operational judgment requires an override, dispatchers can manually assign or reassign drivers via a dedicated REST API and the dispatcher-web dashboard.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · [[Matching]] · [[Realtime]]

## Architecture

```
Backend:
  src/routes/dispatcher.routes.ts   ← REST API (assign, reassign, available-drivers)
  src/workers/matching.worker.ts    ← automated matching (multi-zone radius fallback)

Frontend:
  apps/dispatcher-web/              ← Next.js live fleet console
    src/components/active-rides-panel.tsx  ← trip list + assign/reassign buttons
    src/components/driver-picker.tsx       ← modal driver selection (nearby search)
    src/components/dispatch-map.tsx        ← MapLibre live map
```

## API

REST endpoints (versioned `/api/v1/dispatcher`), restricted to `DISPATCHER` and `ADMIN` roles:

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/v1/dispatcher/available-drivers | Nearby ONLINE drivers (Redis GEO + DB filter) |
| POST | /api/v1/dispatcher/assign | Manually assign driver to unassigned trip |
| POST | /api/v1/dispatcher/reassign | Reassign trip from current driver to another |

### GET /dispatcher/available-drivers

Query params: `lat`, `lng` (required), `radius` (1–50 km, default 10), `vehicleType` (optional).

Returns drivers sorted by distance with profile, vehicle, rating, and distance info.

### POST /dispatcher/assign

Body: `{ tripId, driverProfileId }`

Preconditions:
- Trip status ∈ { MATCHING, REQUESTED, NO_DRIVER_FOUND }
- Driver profile exists and status = ONLINE

Effects: trip → MATCHED, audit log (DISPATCH_ASSIGN), notifications to rider + driver.

### POST /dispatcher/reassign

Body: `{ tripId, newDriverProfileId }`

Preconditions:
- Trip status ∈ { MATCHED, DRIVER_ARRIVING, ARRIVED }
- New driver profile exists and status = ONLINE

Effects: trip.driverId swapped, status reset to MATCHED, audit log (DISPATCH_REASSIGN), notifications to old driver (released), new driver (assigned), rider (driver changed).

Errors follow [[../../APIStandards#error-format]].

## Dispatcher-Web Dashboard

- **Live map** (MapLibre GL): shows trip pickup/dropoff markers, color-coded by status.
- **Active Rides panel**: polls `GET /trips?status=active` every 4s; shows status badge, addresses, assigned driver, fare.
- **Assign button**: shown for unassigned trips (MATCHING/REQUESTED/NO_DRIVER_FOUND) → opens DriverPicker modal.
- **Reassign button**: shown for assigned trips (MATCHED/DRIVER_ARRIVING/ARRIVED) → opens DriverPicker modal.
- **DriverPicker modal**: queries `GET /dispatcher/available-drivers` with trip's pickup coords + 20km radius; lists drivers with rating, trips, distance, vehicle; one-click assign/reassign.

## Business Rules

- Only DISPATCHER and ADMIN roles can invoke dispatcher endpoints (enforced via `authorize(['DISPATCHER', 'ADMIN'])`).
- Manual assignments are audit-logged (AuditLog model) with dispatcher userId, action, and changes.
- Reassignment resets trip status to MATCHED (driver must "arrive" again from new position).
- Notifications fire on all manual dispatch actions (RIDE_MATCHED, TRIP_ASSIGNED, TRIP_CANCELLED).
- The automated matching worker and manual dispatch can race: the assign endpoint uses status preconditions to prevent double-assignment.

## Testing

- Backend: typecheck clean; endpoint logic verified via smoke-test patterns.
- Frontend: typecheck clean; manual verification via dispatcher-web dev server.
- Integration: assign/reassign can be tested with the multi-panel simulator (rider requests → dispatcher assigns manually).

## Known Risks

| Risk | Mitigation |
|------|-----------|
| Race between auto-match and manual assign | Status precondition check (409 if already MATCHED) |
| Dispatcher assigns offline driver | DB status check (422 DRIVER_NOT_ONLINE) |
| Stale driver list in picker | Fetched fresh on modal open; 20km radius covers metro area |

## Future Improvements

- V2: Drag-and-drop assignment on map
- V2: Zone-based auto-dispatch rules (priority zones, overflow)
- V2: Dispatcher activity dashboard (assignment counts, response times)
- V2: Bulk assignment for surge events

## Related

- [[Matching]]
- [[Trips]]
- [[Realtime]]
- [[../../Architecture]]
- [[../../APIStandards]]
