---
title: Maps
status: draft
last_updated: 2026-07-13
parent_module: Maps
---

# Maps

MapLibre rendering, OSRM + Valhalla routing, Photon geocoding.

---

## Overview

The Maps module maplibre rendering, osrm + valhalla routing, photon geocoding. It is owned by the Maps team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · []

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- All entities validate input via Zod schemas
- Multi-tenant safe (V2)
- Audit log entries for sensitive operations

## Architecture

Pattern: Hexagonal / Domain-Driven Design

```
src/
  domain/        # entity + value objects
  service/        # use cases
  routes/         # HTTP handler
  realtime/       # socket handlers
  integration/    # external services (Prisma, redis, etc.)
```

## Database

Prisma models: see `apps/backend/prisma/schema.prisma` — relevant models documented inline.

```prisma
model Xxx {
  id String @id @default(cuid())
  // ...
}
```

## API

REST endpoints (versioned `/api/v1/maps/...`):

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| GET | /api/v1/maps/geocode?q=...&limit=5&lang=en | Forward geocode (address → coords) | Public |
| GET | /api/v1/maps/geocode?lat=&lon=&reverse=1 | Reverse geocode (coords → address) | Public |
| POST | /api/v1/maps/route | Route between two points (OSRM) | Public |

### POST /maps/route body
```json
{ "fromLat": 40.7128, "fromLon": -74.006, "toLat": 40.75, "toLon": -73.97 }
```
Response: `{ "distanceMeters": 5300, "durationSeconds": 480 }`

### Environment variables
- `PHOTON_URL` (default `http://localhost:4000`) — Photon geocoder endpoint
- `OSRM_URL` (default `http://localhost:5000`) — OSRM routing endpoint

Both services are defined in `infrastructure/docker-compose.yml`.

## State Machine

Where applicable, the entity lifecycle is:

```
NEW → ACTIVE → (TEMP_INACTIVE) → ARCHIVED → DELETED
   ↓       ↓           ↓
 [audit logging of all transitions]
```

Triggers: explicit user actions, system events (cancellation, expiry), or scheduled jobs.

## Error Cases

| Error | When | Recovery |
|-------|------|----------|
| `not-found` | ID doesn't exist | Surface to user |
| `validation-error` | Input fails schema | Highlight fields |
| `conflict` | State machine rejected | Refresh + retry |
| `unauthorized` | Token expired | Re-auth, retry |
| `forbidden` | Role check failed | Show 403 page |
| `upstream-unavailable` | External service down | Fallback or retry |

## Sequence Diagrams

```mermaid
sequenceDiagram
    participant Client
    participant Service
    participant DB
    Client->>Service: Authenticated request
    Service->>DB: Query / mutate
    DB-->>Service: Result
    Service-->>Client: JSON response
```

## Data Flow

```
Input → Validation → Auth → Service → Integration → Side Effects → Response
                          ↑                          ↓
                          └── logging/audit ──────┘
```

## Testing

- Unit: Vitest, ≥80% line coverage
- Integration: Supertest with ephemeral DB
- Contract: Pact
- E2E: Playwright (web), Detox (mobile)

QA checklist:

- [ ] Happy path
- [ ] Validation errors
- [ ] Auth/role errors
- [ ] Cache hit/miss
- [ ] Rate limit reactions

## Known Risks

See [[../../RiskRegister]] — entity-specific risks documented inline.

| Risk | Mitigation |
|------|-----------|
| Schema drift | Migrations are committed and tested |
| Concurrency race | Optimistic locking + serialized requests where needed |

## Future Improvements

- V2: Multi-region
- V2: Real-time analytics on events
- V2: Integration with regional payment gateways

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]

