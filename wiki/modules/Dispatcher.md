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
  src/routes/dispatch.routes.ts     ← Operations API (drivers, metrics, alerts, broadcast, reports, zones)
  src/workers/matching.worker.ts    ← automated matching (multi-zone radius fallback)

Frontend:
  apps/dispatcher-web/              ← Next.js live fleet console
    src/app/page.tsx                       ← live map + metrics bar + active rides
    src/app/drivers/page.tsx               ← fleet list with status filters
    src/app/alerts/page.tsx                ← generated alerts (stuck trips, long waits)
    src/app/zones/page.tsx                 ← surge zone editor (multiplier, toggle)
    src/app/broadcast/page.tsx             ← broadcast composer (drivers/riders/all)
    src/app/reports/page.tsx               ← daily shift reports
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

Operations endpoints (versioned `/api/v1/dispatch`), restricted to `DISPATCHER` and `ADMIN` roles:

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/v1/dispatch/drivers | Fleet list with status/location/rating |
| GET | /api/v1/dispatch/metrics | Real-time KPIs (active trips, avg wait, queue, supply/demand) |
| GET | /api/v1/dispatch/alerts | Generated alerts (stuck trips, long waits) |
| POST | /api/v1/dispatch/alerts/:id/acknowledge | Mark alert acknowledged |
| POST | /api/v1/dispatch/broadcast | Send notification to drivers/riders/all |
| GET | /api/v1/dispatch/reports | Daily shift reports (trips, revenue, avg wait) |
| GET | /api/v1/dispatch/zones | List all surge zones |
| POST | /api/v1/dispatch/zones | Create a surge zone |
| PATCH | /api/v1/dispatch/zones/:id | Update a surge zone (multiplier, active) |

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

- **Live map** (MapLibre GL): shows trip pickup/dropoff markers, color-coded by status, with route polyline for selected trip.
- **Real-time metrics bar**: polls `GET /dispatch/metrics` every 4s; shows Active Trips, Avg Wait, Queue depth, Online drivers, Supply/Demand ratio.
- **Active Rides panel**: polls `GET /trips?status=active` every 4s; shows status badge, addresses, assigned driver, fare.
- **Assign button**: shown for unassigned trips (MATCHING/REQUESTED/NO_DRIVER_FOUND) → opens DriverPicker modal.
- **Reassign button**: shown for assigned trips (MATCHED/DRIVER_ARRIVING/ARRIVED) → opens DriverPicker modal.
- **DriverPicker modal**: queries `GET /dispatcher/available-drivers` with trip's pickup coords + 20km radius; lists drivers with rating, trips, distance, vehicle; one-click assign/reassign.
- **Drivers page**: fleet list with status filters (All/Online/Busy/Offline), search, vehicle info, rating.
- **Alerts page**: auto-generated from stuck trips (>10min in DRIVER_ARRIVING/ARRIVED) and long waits (>3min unmatched); Acknowledge button.
- **Zones page**: surge zone editor with multiplier slider, active/inactive toggle, GeoJSON polygon input.
- **Broadcast page**: compose + send notifications to Drivers/Riders/All with live preview.
- **Reports page**: daily shift reports with 7/30-day range, summary cards (trips, completion %, cancellations, revenue), daily breakdown table.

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
