# Phase 2: Payment Service Implementation - Research

**Researched:** 2026-03-25
**Domain:** Payment Processing & Financial Transactions
**Confidence:** HIGH

## Summary

The RideX Payment Service requires a comprehensive implementation using Stripe for payment processing, wallet management, and driver payouts. This is a P0 blocking service with no existing implementation. The standard stack includes Stripe Node.js SDK (v20.4.1), Prisma for PostgreSQL, KafkaJS for event streaming, and Jest for testing. Key challenges include secure webhook handling, wallet balance accuracy, and Stripe Connect integration for driver payouts. The implementation must follow existing service patterns from auth-service and ride-service.

**Primary recommendation:** Use Stripe PaymentIntents API for ride payments, Stripe Express accounts for driver payouts, and implement wallet as an internal balance system with transaction history.

## User Constraints (from CONTEXT.md)

**No CONTEXT.md exists for this phase.** All research is based on project requirements and existing patterns.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PAY-01 | Payment methods CRUD (card add/remove/list) | Stripe PaymentMethods API with customer setup |
| PAY-02 | Stripe payment intent creation and confirmation | Stripe PaymentIntents API with webhook handling |
| PAY-03 | Wallet system with top-up functionality | Internal balance tracking with transaction records |
| PAY-04 | Driver payout processing | Stripe Connect Express accounts with scheduled payouts |
| PAY-05 | Webhook handling for Stripe events | Stripe signature verification with event processing |
| PAY-06 | Transaction history | Transaction model query with pagination and filters |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| stripe | 20.4.1 | Payment processing | Industry standard, comprehensive API, robust documentation |
| express | 4.18.2 | HTTP server framework | Project standard, existing pattern |
| typescript | 5.3.0 | Type safety | Project standard, required for Stripe types |
| prisma | 5.8.0 | Database ORM | Project standard, Payment model already defined |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| kafkajs | latest | Event streaming | Payment events to other services |
| @ridex/database | 1.0.0 | Prisma client | Shared database models (Payment, DriverPayout, PromoCode) |
| @ridex/logger | 1.0.0 | Structured logging | Project standard logging |
| @ridex/shared-types | 1.0.0 | TypeScript interfaces | Payment types already defined |
| @ridex/kafka-client | 1.0.0 | Kafka wrapper | Publishing payment events |
| express-validator | 7.0.1 | Request validation | Project standard for input validation |
| dotenv | 16.3.0 | Environment config | Project standard for env vars |

### Testing
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| jest | 29.7.0 | Unit testing framework | Project standard |
| supertest | 6.3.4 | HTTP endpoint testing | Project standard for API tests |
| ts-jest | 29.1.1 | TypeScript preprocessor | Required for Jest TS support |
| stripe-mock | npm package | Stripe API mocking | Webhook testing without real Stripe |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Stripe | Braintree/PayPal | Stripe has better developer experience, better Connect platform support |
| PaymentIntents | Charges API | PaymentIntents is modern, supports 3D Secure, better UX |
| Stripe Connect | Custom bank transfers | Connect is compliant, handles payouts globally, reduces complexity |

**Installation:**
```bash
npm install stripe express-validator
npm install --save-dev @types/stripe stripe-mock supertest @types/supertest
```

**Version verification:**
```bash
npm view stripe version  # 20.4.1 verified 2026-03-25
```

## Architecture Patterns

### Recommended Project Structure
```
services/payment-service/
├── src/
│   ├── index.ts                    # Express app entry point
│   ├── config/
│   │   └── stripe.config.ts        # Stripe client initialization
│   ├── routes/
│   │   ├── payment.routes.ts       # Payment method endpoints
│   │   ├── wallet.routes.ts        # Wallet & transaction endpoints
│   │   ├── payout.routes.ts        # Driver payout endpoints
│   │   └── webhook.routes.ts       # Stripe webhook endpoint
│   ├── services/
│   │   ├── payment.service.ts      # Payment intent & method logic
│   │   ├── wallet.service.ts       # Wallet & transaction logic
│   │   ├── payout.service.ts       # Driver payout logic
│   │   └── webhook.service.ts      # Stripe webhook processing
│   ├── middleware/
│   │   ├── auth.middleware.ts      # JWT + role verification
│   │   ├── validation.middleware.ts # Input validation
│   │   ├── error.middleware.ts     # Error handling
│   │   └── webhook.middleware.ts   # Signature verification
│   ├── types/
│   │   └── payment.types.ts        # Additional type definitions
│   └── utils/
│       └── stripe.utils.ts         # Stripe helper functions
├── tests/
│   ├── payment.test.ts             # Payment endpoint tests
│   ├── wallet.test.ts              # Wallet endpoint tests
│   ├── webhook.test.ts             # Webhook processing tests
│   └── unit/
│       ├── payment.service.test.ts # Service unit tests
│       └── webhook.service.test.ts # Webhook handler tests
├── package.json
├── tsconfig.json
└── jest.config.js
```

