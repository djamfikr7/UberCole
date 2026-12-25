# Epic 5: Payments & Ledger

**From PRD**: docs/prd/prd.md
**Epic ID**: E5
**Stories**: 6
**Status**: Draft
**Dependencies**: Epic 3 (Core Ride Flow)

---

## Epic Goal

Build secure payment processing and double-entry ledger system to handle ride fares, driver payouts, refunds, and disputes with PCI-DSS compliance.

---

## Epic Stories

### Story 5.1: Payment FSM Implementation

**User Story**: As the **payment service**, I want to **manage payment state transitions**, so that I can **ensure reliable payment processing**.

**Acceptance Criteria**:
- AC5.1: Define payment states (INITIATED, AUTHORIZED, CAPTURED, SETTLED, FAILED, REFUNDED)
- AC5.2: Define valid transitions between states
- AC5.3: Implement retry logic (3× on AUTHORIZED failure)
- AC5.4: Implement escalation after retries exhausted
- AC5.5: Log every state transition to PaymentHistory
- AC5.6: Emit events on state changes
- AC5.7: Support partial refunds
- AC5.8: Support full refunds

**Dev Notes**:
- FSM library: XState
- State transition audit trail
- Retry logic: Exponential backoff (1s, 2s, 4s)
- Escalation: Create support ticket after 3 failed retries
- Reference: From PRD (FR9: Payment Processing)

**Tech Stack**:
- XState v5
- TypeScript
- Stripe API

**States**:
```
INITIATED → AUTHORIZED → CAPTURED → SETTLED
              ↓           ↓          ↓
            FAILED      FAILED     REFUNDED
              ↓
           RETRY (×3) → ESCALATE
```

**Tasks**:
- [ ] Define XState machine configuration
- [ ] Implement state transition logging
- [ ] Add validation for transitions
- [ ] Implement retry logic with exponential backoff
- [ ] Implement escalation to support
- [ ] Add partial refund support
- [ ] Add full refund support
- [ ] Add state change events
- [ ] Add unit tests for FSM
- [ ] Add integration tests

**Files to Create**:
- services/payment-service/src/services/paymentFSM.service.ts
- services/payment-service/src/types/payment.types.ts

---

### Story 5.2: Stripe Integration

**User Story**: As the **payment service**, I want to **integrate with Stripe**, so that I can **process credit card payments**.

**Acceptance Criteria**:
- AC5.9: Initialize Stripe client with API key from Secrets Manager
- AC5.10: Implement payment authorization (hold funds)
- AC5.11: Implement payment capture (release funds)
- AC5.12: Implement payment refund (full and partial)
- AC5.13: Handle Stripe webhooks (payment_intent.succeeded, payment_intent.failed)
- AC5.14: Validate webhook signatures
- AC5.15: Store Stripe payment intent ID in Payment record
- AC5.16: Handle Stripe errors gracefully

**Dev Notes**:
- Stripe API version: Latest stable
- Webhook endpoint: POST /webhooks/stripe
- Webhook signature verification: Stripe SDK built-in
- Error handling: Map Stripe errors to internal error codes
- Reference: From Architecture Document (Service 7: Payment Service)

**Tech Stack**:
- Stripe SDK (Node.js)
- Express.js + TypeScript
- AWS Secrets Manager (API keys)

**APIs**:
- Internal: `authorizePayment(rideId, amount, paymentMethodId)`
- Internal: `capturePayment(paymentIntentId)`
- Internal: `refundPayment(paymentIntentId, amount)`
- External: `POST /webhooks/stripe`

**Stripe Webhooks**:
- `payment_intent.succeeded` → Capture payment
- `payment_intent.payment_failed` → Retry or escalate
- `charge.refunded` → Update ledger

**Tasks**:
- [ ] Initialize Stripe client
- [ ] Implement payment authorization
- [ ] Implement payment capture
- [ ] Implement payment refund
- [ ] Implement webhook endpoint
- [ ] Add webhook signature verification
- [ ] Add error handling and mapping
- [ ] Add unit tests
- [ ] Add integration tests with Stripe test mode

**Files to Create**:
- services/payment-service/src/services/stripe.service.ts
- services/payment-service/src/routes/webhooks.routes.ts

---

### Story 5.3: Double-Entry Ledger

