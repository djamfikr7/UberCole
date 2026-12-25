---
phase: 02-payment-service-implementation
plan: 01
type: execute
wave: N/A (multi-wave plan)
depends_on: []
files_modified: []
autonomous: false
requirements:
  - PAY-01
  - PAY-02
  - PAY-03
  - PAY-04
  - PAY-05
  - PAY-06
user_setup:
  - service: stripe
    why: "Payment processing and driver payouts"
    env_vars:
      - name: STRIPE_SECRET_KEY
        source: "Stripe Dashboard -> Developers -> API keys -> Secret key"
      - name: STRIPE_PUBLISHABLE_KEY
        source: "Stripe Dashboard -> Developers -> API keys -> Publishable key"
      - name: STRIPE_WEBHOOK_SECRET
        source: "Stripe Dashboard -> Developers -> Webhooks -> Signing secret"
      - name: STRIPE_CONNECT_CLIENT_ID
        source: "Stripe Dashboard -> Connect -> Settings -> Client ID"
    dashboard_config:
      - task: "Create webhook endpoint"
        location: "Stripe Dashboard -> Developers -> Webhooks -> Add endpoint"
        value: "https://api.ridex.com/api/v1/payments/webhook"

must_haves:
  truths:
    - "Rider can add/remove/list payment methods (cards)"
    - "Rider can pay for rides using card or wallet"
    - "Rider can top up wallet balance"
    - "Driver can request payout of earnings"
    - "Webhook events update payment status in real-time"
    - "Transaction history is queryable with pagination"
  artifacts:
    - path: "services/payment-service/src/index.ts"
      provides: "Express server entry point"
      min_lines: 50
    - path: "services/payment-service/src/routes/payment.routes.ts"
      provides: "Payment method CRUD endpoints"
      exports: ["router"]
    - path: "services/payment-service/src/routes/wallet.routes.ts"
      provides: "Wallet and transaction endpoints"
      exports: ["router"]
    - path: "services/payment-service/src/routes/payout.routes.ts"
      provides: "Driver payout endpoints"
      exports: ["router"]
    - path: "services/payment-service/src/routes/webhook.routes.ts"
      provides: "Stripe webhook handler"
      exports: ["router"]
    - path: "services/payment-service/src/services/payment.service.ts"
      provides: "Payment intent and method logic"
      exports: ["PaymentService"]
    - path: "services/payment-service/src/services/wallet.service.ts"
      provides: "Wallet balance and transaction logic"
      exports: ["WalletService"]
    - path: "services/payment-service/src/services/payout.service.ts"
      provides: "Driver payout processing"
      exports: ["PayoutService"]
    - path: "services/payment-service/src/services/webhook.service.ts"
      provides: "Stripe webhook event processing"
      exports: ["WebhookService"]
    - path: "services/payment-service/src/config/stripe.config.ts"
      provides: "Stripe client initialization"
      exports: ["stripe"]
    - path: "services/payment-service/tests/payment.test.ts"
      provides: "Payment endpoint integration tests"
    - path: "services/payment-service/tests/wallet.test.ts"
      provides: "Wallet endpoint integration tests"
    - path: "services/payment-service/tests/webhook.test.ts"
      provides: "Webhook processing tests"
  key_links:
    - from: "services/payment-service/src/routes/payment.routes.ts"
      to: "Stripe API"
      via: "stripe SDK paymentIntents.create"
      pattern: "stripe\\.paymentIntents\\."
    - from: "services/payment-service/src/routes/webhook.routes.ts"
      to: "services/payment-service/src/services/webhook.service.ts"
      via: "signature verification + event processing"
      pattern: "verifySignature|processWebhookEvent"
    - from: "services/payment-service/src/services/wallet.service.ts"
      to: "@ridex/database Prisma"
      via: "Prisma transaction for balance updates"
      pattern: "prisma\\.$transaction"
    - from: "services/payment-service/src/services/payment.service.ts"
      to: "@ridex/kafka-client"
      via: "Kafka publish for payment events"
      pattern: "kafkaClient\\.publish\\(KAFKA_TOPICS\\.PAYMENT"