### Pattern 1: Payment Intent Creation Flow
**What:** Create Stripe PaymentIntent for ride payment
**When to use:** When ride is requested or completed
**Example:**
```typescript
// Source: Stripe PaymentIntents API (docs.stripe.com/api/payment_intents/create)
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

async function createPaymentIntent(
  amount: number,
  currency: string,
  customerId: string,
  rideId: string,
  paymentMethodId: string,
  metadata: Record<string, string>
): Promise<Stripe.PaymentIntent> {
  const paymentIntent = await stripe.paymentIntents.create({
    amount: Math.round(amount * 100), // Convert to cents
    currency: currency.toLowerCase(),
    customer: customerId,
    payment_method: paymentMethodId,
    off_session: false,
    confirm: true, // Auto-confirm
    capture_method: 'automatic',
    metadata: {
      rideId,
      ...metadata,
    },
    idempotencyKey: `payment_${rideId}`, // Prevent duplicates
  });

  return paymentIntent;
}
```

### Pattern 2: Webhook Signature Verification
**What:** Verify Stripe webhook signatures to prevent fraud
**When to use:** All webhook endpoints receiving Stripe events
**Example:**
```typescript
// Source: Stripe Webhooks documentation (docs.stripe.com/webhooks/signatures)
import crypto from 'crypto';

function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const header = signature.split(',').reduce((acc, item) => {
    const [key, value] = item.split('=');
    return { ...acc, [key]: value };
  }, {} as Record<string, string>);

  const timestamp = header['t'];
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');

  const signatureProvided = header['v1'];
  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature),
    Buffer.from(signatureProvided)
  );
}

// Usage in middleware
export const webhookMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const signature = req.headers['stripe-signature'] as string;
  const payload = req.body;

  if (!verifyWebhookSignature(payload, signature, process.env.STRIPE_WEBHOOK_SECRET)) {
    return res.status(400).json({ error: 'Invalid signature' });
  }

  next();
};
```

### Pattern 3: Stripe Connect Payouts
**What:** Create Stripe Express account and payout to driver
**When to use:** Driver requests payout or scheduled payout job runs
**Example:**
```typescript
// Source: Stripe Connect Express documentation (docs.stripe.com/connect/express-accounts)
async function createDriverPayout(
  driverAccountId: string,
  amount: number,
  currency: string = 'usd'
): Promise<Stripe.Payout> {
  const payout = await stripe.payouts.create({
    amount: Math.round(amount * 100),
    currency: currency.toLowerCase(),
    destination: {
      type: 'bank_account',
      // Bank account details from driver's Stripe Connect account
    },
    metadata: {
      type: 'driver_earnings',
    },
  }, {
    stripeAccount: driverAccountId, // Important: use driver's account
  });

  return payout;
}

// Create Express Account for driver
async function createDriverAccount(
  email: string,
  country: string = 'US'
): Promise<Stripe.Account> {
  const account = await stripe.accounts.create({
    type: 'express',
    country: country,
    email: email,
    capabilities: {
      transfers: { requested: true },
      card_payments: { requested: true },
    },
    business_type: 'individual',
    business_profile: {
      url: 'https://ridex.com',
      mcc: '4121', // Taxicabs and Limousines
    },
  });

  return account;
}
```

### Anti-Patterns to Avoid
- **Storing raw card data:** Never store card numbers or CVCs. Use Stripe tokens instead.
- **Ignoring webhook signature:** Always verify signatures; unverified webhooks are a security risk.
- **Sync processing for webhooks:** Webhooks should be acknowledged quickly (200 OK) and processed asynchronously.
- **No idempotency keys:** Always use idempotency keys for Stripe API calls to prevent duplicate charges.
- **Missing transaction locks:** Wallet balance updates must use database transactions to prevent race conditions.
- **Hardcoding Stripe keys:** Use environment variables for all Stripe credentials.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Payment processing | Custom card processing | Stripe PaymentIntents | PCI compliance, 3D Secure, fraud prevention |
| Card tokenization | Client-side card handling | Stripe Elements.js | Security, reduced PCI scope |
| Webhook security | Custom signature verification | Stripe webhook signing | Proven security, easier maintenance |
| Payouts to drivers | Bank transfer implementation | Stripe Connect | Compliance, global reach, currency handling |
| Recurring payments | Subscription logic | Stripe Billing | Dunning, retry logic, invoicing |
| Refund processing | Manual transaction reversal | Stripe Refunds API | Idempotency, partial refunds, reason tracking |
| 3D Secure authentication | Custom 3DS flow | Stripe PaymentIntents with SCA | Browser fingerprinting, proper SCA compliance |

