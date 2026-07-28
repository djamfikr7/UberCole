---
title: Promotions
status: implemented
last_updated: 2026-07-28
parent_module: Promotions
---

# Promotions

Code-based discount system; activation + redemption.

---

## Overview

The Promotions module code-based discount system; activation + redemption. It is owned by the Promotions team.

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

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `Promotion`, `UsedPromotion`.

**Promotion** — code definitions (type: PERCENTAGE/FIXED/FREE_RIDE, value, maxDiscount, maxUses, perUserLimit, validFrom/To, applicableVehicleTypes, minTripFare, isActive, cityId).

**UsedPromotion** — per-user redemption record, unique constraint on `(promotionId, userId)`. Links to Trip via `tripId`.

## API

REST endpoints (versioned `/api/v1/...`):

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/v1/promotions/validate | Rider: validate promo before trip (pre-lock) |
| GET | /api/v1/promotions/lookup/:code | Public: check if code exists + is active |
| GET | /api/v1/promotions | Admin: list all promos |
| POST | /api/v1/promotions | Admin: create promo |
| PATCH | /api/v1/promotions/:id | Admin: update |
| DELETE | /api/v1/promotions/:id | Admin: soft-delete (isActive=false) |
| POST | /api/v1/pricing/promo/validate | Fare estimate + promo validation combo |

Errors follow [[../../APIStandards#error-format]].

## Implementation

**Service layer:** `apps/backend/src/services/promotions.service.ts`
**Routes:** `apps/backend/src/routes/promotion.routes.ts`
**Trip integration:** `apps/backend/src/routes/trip.routes.ts` (POST /trips accepts `promoCode`, validates, locks atomically via `$transaction`)

**Business rules enforced (per wiki/BusinessRules.md):**
- One promo per trip
- Promo is LOCKED ONCE VALIDATED (not after trip completion) — `UsedPromotion` record created atomically with `Trip` in a `$transaction`
- PERCENTAGE: X% off, capped at `maxDiscount`
- FIXED: flat $$ off, capped at trip fare
- FREE_RIDE: capped at $10
- Max uses per user + global enforced
- Vehicle type eligibility check
- Min trip fare check
- First-trip FREE_RIDE conflict (can't stack)
- Global `usesCount` incremented atomically on lock

## State Machine

Promo lifecycle (application-level, not DB state machine):

```
INACTIVE → ACTIVE → LOCKED (UsedPromotion created) → REDEEMED (trip completed)
                ↓
            EXPIRED (validTo passed) / ARCHIVED (admin soft-delete)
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

## Referral System (V1)

**Service:** `apps/backend/src/services/referral.service.ts`
**Schema:** `User.referralCode` (String?, unique) + `RiderProfile.referredBy` (String?)
**Migration:** `20260728_add_referral_fields`

**Flow:**
1. Every user gets a unique 8-char referral code on registration (`ensureReferralCode`, idempotent).
2. New user can provide a referral code during registration or later via `POST /auth/apply-referral`.
3. Referral validation: referrer must exist, be ACTIVE, and not be self.
4. On success:
   - New user gets a `FREE_RIDE` promo ($3 off, 30-day expiry, single-use).
   - Referrer gets a `FIXED` promo ($5 off, 60-day expiry, single-use).
   - `RiderProfile.referredBy` records the referrer.
5. A user can only apply one referral code (409 if already referred).

**Endpoints:**
| Method | Path | Description |
|--------|------|-------------|
| GET | /api/v1/auth/me | Returns `user.referralCode` (authenticated) |
| POST | /api/v1/auth/apply-referral | Apply referral code post-registration |

**Config (env):**
- `REFERRED_USER_REWARD` — reward value for new user (default: $3)
- `REFERRER_REWARD` — reward value for referrer (default: $5)

## Future Improvements

- V2: Multi-region
- V2: Real-time analytics on events
- V2: Integration with regional payment gateways

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]

