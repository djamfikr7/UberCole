---
title: Pricing
status: implemented
last_updated: 2026-07-28
parent_module: Pricing
---

# Pricing

Fare calculation, vehicle class tiers, surge, promo application.

---

## Overview

The Pricing module fare calculation, vehicle class tiers, surge, promo application. It is owned by the Pricing team.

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

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `PricingRule`, `SurgeZone`, `Promotion`, `UsedPromotion`.

## API

REST endpoints (versioned `/api/v1/...`):

|| Method | Path | Description |
|--------|------|-------------|
| POST | /api/v1/pricing/estimate | Fare estimate for a trip |
| GET | /api/v1/pricing/rules | List pricing rules (admin) |
| POST | /api/v1/pricing/rules | Create pricing rule (admin) |
| GET | /api/v1/pricing/surge-zones | List active surge zones |
| POST | /api/v1/pricing/promo/validate | Validate a promo code |

## Implementation

**Service layer:** `apps/backend/src/services/pricing.service.ts`
**Surge service:** `apps/backend/src/services/surge.service.ts` (dynamic supply/demand)
**Routes:** `apps/backend/src/routes/pricing.routes.ts`
**Tests:** `apps/backend/src/services/pricing.service.test.ts` (Vitest, 13 tests)

**Fare formula (per wiki/BusinessRules.md):**
```
Fare = (Base + DistanceKm × DistanceRate + TimeMin × TimeRate + BookingFee + NightSurcharge)
       × max(zoneSurge, dynamicSurge)
       × (1 - PromoDiscount)
```
Clamped to `minFare` AFTER surge + promo (industry standard).

**Features implemented:**
- Haversine distance between coordinates
- Duration estimate at 30 km/h average urban speed
- Per-vehicle-type pricing rules (baseFare, perKmRate, perMinRate, bookingFee, minFare)
- Night surcharge window (22:00–05:00 default, configurable per rule)
- **Zone-based surge:** bounding-box check against active `SurgeZone` GeoJSON polygons; capped at `maxSurgeMultiplier`
- **Dynamic supply/demand surge (V1):** Redis GEO sets — demand (`surge:demand`) counted via `registerDemand`/`removeDemand` in trip lifecycle; supply from `drivers:locations`. Formula: `1 + max(0, ratio-1) * 0.5`, clamped [1.0, 2.5]. Final surge = `max(zoneSurge, dynamicSurge)`.
- **Surge disabled for new users** (first 3 trips, per BusinessRules.md)
- Promo validation: PERCENTAGE (capped at maxDiscount), FIXED, FREE_RIDE (capped $10); per-user limit + global cap enforced
- Full fare breakdown (base fare, distance, time, booking fee, night surcharge, surge, promo, min fare floor)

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