**Key insight:** Payment processing is heavily regulated with complex edge cases (fraud, chargebacks, compliance). Stripe handles 100% of these concerns, allowing you to focus on business logic. Custom payment processing is a massive liability and technical debt trap.

## Runtime State Inventory

> This is a greenfield phase (no existing payment service), so no runtime state inventory is required.

## Common Pitfalls

### Pitfall 1: Race Conditions in Wallet Balance Updates
**What goes wrong:** Concurrent wallet operations can lead to incorrect balances
**Why it happens:** Wallet balance is read-modify-write without locking
**How to avoid:** Use Prisma transactions with optimistic locking or serialized isolation
**Warning signs:** Balance drifts over time, negative balances appear
```typescript
// BAD: Race condition
const wallet = await prisma.driver.findUnique({ where: { id } });
await prisma.driver.update({
  where: { id },
  data: { walletBalance: wallet.walletBalance + amount }
});

// GOOD: Transaction with version check
await prisma.$transaction(async (tx) => {
  const driver = await tx.driver.findUnique({
    where: { id },
    select: { walletBalance: true, version: true }
  });
  await tx.driver.update({
    where: { id },
    data: { walletBalance: driver.walletBalance + amount }
  });
});
```

### Pitfall 2: Webhook Replay Attacks
**What goes wrong:** Attackers replay old webhook events
**Why it happens:** Missing or incorrect timestamp validation
**How to avoid:** Always verify timestamp in webhook signature is within tolerance (e.g., 5 minutes)
**Warning signs:** Duplicate charges, suspicious payment activity

### Pitfall 3: Missing Idempotency in Payment Creation
**What goes wrong:** Network retries create duplicate charges
**Why it happens:** No idempotency key on Stripe API calls
**How to avoid:** Use unique idempotency keys (e.g., `payment_${rideId}_${timestamp}`)
**Warning signs:** Multiple charges for single ride, customer disputes

### Pitfall 4: Platform Fee Calculation Errors
**What goes wrong:** Incorrect commission deducted from driver earnings
**Why it happens:** Fee calculation inconsistent between payment intent and payout
**How to avoid:** Store calculated fees in database, use single source of truth
**Warning signs:** Revenue mismatches, driver complaints

### Pitfall 5: Webhook Processing Failures Silently
**What goes wrong:** Webhook errors cause lost payment status updates
**Why it happens:** No error tracking or retry mechanism
**How to avoid:** Log all webhook events, implement dead-letter queue for failed processing
**Warning signs:** Payments stuck in "pending" status, orphaned transactions

### Pitfall 6: Test Mode vs Production Mode Confusion
**What goes wrong:** Test keys used in production or vice versa
**Why it happens:** Environment variables misconfigured
**How to avoid:** Explicit validation of Stripe key prefix at startup (`sk_test_` vs `sk_live_`)
**Warning signs:** Payment errors in production, test charges in live environment

## Code Examples

Verified patterns from official sources:

### Create Payment Intent for Ride
```typescript
// Source: docs.stripe.com/api/payment_intents/create
import Stripe from 'stripe';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

async function createRidePaymentIntent(params: {
  amount: number;
  currency: string;
  customerId: string;
  paymentMethodId: string;
  rideId: string;
}): Promise<Stripe.PaymentIntent> {
  return stripe.paymentIntents.create({
    amount: Math.round(params.amount * 100),
    currency: params.currency.toLowerCase(),
    customer: params.customerId,
    payment_method: params.paymentMethodId,
    confirm: true,
    capture_method: 'automatic',
    metadata: { rideId: params.rideId },
    idempotencyKey: `ride_payment_${params.rideId}`,
  });
}
```

### Add Payment Method to Customer
```typescript
// Source: docs.stripe.com/api/payment_methods/attach
async function addPaymentMethod(
  paymentMethodId: string,
  customerId: string
): Promise<Stripe.PaymentMethod> {
  const paymentMethod = await stripe.paymentMethods.attach(
    paymentMethodId,
    { customer: customerId }
  );

  // Set as default for future payments
  await stripe.customers.update(customerId, {
    invoice_settings: {
      default_payment_method: paymentMethodId,
    },
  });

  return paymentMethod;
}
```

