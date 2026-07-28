---
title: Admin
status: implemented
last_updated: 2026-07-28
parent_module: Admin
---

# Admin

User management, driver approval, suspension, surge zone CRUD, wallet top-up reconciliation, analytics, audit log.

---

## Overview

The Admin module driver approval, pricing config, audit log. It is owned by the Admin team.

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
| GET | /api/v1/admin/users | List all users (role/status/search) |
| GET | /api/v1/admin/users/:id | User detail + recent trips |
| POST | /api/v1/admin/users/:id/suspend | Suspend/unsuspend user |
| POST | /api/v1/admin/users/:id/ban | Permanently ban user (SUSPENDED + audit + notification) |
| POST | /api/v1/admin/users/:id/unban | Lift ban (restore ACTIVE) |
| GET | /api/v1/admin/trips | All trips (admin view) |
| GET | /api/v1/admin/drivers/pending | Drivers awaiting approval |
| POST | /api/v1/admin/drivers/:id/approve | Approve/reject driver |
| POST | /api/v1/admin/drivers/:id/suspend | Suspend driver (TEMPORARY/PERMANENT) |
| POST | /api/v1/admin/drivers/:id/lift-suspension | Lift active suspension |
| GET | /api/v1/admin/drivers/suspended | List suspended drivers |
| GET | /api/v1/admin/drivers/:id/performance | Driver performance metrics |
| GET | /api/v1/admin/stats | Dashboard KPIs (basic) |
| GET | /api/v1/admin/analytics | Comprehensive KPI + breakdowns (24h/7d/30d) |
| GET | /api/v1/admin/audit-log | Paginated audit trail |
| GET | /api/v1/admin/wallet-topups | List top-up requests (status filter) |
| POST | /api/v1/admin/wallet-topups/:id/confirm | Confirm cash top-up → credit wallet |
| POST | /api/v1/admin/wallet-topups/:id/reject | Reject top-up (no balance change) |
| GET | /api/v1/admin/surge-zones | List all surge zones |
| POST | /api/v1/admin/surge-zones | Create surge zone |
| PATCH | /api/v1/admin/surge-zones/:id | Update surge zone |
| DELETE | /api/v1/admin/surge-zones/:id | Delete surge zone |

All endpoints require ADMIN role. Sensitive operations are audit-logged.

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

