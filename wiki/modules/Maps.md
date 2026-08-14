---
title: Maps
status: implemented
last_updated: 2026-07-29
parent_module: Maps
---

# Maps

Geocoding via Photon and routing via OSRM, exposed as public REST endpoints. MapLibre rendering on frontend clients.

---

## Overview

The Maps module provides geocoding (forward and reverse) through the Photon service and drivable routing through OSRM. Both endpoints are public (no auth required) and serve as the geospatial backbone for address lookup, fare estimation, and route display. It is owned by the Maps team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]]

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- Forward geocoding requires a query string of at least 2 characters
- Reverse geocoding requires both `lat` and `lon` parameters
- Geocode results are limited to 1–20 (default 5)
- Routing returns distance in meters, duration in seconds, and Google-encoded polyline geometry
- Maps service errors (upstream Photon/OSRM failures) return 502 with descriptive message
- All endpoints are public (no authentication required)
- Photon and OSRM run as Docker Compose services in local development

## Architecture

Pattern: Route plugin registered on Fastify prefix `/api/v1/maps`. Service layer abstracts Photon and OSRM HTTP calls.

```
src/
  routes/maps.routes.ts      # HTTP handlers + JSON Schema validation
  services/maps.service.ts   # Photon + OSRM HTTP client wrappers
```

## Database

No Prisma models — maps is a stateless proxy to external geocoding/routing services.

## API

REST endpoints (versioned `/api/v1/maps/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/maps/geocode?q=...&limit=5&lang=en&reverse=0 | Public | Forward geocode (address → coords) |
| GET | /api/v1/maps/geocode?lat=&lon=&reverse=1 | Public | Reverse geocode (coords → address) |
| POST | /api/v1/maps/route | Public | Route between two points (OSRM) |

### GET /maps/geocode (Forward)

**Query params:** `q` (required, min 2 chars), `limit` (1–20, default 5), `lang` (default `en`), `reverse` (`0` or `false`)

**Response:** `{ query: "...", hits: [{ name, lat, lon, ... }] }`

### GET /maps/geocode (Reverse)

**Query params:** `lat` (required), `lon` (required), `reverse` (`1` or `true`)

**Response:** `{ reverse: { name, lat, lon, ... } }`

### POST /maps/route

**Body:**
```json
{ "fromLat": 40.7128, "fromLon": -74.006, "toLat": 40.75, "toLon": -73.97 }
```

**Response:**
```json
{ "distanceMeters": 5300, "durationSeconds": 480, "geometry": "encoded_polyline" }
```

### Environment variables
- `PHOTON_URL` (default `http://localhost:4000`) — Photon geocoder endpoint
- `OSRM_URL` (default `http://localhost:5000`) — OSRM routing endpoint

Both services are defined in `infrastructure/docker-compose.yml`.

Errors follow [[../../APIStandards#error-format]].

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `400` | Missing `q` for forward geocode (< 2 chars) | Provide valid query |
| `400` | Missing `lat`/`lon` for reverse geocode | Provide coordinates |
| `502` | Photon or OSRM service unavailable | Check infrastructure services |

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant Client
    participant MapsAPI
    participant Photon
    participant OSRM
    Client->>MapsAPI: GET /maps/geocode?q=Main+St
    MapsAPI->>Photon: GET /search?q=Main+St&limit=5
    Photon-->>MapsAPI: GeoJSON features
    MapsAPI-->>Client: { query, hits }
    Client->>MapsAPI: POST /maps/route {from, to}
    MapsAPI->>OSRM: GET /route/v1/driving/...
    OSRM-->>MapsAPI: Route geometry + distance + duration
    MapsAPI-->>Client: { distanceMeters, durationSeconds, geometry }
```

## Testing

- Integration: requires running Photon + OSRM services (or mocked HTTP responses)
- Coverage threshold: ≥80% line coverage

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Photon/OSRM service downtime | 502 error with clear message; frontend falls back to direct distance |
| Slow routing for long distances | OSRM is optimized for car routing; timeout handling in service layer |

## Future Improvements

- V2: Route recalculation mid-trip (traffic-aware)
- V2: Indoor navigation beta
- V2: Multi-modal routing (walking + driving)
- V2: Valhalla as fallback routing engine

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[Trips]]
- [[Pricing]]

### 2026-08-11 — Polyline race fix (web stub + dispatcher)
The route polyline could silently disappear: the layer was registered with
`map.once('load', apply)` when the style was still loading, but effect re-runs
(after a location refinement re-set the route array identity) could land after
'load' had already fired — so `apply` never ran again. Fix: idempotent
remove+re-add draw, an immediate attempt, and a `once('load')` + 300ms poll
fallback (15s cap) in both `packages/ui`'s `<Polyline>` and the dispatcher's
`drawLine`. Verified in browser: source `rnm-polyline-*-source` + layer exist
after tap-to-place and after the search→itinerary flow, line pixels confirmed.
