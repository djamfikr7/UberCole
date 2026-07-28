---
title: Cash Payments
status: implemented
last_updated: 2026-07-25
parent_module: Payments
---

# Cash Payments

Cash-on-delivery payment system with driver confirmation workflow and automated settlement.

---

## Overview

The Cash Payments module implements a cash-on-delivery model where riders pay drivers directly upon trip completion. The system tracks payments as PENDING until the driver confirms cash receipt, then automatically settles earnings (75% driver / 25% platform) into the driver's wallet.

**Stripe has been fully removed** — no external payment gateway is used. All payments are cash or internal wallet.

References: [[../../Architecture]] · [[../../BusinessRules]] · [[Payments]] · [[Wallet]]

## Payment Methods

| Method | Flow | Settlement |
|--------|------|-----------|
| **CASH** | Rider pays driver physically → Driver confirms in app → Wallet credited | On confirmation |
| **WALLET** | Rider wallet deducted immediately → Driver wallet credited immediately | Instant |

## Business Rules

- Driver earning = **75%** of `fareFinal`
- Platform fee = **25%** of `fareFinal`
- Cash payments remain `PENDING` until driver explicitly confirms receipt
- Late confirmations (>24h after trip completion) are tracked for performance scoring
- 5+ unconfirmed payments triggers automatic suspension review
- Wallet payments require sufficient rider balance (rejected otherwise)
- Refunds reverse both rider charge and driver earning atomically
- Payment creation is idempotent (duplicate charges rejected)

## Architecture

```
apps/backend/src/
  services/
    payments.service.ts          # Core payment logic (charge, confirm, refund, settle)
    driver-suspension.service.ts # Suspension evaluation + escalation
  routes/
    payment.routes.ts            # REST endpoints for payments
    driver.routes.ts             # Driver-facing payment/performance endpoints
    admin.routes.ts              # Admin suspension management
    wallet.routes.ts             # Wallet balance + withdrawal
```

## Database Models

### Payment

```prisma
model Payment {
  id            String        @id @default(cuid())
  tripId        String        @unique
  method        PaymentMethod  // CASH | WALLET
  status        PaymentStatus  // PENDING | PROCESSING | SUCCESS | FAILED | REFUNDED
  amount        Decimal       @db.Decimal(12, 2)
  currency      String        @default("USD")
  confirmedAt   DateTime?     // when driver confirmed cash
  confirmedBy   String?       // driverProfileId
  driverEarning Decimal?      @db.Decimal(12, 2)
  platformFee   Decimal?      @db.Decimal(12, 2)
  settledAt     DateTime?     // when driver wallet was credited
  failedReason  String?
}
```

### PaymentMethod Enum

```prisma
enum PaymentMethod {
  CASH
  WALLET
}
```

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/payments/charge` | Rider/Driver | Create payment for completed trip |
| POST | `/api/v1/payments/:tripId/confirm` | Driver | Confirm cash received |
| GET | `/api/v1/payments/pending` | Driver | List unconfirmed cash payments |
| GET | `/api/v1/payments/:tripId` | Any | Payment summary |
| POST | `/api/v1/payments/:tripId/refund` | Admin | Refund a payment |

## Payment Lifecycle

```
Trip COMPLETED
     │
     ├── CASH ──→ Payment PENDING ──→ Driver confirms ──→ SUCCESS ──→ Wallet credited
     │                                    │
     │                                    └── >24h late → flagged for performance
     │
     └── WALLET ──→ Rider deducted ──→ SUCCESS ──→ Driver wallet credited (instant)
```

## Sequence Diagram — Cash Payment

```mermaid
sequenceDiagram
    participant R as Rider
    participant API as Backend
    participant D as Driver
    participant W as Wallet

    R->>API: Trip completes (driver action)
    API->>API: chargeTrip() → Payment PENDING
    API-->>R: paymentStatus: PENDING
    API-->>D: requiresConfirmation: true
    D->>API: POST /payments/:tripId/confirm
    API->>API: confirmCashPayment()
    API->>W: Credit driver 75%
    API->>API: Track late confirmation if >24h
    API-->>D: confirmed, driverEarning: $X
```

## Error Cases

| Error Code | When | HTTP Status |
|-----------|------|-------------|
| `PAYMENT_ALREADY_PROCESSED` | Duplicate charge attempt | 422 |
| `TRIP_NOT_COMPLETED` | Trip not in COMPLETED state | 422 |
| `INSUFFICIENT_WALLET_BALANCE` | Wallet payment with low balance | 422 |
| `PAYMENT_NOT_FOUND` | No payment for trip | 404 |
| `ALREADY_CONFIRMED` | Cash already confirmed | 409 |
| `NOT_ASSIGNED_DRIVER` | Wrong driver confirming | 403 |
| `INVALID_PAYMENT_METHOD` | Non-CASH/WALLET method | 422 |

## Settlement Logic

```typescript
// 75/25 split
driverEarning = round(fareFinal * 0.75, 2)
platformFee   = round(fareFinal * 0.25, 2)
```

Settlement occurs:
- **CASH**: When driver confirms payment (`confirmCashPayment()`)
- **WALLET**: Immediately on charge (`chargeTrip()`)

## Testing

- Unit: `payments.service.test.ts` — settlement math, cash flow, idempotency, wallet rejection
- E2E: `tests/e2e/run-e2e.ts` — Scenario 1 (Full Ride Cycle) validates end-to-end cash payment

## Related

- [[Drivers]] — suspension triggered by unconfirmed payments
- [[Wallet]] — driver earning accumulation and withdrawal
- [[Trips]] — trip completion triggers payment creation
- [[../../BusinessRules]] — platform fee policy