---

# Payment Service Implementation Plan

## Goal
Implement a complete payment processing service with Stripe integration, wallet management, and driver payout functionality for the RideX platform.

## Success Criteria
- [ ] Rider can add, list, and remove payment methods (credit/debit cards)
- [ ] Payment intents are created and confirmed for ride payments
- [ ] Wallet system supports balance top-up via Stripe
- [ ] Drivers can request payouts via Stripe Connect
- [ ] Webhook events are securely processed and update payment status
- [ ] Transaction history is queryable with pagination and filters
- [ ] All payment events are published to Kafka
- [ ] Test suite passes with >80% coverage

## Context

### From Requirements (ROADMAP.md Phase 2)
- **PAY-01:** Payment methods CRUD (card add/remove/list)
- **PAY-02:** Stripe payment intent creation and confirmation
- **PAY-03:** Wallet system with top-up functionality
- **PAY-04:** Driver payout processing
- **PAY-05:** Webhook handling for Stripe events
- **PAY-06:** Transaction history

### From Research (02-RESEARCH.md)
- **Standard Stack:** Stripe 20.4.1, Express 4.18.2, Prisma 5.8.0, KafkaJS
- **Key Patterns:** PaymentIntents API (not Charges), Stripe Connect Express for payouts
- **Critical Security:** Webhook signature verification, idempotency keys, never store card data
- **Common Pitfalls:** Race conditions in wallet updates, webhook replay attacks, missing idempotency

### Existing Types (shared-types)
```typescript
export type PaymentMethod = 'CARD' | 'CASH' | 'WALLET';
export type PaymentStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';

export interface Payment {
  id: string;
  rideId: string;
  riderId: string;
  driverId?: string | null;
  amount: number;
  baseFare: number;
  surgeAmount: number;
  tipAmount: number;
  tollAmount: number;
  discountAmount: number;
  platformCommission: number;
  driverEarning: number;
  currency: string;
  paymentMethod: PaymentMethod;
  stripePaymentIntentId?: string | null;
  stripeChargeId?: string | null;
  status: PaymentStatus;
  refundAmount?: number | null;
  refundReason?: string | null;
  createdAt: Date;
  completedAt?: Date | null;
}
```

### Existing Prisma Models
- `Payment` - Already defined with all required fields
- `DriverPayout` - Already defined for driver payouts
- `PromoCode` - Already defined for discounts
- `Driver.walletBalance` - Decimal field for driver earnings

### Kafka Topics (from @ridex/kafka-client)
- `PAYMENT_CHARGE_INITIATED` - Payment started
- `PAYMENT_CHARGE_COMPLETED` - Payment successful
- `PAYMENT_CHARGE_FAILED` - Payment failed
- `PAYMENT_PAYOUT_REQUESTED` - Payout requested
- `PAYMENT_PAYOUT_COMPLETED` - Payout completed

---

## Architecture Decisions

### 1. Stripe Integration Strategy
- **PaymentIntents API** (not Charges API) - Required for 3D Secure and SCA compliance
- **Stripe Connect Express** for driver payouts - Handles KYC, compliance, global payouts
- **Idempotency keys** using `payment_{rideId}` format - Prevents duplicate charges

### 2. Wallet Architecture
- **Internal balance system** using `Driver.walletBalance` field
- **Prisma transactions** with optimistic locking for concurrent updates
- **Top-up via Stripe** - Customer pays, wallet balance increases
- **Min top-up:** $5.00 | **Max balance:** $1000.00

### 3. Webhook Processing
- **Synchronous acknowledgment** (200 OK immediately)
- **Async processing** for complex operations
- **Signature verification** using Stripe's webhook secret
- **Event deduplication** by tracking processed event IDs

### 4. Service Port
- **8007** (per architecture spec in MEMORY.md)

---

## Wave Structure

### Wave 0: Foundation (Parallel)
**Goal:** Set up service skeleton, test framework, and configuration