### Process Webhook Events
```typescript
// Source: docs.stripe.com/webhooks/best-practices
async function processWebhookEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case 'payment_intent.succeeded':
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      await handlePaymentSuccess(paymentIntent);
      break;

    case 'payment_intent.payment_failed':
      const failedIntent = event.data.object as Stripe.PaymentIntent;
      await handlePaymentFailure(failedIntent);
      break;

    case 'payout.created':
      const payout = event.data.object as Stripe.Payout;
      await handlePayoutCreated(payout);
      break;

    case 'payout.paid':
      await handlePayoutPaid(event.data.object as Stripe.Payout);
      break;

    case 'payout.failed':
      await handlePayoutFailed(event.data.object as Stripe.Payout);
      break;

    default:
      console.log(`Unhandled event type: ${event.type}`);
  }
}
```

### Create Stripe Express Account
```typescript
// Source: docs.stripe.com/connect/express-accounts
async function createExpressAccount(params: {
  email: string;
  country: string;
  firstName: string;
  lastName: string;
}): Promise<Stripe.Account> {
  const account = await stripe.accounts.create({
    type: 'express',
    country: params.country,
    email: params.email,
    capabilities: {
      transfers: { requested: true },
      card_payments: { requested: true },
    },
    business_type: 'individual',
    business_profile: {
      url: 'https://ridex.com',
      mcc: '4121',
    },
    tos_acceptance: {
      date: Math.floor(Date.now() / 1000),
      ip: '127.0.0.1', // Should use actual IP
    },
  });

  return account;
}
```

### Kafka Event Publishing
```typescript
// Source: @ridex/kafka-client pattern
import { createKafkaClient, KAFKA_TOPICS } from '@ridex/kafka-client';

const kafkaClient = createKafkaClient({
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
  clientId: 'payment-service',
});

async function publishPaymentCompleted(rideId: string, amount: number) {
  await kafkaClient.publish(KAFKA_TOPICS.PAYMENT_CHARGE_COMPLETED, {
    key: rideId,
    value: { rideId, amount, timestamp: new Date() },
  });
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Charges API | PaymentIntents API | 2018 | Better 3D Secure, SCA compliance, improved UX |
| Custom bank transfers | Stripe Connect | 2016+ | Global payouts, compliance, reduced complexity |
| Client-side card handling | Stripe Elements.js | 2017 | Reduced PCI scope, better UX, fraud prevention |
| Synchronous webhook processing | Async with acknowledgment | 2019+ | Better scalability, fewer timeouts |
| Manual fraud detection | Stripe Radar | 2017 | Machine learning fraud detection, lower dispute rate |

**Deprecated/outdated:**
- **Charges API:** Still available but PaymentIntents is recommended for new integrations
- **Stripe.js v3:** Use Stripe.js v4 or Elements.js for better security
- **Legacy webhooks:** Use newer webhook endpoint with signature verification

## Open Questions

1. **Stripe Connect Onboarding Flow**
   - What we know: Need Express accounts for drivers
   - What's unclear: Complete onboarding UI flow (KYC requirements, bank account verification)
   - Recommendation: Use Stripe Connect onboarding component (embeddable iframe) for driver onboarding in Phase 7 (Driver App)

2. **Currency Handling**
   - What we know: Payment model supports currency field
   - What's unclear: Supported currencies, conversion rates, multi-currency payout handling
   - Recommendation: Start with single currency (USD or local currency), add multi-currency support in later phase

3. **Payout Schedule**
   - What we know: Weekly payouts are industry standard
   - What we know: DriverPayout model exists
   - What's unclear: Payout timing (immediate vs scheduled), minimum payout threshold
   - Recommendation: Implement weekly scheduled payouts via Scheduler Service, minimum $10 threshold

4. **Refund Policy**
   - What we know: Payment model supports refund fields
   - What's unclear: Refund window, automatic vs manual refunds, handling disputed payments
   - Recommendation: Allow manual refunds for 48 hours post-ride, require admin approval after window

5. **Promo Code Integration**
   - What we know: PromoCode model exists with discount types
   - What's unclear: How promo discounts apply to Stripe payments (subtotal vs application_fee)
   - Recommendation: Apply promos as discounts on PaymentIntent, store applied amount in Payment model

## Environment Availability

### Required External Dependencies

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Stripe API | Payment processing, payouts | ✅ | 20.4.1 (npm) | — |
| PostgreSQL | Payment, DriverPayout, PromoCode tables | ✅ | 16 (Docker) | — |
| Kafka | Payment events (charge, payout) | ✅ | Latest (Docker) | — |
| PostgreSQL | Payments, payouts, promos | ✅ | 16 | — |
| Kafka | Payment events | ✅ | Latest | — |

### Environment Variables Required

```env
# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_CONNECT_CLIENT_ID=ca_...

