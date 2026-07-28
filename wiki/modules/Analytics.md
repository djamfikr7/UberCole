---
title: Analytics
status: implemented
last_updated: 2026-07-28
parent_module: Analytics
---

# Analytics

Platform KPI dashboard with time-series data, payment/vehicle/status breakdowns.

---

## Overview

The Analytics module event taxonomy + kpis. It is owned by the Analytics team.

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

REST endpoints (versioned `/api/v1/...`):

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/v1/admin/stats | Basic KPIs (totalUsers, totalDrivers, activeTrips, tripsToday, revenueToday) |
| GET | /api/v1/admin/analytics | Comprehensive KPI + breakdowns (range: 24h/7d/30d) |

**Analytics response:**
- `kpi`: totalRiders, totalDrivers, onlineDrivers, activeTrips, tripsToday, tripsPeriod, revenueToday, revenuePeriod, avgRating, totalWalletBalance
- `breakdowns.paymentMethods`: [{method, count, total}]
- `breakdowns.vehicleTypes`: [{type, count}]
- `breakdowns.tripStatuses`: [{status, count}]

**Frontend:** `apps/admin-web/src/app/(dashboard)/analytics/page.tsx` — KPI cards grid, range selector (24h/7d/30d), breakdown panels (payments, vehicle types, trip statuses). Auto-refreshes every 60s.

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

