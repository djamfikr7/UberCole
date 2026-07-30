---
title: Wallet
status: implemented
last_updated: 2026-07-29
parent_module: Wallet
---

# Wallet

Internal wallet balances + immutable ledger. Cash top-up requests reconciled by admin confirmation; driver earnings credited on settlement; driver withdrawal; T+7 hold.

---

## Overview

The Wallet module manages internal wallet balances and their ledger of transactions. Because the platform is cash-only (no online payments), wallet **top-ups are requests that an admin/agent confirms after receiving cash** — balance is never minted unconditionally. Driver earnings (75% of each fare) are credited to the driver wallet on settlement, and drivers may withdraw their balance. It is owned by the Wallet team.

References: [[../../Vision]] · [[../../TechStack]] · [[../../Architecture]] · []

## Requirements

- Functional: see [[../../FunctionalRequirements]]
- Non-functional: see [[../../NonFunctionalRequirements]]
- Performance: see [[../../PerformanceTargets]]

## Business Rules

Specific rules this module enforces:

- Top-ups create a `PENDING` request; balance is credited only on admin confirmation (`CONFIRMED`) — never on request
- Admins may reject a pending top-up (`REJECTED`) with a reason; rejection never changes the balance
- Top-up amount capped at $500 per request (CASH method only)
- Withdrawals are driver-only and require sufficient balance
- Every balance change writes an immutable `WalletTransaction` ledger row with `balanceAfter`
- Driver earnings are credited atomically with payment settlement (see [[CashPayments]])
- Sensitive operations write audit log entries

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

Prisma models: `apps/backend/prisma/schema.prisma` — relevant models: `Wallet`, `WalletTransaction`, `WalletTopUp`.

**Wallet** — one per user (`userId` unique). Fields: `balance` (Decimal), `currency`.

**WalletTransaction** — immutable ledger. Fields: `type` (TOP_UP / TRIP_PAYMENT / TRIP_EARNING / REFUND / WITHDRAWAL / BONUS), `amount`, `balanceAfter`, `description`, `tripId`, `reference`.

**WalletTopUp** — cash top-up request lifecycle. Fields: `amount`, `paymentMethod` (CASH), `status` (TopUpStatus: PENDING/CONFIRMED/REJECTED), `reference`, `note`, `confirmedBy`, `confirmedAt`, `rejectionReason`.

## API

REST endpoints (versioned `/api/v1/...`):

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/wallet | Any | Get my wallet (+ recent transactions) |
| POST | /api/v1/wallet/topup | Any | Request a cash top-up (creates PENDING request) |
| GET | /api/v1/wallet/topups | Any | List my top-up requests |
| POST | /api/v1/wallet/withdraw | Driver | Withdraw balance |
| GET | /api/v1/wallet/transactions | Any | Paginated transaction history |
| GET | /api/v1/admin/wallet-topups | Admin | List top-up requests (default PENDING) |
| POST | /api/v1/admin/wallet-topups/:id/confirm | Admin | Confirm cash received → credit wallet |
| POST | /api/v1/admin/wallet-topups/:id/reject | Admin | Reject a top-up request |

Errors follow [[../../APIStandards#error-format]].

## Frontend Clients

- **rider-mobile** — Wallet tab: balance, recent ledger transactions, and a cash top-up request form (creates a `PENDING` request; balance is credited only after admin confirmation). Lists the rider's top-up requests with status.
- **driver-mobile** — Earnings tab: wallet balance, earned-to-date (sum of `TRIP_EARNING` rows), transaction ledger, and a driver-only withdrawal form.
- **admin-web** — Wallet Top-Ups page (`/wallet-topups`): filterable list of top-up requests with confirm/reject actions; confirmation credits the rider wallet and writes a ledger row.

## State Machine

The `WalletTopUp` lifecycle is:

```
PENDING ──→ CONFIRMED   (admin confirms cash → balance credited)
   │
   └─────→ REJECTED     (admin rejects → no balance change)
```

Triggers: rider creates the request; admin confirms or rejects it.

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
- V2: Offline agent-network reconciliation dashboard for top-ups and driver cash payouts

## Related

- [[../../Architecture]]
- [[../../APIStandards]]
- [[../../Security]]