**User Story**: As the **payment service**, I want to **maintain a double-entry ledger**, so that I can **ensure auditability and zero-sum integrity**.

**Acceptance Criteria**:
- AC5.17: Define ledger accounts (Rider Wallet, Platform Clearing, Driver Wallet)
- AC5.18: Implement debit operation
- AC5.19: Implement credit operation
- AC5.20: Enforce zero-sum constraint (debits = credits)
- AC5.21: Log every ledger entry with timestamp
- AC5.22: Support ledger reconciliation
- AC5.23: Query ledger entries by account
- AC5.24: Query ledger entries by date range

**Dev Notes**:
- Ledger structure:
  ```
  LedgerEntry {
    id: uuid,
    accountId: string,
    debit: decimal,
    credit: decimal,
    balance: decimal,
    referenceId: string,  // rideId, paymentId
    referenceType: string, // 'ride', 'payout', 'refund'
    createdAt: timestamp
  }
  ```
- Zero-sum validation: Sum(debits) = Sum(credits) per transaction
- Reference: From Architecture Document (Service 7: Payment Service)

**Tech Stack**:
- Prisma ORM
- PostgreSQL
- TypeScript

**Ledger Accounts**:
- `rider_wallet:{userId}` - Passenger funds
- `platform_clearing` - Platform holding account
- `driver_wallet:{driverId}` - Driver earnings

**APIs**:
- Internal: `debitAccount(accountId, amount, reference)`
- Internal: `creditAccount(accountId, amount, reference)`
- `GET /api/v1/ledger/account/{accountId}`
- `GET /api/v1/ledger/entries?start=&end=`

**Tasks**:
- [ ] Define LedgerEntry Prisma model
- [ ] Implement debit operation
- [ ] Implement credit operation
- [ ] Add zero-sum validation
- [ ] Implement ledger query endpoints
- [ ] Add reconciliation logic
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/payment-service/src/services/ledger.service.ts
- infrastructure/prisma/schema.prisma (add LedgerEntry model)

---

### Story 5.4: Driver Payouts

**User Story**: As a **driver**, I want to **receive my earnings**, so that I can **get paid for completed rides**.

**Acceptance Criteria**:
- AC5.25: Calculate driver payout (70% of fare)
- AC5.26: Payout schedule: Weekly (every Monday)
- AC5.27: Minimum payout threshold: $10.00
- AC5.28: Support instant payout (with 2% fee)
- AC5.29: Payout via Stripe Connect
- AC5.30: Payout history query
- AC5.31: Payout status tracking (PENDING, PROCESSING, COMPLETED, FAILED)

**Dev Notes**:
- Payout calculation: fare * 0.70 (platform keeps 30%)
- Weekly payout: Cron job runs Monday 00:00 UTC
- Instant payout: On-demand via driver app, 2% fee
- Stripe Connect: Express accounts for drivers
- Reference: From Architecture Document (Service 7: Payment Service)

**Tech Stack**:
- Stripe Connect
- Node-cron (scheduled jobs)
- Prisma ORM

**APIs**:
- `POST /api/v1/drivers/{driverId}/payout` (instant)
- `GET /api/v1/drivers/{driverId}/payouts`
- Internal: `calculatePayout(rideId)`
- Internal: `processWeeklyPayouts()`

**Payout Flow**:
1. Calculate eligible earnings (completed rides, not yet paid)
2. Check minimum threshold
3. Create Stripe payout
4. Update payout status
5. Notify driver via email/push

**Tasks**:
- [ ] Implement payout calculation
- [ ] Implement weekly payout cron job
- [ ] Implement instant payout endpoint
- [ ] Add payout status tracking
- [ ] Add payout history query
- [ ] Add minimum threshold validation
- [ ] Add Stripe Connect integration
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/payment-service/src/services/payout.service.ts
- services/payment-service/src/routes/payout.routes.ts

---

### Story 5.5: Refund Handling

**User Story**: As a **passenger**, I want to **request a refund**, so that I can **get my money back for cancelled rides**.

**Acceptance Criteria**:
- AC5.32: Refund endpoint (POST /payments/{id}/refund)
- AC5.33: Full refund if cancelled before driver assigned
- AC5.34: Partial refund if cancelled after driver assigned (driver compensation)
- AC5.35: Refund reason required
- AC5.36: Refund status tracking (PENDING, APPROVED, REJECTED, PROCESSED)
- AC5.37: Admin approval for partial refunds
- AC5.38: Refund notification to passenger

