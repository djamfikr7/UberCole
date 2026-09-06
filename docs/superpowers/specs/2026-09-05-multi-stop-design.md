# Multi-Stop Trips — Design

**Date:** 2026-09-05
**Status:** Approved (child model + leg fares, one migration).

## Goal

Riders add up to 2 intermediate stops between pickup and destination. Fare is
computed over the true leg chain. Driver progresses through stops with an
explicit "arrived at stop" action; rider sees leg progress.

## Schema (`trip_stops` migration)

`TripStop { id, tripId, sequence (1..), lat, lng, address, arrivedAt? }`
related to `Trip.stops`. Max 2 stops enforced in service layer.

## Fare

Legs = pickup→stop₁(→stop₂)→destination. `distanceMeters` / `estimatedDurationSec`
= per-leg haversine sums. Fare = existing formula over the summed values
piped through `calculateFareEstimate` unchanged (no other touch points).

## Routing (multi-waypoint)

Extend `maps.service.ts` with `getRouteViaLatLngs(points: [lat,lng][])` —
OSRM route/v1/driving with `;`-joined coordinates, first geometry kept, plus
public fallback identical to existing 2-point behavior. `routeEncoded` stores
the full multi-waypoint geometry.

## API

- `POST /trips` body += `stops?: [{ lat, lng, address }]` (0–2, 422
  `TOO_MANY_STOPS`).
- `POST /trips/:id/stops/:stopId/arrive` (driver): stamps `arrivedAt`,
  emits `trip:status` with `stopArrived`. 404/403/409 guards.
- Trip GETs include `stops` (order by sequence).
- Start flow unchanged (PIN at pickup). Complete unchanged (final dest only).

## UI

- Rider request-ride: "+ Add stop" (up to 2) with address fields; fare
  estimate reflects stops.
- Rider trip-tracking: stop list with statuses.
- Driver active-trip: current target = first un-arrived stop else destination;
  "Arrived at stop" button calls the endpoint.

## Testing

Pure leg/fare math unit tests (sum, cap), route-join helper test; full suite
green; migration on dev + staging.

## Out of scope

Stop editing after request, per-stop fares, round trips, reordering,
multi-waypoint Valhalla.