| Task | File | Test | Effort |
|------|------|------|--------|
| 0.1 Test Framework | jest.config.js, tests/*.test.ts | `npm test` passes | S |
| 0.2 Service Skeleton | src/index.ts, package.json | Health check returns 200 | S |
| 0.3 Stripe Config | src/config/stripe.config.ts | Stripe client initializes | S |
| 0.4 Types & Utils | src/types/, src/utils/ | Types compile | S |

### Wave 1: Payment Methods (Sequential after Wave 0)
**Goal:** Implement payment method CRUD (PAY-01)

| Task | File | Test | Effort |
|------|------|------|--------|
| 1.1 Payment Service Core | src/services/payment.service.ts | Unit tests pass | M |
| 1.2 Payment Routes | src/routes/payment.routes.ts | Integration tests pass | M |
| 1.3 Stripe Customer Integration | src/services/stripe-customer.service.ts | Customer created | M |

### Wave 2: Payment Intents & Wallet (Sequential after Wave 1)
**Goal:** Implement payment intent creation and wallet system (PAY-02, PAY-03)

| Task | File | Test | Effort |
|------|------|------|--------|
| 2.1 Payment Intent Service | src/services/payment.service.ts | Intent creates/confirm | M |
| 2.2 Wallet Service | src/services/wallet.service.ts | Balance updates correctly | M |
| 2.3 Wallet Routes | src/routes/wallet.routes.ts | Top-up works | M |
| 2.4 Transaction Model Extension | Add RiderWallet, WalletTransaction models | Migrations run | S |

### Wave 3: Driver Payouts (Sequential after Wave 2)
**Goal:** Implement driver payout processing (PAY-04)

| Task | File | Test | Effort |
|------|------|------|--------|
| 3.1 Stripe Connect Service | src/services/stripe-connect.service.ts | Account creates | M |
| 3.2 Payout Service | src/services/payout.service.ts | Payout initiates | M |
| 3.3 Payout Routes | src/routes/payout.routes.ts | Driver can request | M |

### Wave 4: Webhooks & Integration (Sequential after Wave 3)
**Goal:** Implement webhook handling and Kafka integration (PAY-05, PAY-06)

| Task | File | Test | Effort |
|------|------|------|--------|
| 4.1 Webhook Middleware | src/middleware/webhook.middleware.ts | Signature verified | S |
| 4.2 Webhook Service | src/services/webhook.service.ts | Events processed | M |
| 4.3 Webhook Routes | src/routes/webhook.routes.ts | Webhook receives | S |
| 4.4 Kafka Integration | src/services/kafka.service.ts | Events published | M |
| 4.5 Transaction History | src/services/transaction.service.ts | History queryable | S |

---

## Task Breakdown

### Wave 0: Foundation

#### Task 0.1: Test Framework Setup
- **File:** `services/payment-service/jest.config.js`, `services/payment-service/tests/setup.ts`
- **Goal:** Jest configured with test utilities for payment service
- **Action:**
  1. Create `jest.config.js` with TypeScript support, coverage thresholds (80%)
  2. Create `tests/setup.ts` with test database connection mock
  3. Create `tests/helpers/stripe-mock.ts` for Stripe API mocking
  4. Create placeholder test files: `payment.test.ts`, `wallet.test.ts`, `payout.test.ts`, `webhook.test.ts`
- **Test:** `npm test` runs and passes empty test suites
- **Effort:** S
- **Wave:** 0

#### Task 0.2: Service Skeleton
- **File:** `services/payment-service/src/index.ts`, `services/payment-service/package.json`, `services/payment-service/tsconfig.json`
- **Goal:** Express server running on port 8007 with health endpoint
- **Action:**
  1. Create `package.json` with dependencies (stripe@20.4.1, express, @ridex/* packages)
  2. Create `tsconfig.json` extending root config
  3. Create `src/index.ts` following auth-service pattern:
     - Helmet, CORS, body parsing middleware
     - Health check at `/health`
     - Request logging with @ridex/logger
     - Prometheus metrics at `/metrics`
     - Error handling middleware
  4. Add scripts: `dev`, `build`, `start`, `test`
- **Test:** `curl http://localhost:8007/health` returns 200 OK
- **Effort:** S
- **Wave:** 0

#### Task 0.3: Stripe Configuration
- **File:** `services/payment-service/src/config/stripe.config.ts`, `services/payment-service/src/config/index.ts`
- **Goal:** Stripe client initialized with environment variables
- **Action:**
  1. Create `src/config/stripe.config.ts`:
     - Initialize Stripe client with `STRIPE_SECRET_KEY`
     - Validate key prefix (`sk_test_` or `sk_live_`)
     - Export typed Stripe client
  2. Create `src/config/index.ts` to aggregate all config
  3. Add environment variable validation at startup
  4. Export `stripe` client for use across service
- **Test:** Service starts without Stripe config errors
- **Effort:** S
- **Wave:** 0

#### Task 0.4: Types & Utilities
- **File:** `services/payment-service/src/types/payment.types.ts`, `services/payment-service/src/utils/stripe.utils.ts`
- **Goal:** Type definitions and Stripe helper functions
- **Action:**
  1. Create `src/types/payment.types.ts`:
     - `CreatePaymentIntentRequest` / `CreatePaymentIntentResponse`
     - `AddPaymentMethodRequest` / `PaymentMethodResponse`
     - `WalletTopUpRequest` / `WalletBalanceResponse`
     - `PayoutRequest` / `PayoutResponse`
     - `WebhookEventPayload`
  2. Create `src/utils/stripe.utils.ts`:
     - `formatAmountForStripe(amount: number): number` - Convert dollars to cents
     - `formatAmountFromStripe(amount: number): number` - Convert cents to dollars
     - `generateIdempotencyKey(prefix: string, id: string): string`
     - `getStripeKeyMode(): 'test' | 'live'` - Detect key mode
- **Test:** TypeScript compiles without errors
- **Effort:** S
- **Wave:** 0

---

### Wave 1: Payment Methods (PAY-01)

#### Task 1.1: Payment Service Core
- **File:** `services/payment-service/src/services/payment.service.ts`
- **Goal:** Core payment method CRUD operations with Stripe
- **Action:**
  1. Create `PaymentService` class with methods:
     - `createStripeCustomer(userId: string, email: string, name: string)` - Create Stripe customer
     - `attachPaymentMethod(userId: string, paymentMethodId: string)` - Add card to customer
     - `listPaymentMethods(userId: string)` - List saved cards
     - `detachPaymentMethod(paymentMethodId: string)` - Remove card
     - `setDefaultPaymentMethod(userId: string, paymentMethodId: string)` - Set default card
  2. Use Prisma to store `stripeCustomerId` on User (add field if needed)
  3. Handle Stripe errors with proper error types
  4. Add logging for all operations
- **Test:** `npm test -- tests/payment.test.ts` passes
- **Effort:** M
- **Wave:** 1

#### Task 1.2: Payment Routes
- **File:** `services/payment-service/src/routes/payment.routes.ts`, `services/payment-service/src/middleware/validation.middleware.ts`
- **Goal:** REST API endpoints for payment method management
- **Action:**
  1. Create routes:
     - `POST /api/v1/payments/methods` - Add payment method
       - Body: `{ paymentMethodId: string }` (from Stripe Elements)
       - Returns: Payment method details
     - `GET /api/v1/payments/methods` - List payment methods
       - Returns: Array of payment methods
     - `DELETE /api/v1/payments/methods/:id` - Remove payment method
       - Returns: Success confirmation
     - `PUT /api/v1/payments/methods/:id/default` - Set default payment method
  2. Add request validation using express-validator:
     - `paymentMethodId` must be valid Stripe PM format (`pm_*`)
  3. Apply auth middleware (JWT validation)
  4. Return proper HTTP status codes (201, 200, 204, 400, 401, 404)
- **Test:** Integration tests with mock Stripe responses
- **Effort:** M
- **Wave:** 1

#### Task 1.3: Stripe Customer Integration
- **File:** `services/payment-service/src/services/stripe-customer.service.ts`
- **Goal:** Manage Stripe customer lifecycle for users
- **Action:**
  1. Create `StripeCustomerService` class:
     - `getOrCreateCustomer(userId: string)` - Get existing or create new Stripe customer
     - `updateCustomerEmail(customerId: string, email: string)` - Update customer email
     - `getCustomerPaymentMethods(customerId: string)` - Fetch all payment methods
  2. Store `stripeCustomerId` mapping in database (add to User model if needed)
  3. Handle customer creation with proper metadata (userId, email, name)
  4. Cache customer ID lookups in Redis (optional optimization)
- **Test:** Customer creation and retrieval works
- **Effort:** M
- **Wave:** 1

---

### Wave 2: Payment Intents & Wallet (PAY-02, PAY-03)

#### Task 2.1: Payment Intent Service
- **File:** `services/payment-service/src/services/payment.service.ts` (extend)
- **Goal:** Create and confirm Stripe payment intents for rides
- **Action:**
  1. Add to `PaymentService`:
     - `createPaymentIntent(params: CreatePaymentIntentRequest)`:
       - Amount in cents (multiply by 100)
       - Customer ID, payment method ID
       - Metadata: rideId, riderId
       - Idempotency key: `payment_{rideId}`
     - `confirmPaymentIntent(paymentIntentId: string)` - Confirm payment
     - `capturePaymentIntent(paymentIntentId: string)` - Capture held payment
     - `cancelPaymentIntent(paymentIntentId: string)` - Cancel payment
     - `getPaymentIntent(paymentIntentId: string)` - Get status
  2. Create Payment record in database with `PENDING` status
  3. Handle 3D Secure requirements (next_action)
  4. Return client_secret for frontend confirmation
- **Test:** Payment intent creates and confirms in test mode
- **Effort:** M
- **Wave:** 2

#### Task 2.2: Wallet Service
- **File:** `services/payment-service/src/services/wallet.service.ts`
- **Goal:** Manage rider wallet balance with transaction safety
- **Action:**
  1. Create `WalletService` class with methods:
     - `getBalance(userId: string)` - Get current wallet balance
     - `topUp(userId: string, amount: number, paymentMethodId: string)` - Add funds via Stripe
     - `debit(userId: string, amount: number, rideId: string)` - Deduct for ride payment
     - `credit(userId: string, amount: number, reason: string)` - Add funds (refund, promo)
  2. Use Prisma transactions for balance updates (prevent race conditions):
     ```typescript
     await prisma.$transaction(async (tx) => {
       const wallet = await tx.wallet.findUnique({ where: { userId } });
       await tx.wallet.update({
         where: { userId },
         data: { balance: { increment: amount } }
       });
       await tx.walletTransaction.create({ data: { ... } });
     });
     ```
  3. Validate min/max balance constraints
  4. Create `WalletTransaction` records for all operations
- **Test:** Concurrent balance updates handled correctly
- **Effort:** M
- **Wave:** 2

#### Task 2.3: Wallet Routes
- **File:** `services/payment-service/src/routes/wallet.routes.ts`
- **Goal:** REST API endpoints for wallet operations
- **Action:**
  1. Create routes:
     - `GET /api/v1/wallet/balance` - Get current balance
     - `POST /api/v1/wallet/topup` - Top up wallet
       - Body: `{ amount: number, paymentMethodId: string }`
       - Min: $5.00, Max: $500.00 per transaction
     - `GET /api/v1/wallet/transactions` - List wallet transactions
       - Query: `page`, `limit`, `type` (CREDIT|DEBIT)
  2. Validation:
     - Amount must be between min/max
     - Payment method must belong to user
  3. Return updated balance after top-up
- **Test:** Top-up increases balance, transaction recorded
- **Effort:** M
- **Wave:** 2

#### Task 2.4: Wallet Database Models
- **File:** `packages/database/prisma/schema.prisma` (extend)
- **Goal:** Add wallet tables to Prisma schema
- **Action:**
  1. Add `RiderWallet` model:
     ```prisma
     model RiderWallet {
       id        String   @id @default(uuid())
       userId    String   @unique @map("user_id")
       balance   Decimal  @default(0.00) @db.Decimal(10, 2)
       createdAt DateTime @default(now()) @map("created_at")
       updatedAt DateTime @updatedAt @map("updated_at")

       user         User              @relation(fields: [userId], references: [id])
       transactions WalletTransaction[]

       @@map("rider_wallets")
     }
     ```
  2. Add `WalletTransaction` model:
     ```prisma
     model WalletTransaction {
       id          String              @id @default(uuid())
       walletId    String              @map("wallet_id")
       type        TransactionType
       amount      Decimal             @db.Decimal(10, 2)
       balanceAfter Decimal            @map("balance_after") @db.Decimal(10, 2)
       reference   String?             @map("reference") // rideId or payoutId
       description String?
       createdAt   DateTime            @default(now()) @map("created_at")

       wallet      RiderWallet         @relation(fields: [walletId], references: [id])

       @@index([walletId, createdAt])
       @@map("wallet_transactions")
     }

     enum TransactionType {
       TOP_UP
       RIDE_PAYMENT
       REFUND
       PROMO_CREDIT
       PAYOUT
     }
     ```
  3. Add `stripeCustomerId` to User model
  4. Run `prisma migrate dev`
- **Test:** `npx prisma migrate dev` succeeds
- **Effort:** S
- **Wave:** 2

---

### Wave 3: Driver Payouts (PAY-04)

#### Task 3.1: Stripe Connect Service
- **File:** `services/payment-service/src/services/stripe-connect.service.ts`
- **Goal:** Manage Stripe Connect Express accounts for drivers
- **Action:**
  1. Create `StripeConnectService` class:
     - `createExpressAccount(driverId: string, email: string)`:
       - Create Stripe Express account
       - Return onboarding link URL
     - `getAccountStatus(accountId: string)` - Check KYC status
     - `generateOnboardingLink(accountId: string)` - Fresh onboarding link
     - `getAccountBalance(accountId: string)` - Get available balance
  2. Store `stripeAccountId` on Driver model (add field)
  3. Handle account status webhooks (account updates)
  4. Support account deletion/disconnection
- **Test:** Express account creates with test data
- **Effort:** M
- **Wave:** 3

#### Task 3.2: Payout Service
- **File:** `services/payment-service/src/services/payout.service.ts`
- **Goal:** Process driver payout requests via Stripe
- **Action:**
  1. Create `PayoutService` class:
     - `requestPayout(driverId: string, amount: number)`:
       - Validate driver has sufficient balance
       - Create DriverPayout record (PENDING status)
       - Initiate Stripe payout to driver's Connect account
       - Deduct from driver's walletBalance
     - `getPayoutStatus(payoutId: string)` - Check payout status
     - `listPayouts(driverId: string, page: number, limit: number)` - History
     - `processScheduledPayouts()` - Cron job handler for weekly payouts
  2. Minimum payout: $10.00
  3. Support instant payouts (additional fee) vs standard (2-5 days)
  4. Handle payout failures and reversals
- **Test:** Payout request creates and processes
- **Effort:** M
- **Wave:** 3

#### Task 3.3: Payout Routes
- **File:** `services/payment-service/src/routes/payout.routes.ts`
- **Goal:** REST API endpoints for driver payouts
- **Action:**
  1. Create routes:
     - `POST /api/v1/payouts` - Request payout
       - Body: `{ amount: number }`
       - Min: $10.00
       - Returns: Payout details with estimated arrival
     - `GET /api/v1/payouts` - List payout history
       - Query: `page`, `limit`, `status`
     - `GET /api/v1/payouts/:id` - Get payout details
     - `POST /api/v1/payouts/setup` - Initiate Stripe Connect onboarding
       - Returns: Onboarding URL
     - `GET /api/v1/payouts/account-status` - Get Connect account status
  2. Validate:
     - Driver must have Stripe Connect account set up
     - Amount must not exceed available balance
  3. Return proper error messages for insufficient balance
- **Test:** Driver can request and receive payout
- **Effort:** M
- **Wave:** 3

---

### Wave 4: Webhooks & Integration (PAY-05, PAY-06)

#### Task 4.1: Webhook Middleware
- **File:** `services/payment-service/src/middleware/webhook.middleware.ts`
- **Goal:** Verify Stripe webhook signatures securely
- **Action:**
  1. Create middleware that:
     - Reads raw body (not parsed JSON)
     - Extracts `stripe-signature` header
     - Uses `stripe.webhooks.constructEvent()` for verification
     - Validates timestamp is within 5 minutes (replay attack prevention)
     - Passes verified event to next handler
  2. Handle errors:
     - Invalid signature: 400 Bad Request
     - Missing signature: 400 Bad Request
     - Expired timestamp: 400 Bad Request
  3. Log all webhook attempts (success and failure)
- **Test:** Valid signature passes, invalid rejected
- **Effort:** S
- **Wave:** 4

#### Task 4.2: Webhook Service
- **File:** `services/payment-service/src/services/webhook.service.ts`
- **Goal:** Process Stripe webhook events
- **Action:**
  1. Create `WebhookService` class with handlers for:
     - `payment_intent.succeeded`:
       - Update Payment status to COMPLETED
       - Set completedAt timestamp
       - Publish `PAYMENT_CHARGE_COMPLETED` Kafka event
     - `payment_intent.payment_failed`:
       - Update Payment status to FAILED
       - Publish `PAYMENT_CHARGE_FAILED` Kafka event
     - `payout.paid`:
       - Update DriverPayout status to COMPLETED
       - Set completedAt
       - Publish `PAYMENT_PAYOUT_COMPLETED` Kafka event
     - `payout.failed`:
       - Update DriverPayout status to FAILED
       - Restore driver wallet balance
     - `account.updated`:
       - Update Stripe Connect account status
       - Enable/disable payouts based on KYC
     - `payment_method.attached`:
       - Log payment method added
     - `payment_method.detached`:
       - Log payment method removed
  2. Track processed event IDs to prevent duplicates
  3. Log all events for audit trail
- **Test:** All event types processed correctly
- **Effort:** M
- **Wave:** 4

#### Task 4.3: Webhook Routes
- **File:** `services/payment-service/src/routes/webhook.routes.ts`
- **Goal:** Stripe webhook endpoint
- **Action:**
  1. Create `POST /api/v1/payments/webhook`:
     - Apply webhook middleware (signature verification)
     - Parse event and route to WebhookService
     - Return 200 OK immediately (async processing)
  2. Express must use raw body parser for this route:
     ```typescript
     app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }), webhookRoutes);
     ```
  3. No auth middleware (Stripe signs requests)
- **Test:** Stripe CLI can send test webhook to endpoint
- **Effort:** S
- **Wave:** 4

#### Task 4.4: Kafka Integration
- **File:** `services/payment-service/src/services/kafka.service.ts`
- **Goal:** Publish payment events to Kafka
- **Action:**
  1. Create `KafkaService` class:
     - Initialize KafkaClient from @ridex/kafka-client
     - `publishPaymentInitiated(rideId, riderId, amount)`
     - `publishPaymentCompleted(rideId, amount, paymentMethod)`
     - `publishPaymentFailed(rideId, error)`
     - `publishPayoutRequested(driverId, payoutId, amount)`
     - `publishPayoutCompleted(driverId, payoutId, amount)`
  2. Use async/await with error handling
  3. Don't fail payment if Kafka publish fails (log error)
  4. Include relevant metadata in events
- **Test:** Events appear in Kafka topics
- **Effort:** M
- **Wave:** 4

#### Task 4.5: Transaction History Service
- **File:** `services/payment-service/src/services/transaction.service.ts`
- **Goal:** Query and filter transaction history (PAY-06)
- **Action:**
  1. Create `TransactionService` class:
     - `getRiderTransactions(riderId, filters)`:
       - Query Payment and WalletTransaction tables
       - Support filters: date range, type, status
       - Pagination with page/limit
     - `getDriverTransactions(driverId, filters)`:
       - Query Payment (driver earnings) and DriverPayout tables
       - Same filter support
     - `getTransactionById(transactionId, userId)` - Single transaction detail
     - `getTransactionStats(userId, period)` - Summary stats
  2. Return unified transaction format:
     ```typescript
     interface TransactionRecord {
       id: string;
       type: 'RIDE_PAYMENT' | 'WALLET_TOPUP' | 'PAYOUT' | 'REFUND';
       amount: number;
       status: string;
       description: string;
       reference: string; // rideId or payoutId
       createdAt: Date;
     }
     ```
  3. Add to routes:
     - `GET /api/v1/transactions` - List all transactions
     - `GET /api/v1/transactions/:id` - Transaction detail
- **Test:** Transaction history returns paginated results
- **Effort:** S
- **Wave:** 4

---

## Dependencies

### Internal Services
- **auth-service** (port 8001) - JWT validation, user context
- **user-service** (port 8002) - User data, stripeCustomerId
- **ride-service** (port 8003) - Ride completed event triggers payment

### Infrastructure
- **PostgreSQL** - Payment, DriverPayout, RiderWallet, WalletTransaction tables
- **Kafka** - Payment events (PAYMENT_CHARGE_*, PAYMENT_PAYOUT_*)
- **Redis** - Optional: Cache stripeCustomerId lookups

### External Services
- **Stripe API** - Payment processing, Connect accounts
- **Stripe Webhooks** - Event notifications

---

## Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Stripe API rate limits | Implement retry with exponential backoff, use idempotency keys |
| Webhook security | Always verify signatures, validate timestamps, track processed events |
| Duplicate charges | Use idempotency keys on all Stripe API calls |
| Wallet race conditions | Use Prisma transactions, optimistic locking |
| Test vs Production keys | Validate key prefix at startup, log mode prominently |
| Payment stuck in PENDING | Webhook timeout handler, manual status check endpoint |
| Driver payout failures | Retry logic, restore balance on failure, alert driver |
| Insufficient wallet balance | Pre-validate before payment, graceful error messages |

---

## Verification

### Automated Tests
```bash
# Unit tests
npm test -- --coverage

# Integration tests
npm test -- tests/payment.test.ts
npm test -- tests/wallet.test.ts
npm test -- tests/payout.test.ts
npm test -- tests/webhook.test.ts

# Full suite
npm test
```

### Manual Verification
1. **Payment Methods**
   - Add card via Stripe Elements test card `4242 4242 4242 4242`
   - List payment methods
   - Remove payment method

2. **Payment Intent**
   - Create payment intent for ride
   - Confirm payment
   - Verify webhook received

3. **Wallet**
   - Check balance
   - Top-up wallet
   - Verify balance increased

4. **Payout**
   - Set up Stripe Connect (test mode)
   - Request payout
   - Verify webhook for payout.paid

---

## Files Summary

| Category | Files |
|----------|-------|
| Config | `src/config/stripe.config.ts`, `src/config/index.ts` |
| Routes | `src/routes/payment.routes.ts`, `src/routes/wallet.routes.ts`, `src/routes/payout.routes.ts`, `src/routes/webhook.routes.ts` |
| Services | `src/services/payment.service.ts`, `src/services/wallet.service.ts`, `src/services/payout.service.ts`, `src/services/webhook.service.ts`, `src/services/stripe-customer.service.ts`, `src/services/stripe-connect.service.ts`, `src/services/kafka.service.ts`, `src/services/transaction.service.ts` |
| Middleware | `src/middleware/webhook.middleware.ts`, `src/middleware/validation.middleware.ts` |
| Types | `src/types/payment.types.ts` |
| Utils | `src/utils/stripe.utils.ts` |
| Tests | `tests/payment.test.ts`, `tests/wallet.test.ts`, `tests/payout.test.ts`, `tests/webhook.test.ts`, `tests/setup.ts`, `tests/helpers/stripe-mock.ts` |
| Core | `src/index.ts`, `package.json`, `tsconfig.json`, `jest.config.js` |

**Total Files:** ~25 files
**Total Tasks:** 16 tasks across 5 waves
**Estimated Effort:** 4-6 Claude execution sessions

---

<output>
After completion, create `.planning/phases/02-payment-service-implementation/02-01-SUMMARY.md`
</output>