**Dev Notes**:
- Refund rules:
  - Before driver assigned: 100% refund
  - After driver assigned: Partial (driver gets paid for time/distance)
- Admin approval: Required for partial refunds
- Refund processing: Stripe API
- Ledger update: Credit rider wallet, debit platform clearing
- Reference: From PRD (FR9: Payment Processing)

**Tech Stack**:
- Stripe API
- Prisma ORM
- Express.js + TypeScript

**APIs**:
- `POST /api/v1/payments/{id}/refund`
- `PUT /api/v1/payments/{id}/refund/approve` (admin)
- `PUT /api/v1/payments/{id}/refund/reject` (admin)
- `GET /api/v1/payments/{id}/refunds`

**Events Produced**:
- `REFUND_REQUESTED`
- `REFUND_APPROVED`
- `REFUND_REJECTED`
- `REFUND_PROCESSED`

**Tasks**:
- [ ] Implement refund request endpoint
- [ ] Add refund validation (timing, amount)
- [ ] Implement admin approval workflow
- [ ] Add refund status tracking
- [ ] Add refund notifications
- [ ] Update ledger on refund
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/payment-service/src/services/refund.service.ts
- services/payment-service/src/routes/refund.routes.ts

---

### Story 5.6: Dispute Management

**User Story**: As a **user**, I want to **dispute a charge**, so that I can **resolve billing issues**.

**Acceptance Criteria**:
- AC5.39: Dispute creation endpoint (POST /payments/{id}/dispute)
- AC5.40: Dispute types: incorrect amount, double charge, service not received
- AC5.41: Upload evidence (screenshots, receipts)
- AC5.42: Dispute FSM (OPEN → IN_REVIEW → RESOLVED → CLOSED)
- AC5.43: Admin review and resolution
- AC5.44: Automatic refund if dispute approved
- AC5.45: Dispute history query

**Dev Notes**:
- Dispute evidence: S3 storage (encrypted)
- Dispute resolution: Admin dashboard
- Automatic refund: Triggered on RESOLVED status
- Stripe disputes: Sync with Stripe dispute API
- Reference: From Architecture Document (Service 7: Payment Service)

**Tech Stack**:
- Prisma ORM
- AWS S3 (evidence storage)
- Stripe API (dispute sync)

**APIs**:
- `POST /api/v1/payments/{id}/dispute`
- `PUT /api/v1/disputes/{id}/resolve` (admin)
- `GET /api/v1/disputes/{id}`
- `GET /api/v1/disputes?status=`

**Events Produced**:
- `DISPUTE_CREATED`
- `DISPUTE_RESOLVED`

**Tasks**:
- [ ] Implement dispute creation endpoint
- [ ] Add evidence upload to S3
- [ ] Implement dispute FSM
- [ ] Add admin review workflow
- [ ] Add automatic refund on resolution
- [ ] Add dispute history query
- [ ] Add Stripe dispute sync
- [ ] Add unit tests
- [ ] Add integration tests

**Files to Create**:
- services/payment-service/src/services/dispute.service.ts
- services/payment-service/src/routes/dispute.routes.ts

---

## Epic Completion Criteria

- [ ] All 6 stories completed
- [ ] All acceptance criteria met
- [ ] Unit tests pass (70%+ coverage)
- [ ] Integration tests pass
- [ ] PCI-DSS compliance validated
- [ ] Events flowing to Kafka

---

## Epic Dependencies

**Depends On**: Epic 3 (Core Ride Flow) ✅

**Blocks**:
- Epic 6 (Admin Dashboard) - needs payment data

---

## Epic Effort Estimate

**Total Effort**: 4-5 weeks
**Team Size**: 2-3 developers (1 backend, 1 QA)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| Stripe API downtime | Multi-PSP support (future), graceful degradation |
| Payment failures | Retry logic, escalation to support |
| Ledger inconsistencies | Zero-sum validation, daily reconciliation |
| Fraudulent refunds | Admin approval, evidence review |
| Payout calculation errors | Automated testing, manual review |

---

**Status**: Draft - Ready for Story Creation
