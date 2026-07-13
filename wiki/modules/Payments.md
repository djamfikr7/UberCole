---
title: Payments
status: draft
last_updated: 2026-07-12
parent_module: Payments
---

# Payments

Cash, wallet, card (Stripe V2); billing/payout job queues.

---

## Overview

The Payments module cash, wallet, card (stripe v2); billing/payout job queues. It is owned by the Payments team.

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

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `Payment`.

**Payment** — linked to Trip (unique `tripId`). Fields: `method` (PaymentMethod), `status` (PaymentStatus: PENDING/PROCESSING/SUCCESS/FAILED/REFUNDED), `amount`, `currency`, `provider` (e.g. 'stripe'), `providerPaymentId`, `providerResponse` (JSON), `driverEarning`, `platformFee`, `failedReason`.

## API

REST endpoints (versioned `/api/v1/...`):

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/v1/payments/charge | Charge a completed trip (rider or system) |
| POST | /api/v1/payments/webhook | Stripe webhook handler (no auth, raw body) |
| GET | /api/v1/payments/:tripId | Get payment summary for a trip |
| POST | /api/v1/payments/:tripId/refund | Admin: refund a trip payment |

Errors follow [[../../APIStandards#error-format]].

## Implementation

**Service layer:** `apps/backend/src/services/payments.service.ts`
**Routes:** `apps/backend/src/routes/payment.routes.ts`
**Tests:** `apps/backend/src/services/payments.service.test.ts` (Vitest, 9 tests)

**Payment methods:**
- **CARD** — Stripe PaymentIntent (create + optional confirm). Webhook updates status to SUCCESS/FAILED.
- **CASH** — driver-collected. Payment record created as PENDING; driver confirms on app.
- **WALLET** — V1 stub (deduction from wallet balance not yet wired).

**Settlement:** Driver gets 75% of `fareFinal`, platform keeps 25%.

**Idempotency:** If a Payment already exists with status SUCCESS, `chargeTrip` returns `PAYMENT_ALREADY_PROCESSED`.

**Refunds:** `refundTrip` creates a Stripe refund if the original was a card charge. Sets Payment + Trip status to REFUNDED.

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

