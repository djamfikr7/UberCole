---
title: Payments
status: implemented
last_updated: 2026-08-25
parent_module: Payments
---

# Payments

Cash-on-delivery + internal wallet. Driver-collected cash with atomic 75/25 settlement. No external payment gateway.

---

## Overview

The Payments module handles cash-on-delivery and internal-wallet payments. Riders pay drivers in cash on trip completion (the driver confirms receipt in-app), or pay instantly from their wallet. Settlement splits the fare 75% to the driver / 25% to the platform. No external payment gateway is used — Stripe was permanently removed (see [[../../DecisionLog]] ADR-0013). It is owned by the Payments team.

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

**Payment** — linked to Trip (unique `tripId`). Fields: `method` (PaymentMethod: CASH/WALLET), `status` (PaymentStatus: PENDING/PROCESSING/SUCCESS/FAILED/REFUNDED), `amount`, `currency`, `confirmedAt`, `confirmedBy` (driver profile id that confirmed the cash), `driverEarning`, `platformFee`, `settledAt` (when the driver wallet was credited), `failedReason`. There are **no external-provider fields** — no gateway is used.

## API

REST endpoints (versioned `/api/v1/...`):

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/v1/payments/charge | Create a payment record for a completed trip (auto-triggered on completion) |
| POST | /api/v1/payments/:tripId/confirm | Driver confirms cash received (PENDING → SUCCESS, credits driver wallet) |
| GET | /api/v1/payments/pending | Driver's unconfirmed cash payments |
| GET | /api/v1/payments/:tripId | Get payment summary for a trip |
| POST | /api/v1/payments/:tripId/refund | Admin: refund a trip payment |

Errors follow [[../../APIStandards#error-format]].

## Implementation

**Service layer:** `apps/backend/src/services/payments.service.ts`
**Routes:** `apps/backend/src/routes/payment.routes.ts`
**Tests:** `apps/backend/src/services/payments.service.test.ts` (Vitest, 11 tests)

**Payment methods:**
- **CASH** — driver-collected. On trip completion the payment is created as PENDING and the driver's `unconfirmedPayments` counter increments. The driver confirms receipt via `POST /payments/:tripId/confirm`, which atomically transitions PENDING → SUCCESS, credits the driver wallet (75%), and decrements `unconfirmedPayments`. Confirmations later than 24h after completion are flagged as late for performance scoring.
- **WALLET** — deducted from the rider's wallet balance immediately on completion (requires sufficient balance) → SUCCESS, and the driver wallet is credited instantly.

**Unconfirmed payment tracking (2026-08-25):**
- `UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD = 15` (raised from 5 on 2026-08-25)
- Threshold defined in `apps/backend/src/services/payments.service.ts`
- When driver accumulates 15+ unconfirmed cash payments, automatic suspension review is triggered
- Threshold raised to accommodate high-volume cash testing and real-world payment workflows where drivers may complete many trips before confirming receipts

**Settlement:** Driver gets 75% of `fareFinal`, platform keeps 25% (`calculateSettlement`).

**Idempotency:** If a Payment already exists with status SUCCESS, `chargeTrip` returns `PAYMENT_ALREADY_PROCESSED`.

**Refunds:** `refundTrip` sets Payment + Trip status to REFUNDED. For WALLET it credits the rider back; for CASH the physical cash return is handled offline. Any already-settled driver earning is reversed from the driver wallet.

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
- V2: Offline agent-network reconciliation for wallet top-ups and driver cash payouts

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]