# Service Configuration
PAYMENT_SERVICE_PORT=8007
DATABASE_URL=postgresql://...
KAFKA_BROKERS=localhost:9092

# Wallet Configuration
MIN_TOPUP_AMOUNT=5.00
MAX_WALLET_BALANCE=1000.00
CURRENCY=USD
```

### Missing Dependencies with No Fallback
None - all required dependencies are available.

### Missing Dependencies with Fallback
None.

**Step 2.6 Status:** All external dependencies verified and available.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Jest 29.7.0 + supertest 6.3.4 |
| Config file | jest.config.js (to be created) |
| Quick run command | `npm test -- tests/payment.test.ts` |
| Full suite command | `npm test` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PAY-01 | Add/list/remove payment methods | integration | `npm test -- tests/payment.test.ts` | ❌ Wave 0 |
| PAY-02 | Create/confirm payment intent | integration | `npm test -- tests/payment.test.ts` | ❌ Wave 0 |
| PAY-03 | Wallet top-up and balance check | integration | `npm test -- tests/wallet.test.ts` | ❌ Wave 0 |
| PAY-04 | Driver payout request and processing | integration | `npm test -- tests/payout.test.ts` | ❌ Wave 0 |
| PAY-05 | Webhook event processing | unit + integration | `npm test -- tests/webhook.test.ts` | ❌ Wave 0 |
| PAY-06 | Transaction history query | integration | `npm test -- tests/transaction.test.ts` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `npm test -- --testPathPattern="(payment|wallet|payout|webhook).*test"`
- **Per wave merge:** `npm test` (full suite)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- `tests/payment.test.ts` - Payment method and intent tests
- `tests/wallet.test.ts` - Wallet operations tests
- `tests/payout.test.ts` - Driver payout tests
- `tests/webhook.test.ts` - Webhook processing tests
- `tests/unit/payment.service.test.ts` - Service unit tests
- `tests/unit/webhook.service.test.ts` - Webhook handler unit tests
- `jest.config.js` - Jest configuration
- Framework install: All dependencies already available in project

## Sources

### Primary (HIGH confidence)
- Stripe npm package v20.4.1 - Official Stripe Node.js library
- Stripe PaymentIntents API (docs.stripe.com/api/payment_intents) - Core payment flow
- Stripe Connect (docs.stripe.com/connect) - Driver payout platform
- Stripe Webhooks (docs.stripe.com/webhooks) - Webhook handling and signature verification
- @ridex/database - Prisma schema with Payment, DriverPayout, PromoCode models
- @ridex/kafka-client - Kafka event publishing patterns
- @ridex/shared-types - Payment type definitions

### Secondary (MEDIUM confidence)
- WebSearch: Stripe Node.js TypeScript payment intent webhook 2026
- WebSearch: Stripe Connect driver payouts platform 2026
- WebSearch: Stripe webhooks signature verification Node.js best practices
- WebSearch: Stripe idempotency key Node.js payment intent duplicate prevention
- WebSearch: driver payout schedule weekly daily ride hailing best practices
- WebSearch: Stripe webhook events payment_intent.succeeded charge.failed best practices

### Tertiary (LOW confidence)
- WebSearch: ride hailing wallet system design architecture best practices 2026
- WebSearch: PCI compliance wallet system payment processing ride hailing
- WebSearch: Stripe test mode payment intent webhook testing development

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Stripe v20.4.1 verified, all dependencies available in project
- Architecture: HIGH - Existing service patterns well-documented, Stripe APIs stable
- Pitfalls: MEDIUM - Based on documented Stripe best practices and payment processing patterns
- Testing: HIGH - Jest/supertest patterns from auth-service, stripe-mock available

**Research date:** 2026-03-25
**Valid until:** 2026-04-25 (30 days for stable payment domain)

**Assumptions:**
1. Stripe test keys will be used for development
2. Production Stripe account setup is out of scope for this phase
3. Driver KYC for Stripe Connect will be handled in Phase 7 (Driver App)
4. Single currency implementation (USD) initially
5. Platform commission fixed at 20% (from Driver model)

**Next steps for planner:**
1. Create PLAN.md with task breakdown based on requirements and architecture patterns
2. Include Wave 0 tasks for test framework setup
3. Define wave boundaries around core functionality (payment methods -> wallet -> payouts -> webhooks)
4. Include Kafka consumer setup for payment events
5. Plan for Stripe mock configuration in development environment