# Payments — BARIDI Mob Cash-on-Delivery (Algeria default)

> **Cash on Delivery via BARIDI Mob is the default payment method for the
> Algerian market.** It is built first because it is what real customers
> here use. Card payments are a Phase 5 cloud promotion via Stripe.
>
> The `PaymentsService` interface is identical across all tiers (`fake`,
> `baridi`, `stripe`) — the rest of the codebase never imports the concrete
> implementation.

## 0. Why COD first

- 80%+ of e-commerce transactions in Algeria are COD. Customers don't trust
  pre-payment on first orders.
- BARIDI Mob (Algérie Poste mobile payment, RIP) is the de-facto settlement
  channel riders use to turn in daily cash. It works on every phone, no
  smartphone app required.
- No Stripe account, no PCI scope, no chargebacks for the MVP.

The card path is built **behind the same interface**, so adding Stripe later
is one file (`packages/adapters/payments/cloud.ts`) and one env var
(`PAYMENTS_TIER=stripe`).

## 1. Money in, money out

```
┌──────────────────────────────────────────────────────────────────────┐
│                        Customer (in cash)                            │
│                              │                                       │
│                              ▼ on delivery                           │
│                     ┌──────────────────┐                             │
│                     │      RIDER       │                             │
│                     │  collects دجXXX  │                             │
│                     └────────┬─────────┘                             │
│                              │                                       │
│                              ▼ end-of-day RIP via BARIDI Mob         │
│                  ┌─────────────────────────────┐                     │
│                  │   PLATFORM BARIDI ACCOUNT   │                     │
│                  │   (Algérie Poste)            │                     │
│                  └─────────────────────────────┘                     │
│                                                                      │
│  In parallel, the rider records the transfer in the app:             │
│      POST /payments/baridi/settlement { amountCents, baridiReference }│
└──────────────────────────────────────────────────────────────────────┘
```

## 2. Lifecycle

### 2.1 Customer side

```
1. Checkout → "Cash on Delivery (BARIDI Mob)" selected by default.
2. POST /payments/intent { orderId }
     → Payments.createIntent()
     → returns { clientSecret: "cod_<orderId>", provider: "baridi" }
3. POST /orders { ..., paymentMethod: "COD" }
     → Order.paymentStatus = UNCONFIRMED
     → Order.orderStatus   = PENDING
4. (No further customer action until delivery.)
5. Tracking screen polls + receives WS order:status.
6. On delivery, rider hands change, customer signs (optional), rider confirms in app.
7. Customer sees order flip to COMPLETED, paymentStatus SUCCESSFUL.
```

### 2.2 Vendor side

- Receives the order via WS as usual. Sees `paymentMethod=COD`.
- The vendor has no payment action — they are paid out by the platform per
  the operator's settlement schedule (out of scope for v1).

### 2.3 Rider side

```
1. Picks up order at restaurant.
2. Delivers to customer, collects cash (دج).
3. POST /orders/:id/deliver { cashCollectedCents: <totalCents> }
     → state: DELIVERING → COMPLETED
4. POST /payments/cod/confirm { orderId, cashCollectedCents }
     → Order.paymentStatus: UNCONFIRMED → SUCCESSFUL
     → Order.paymentCollectedByRider = true
     → Order.cashCollectedCents = cashCollectedCents
5. End of day: opens BARIDI Mob (Algérie Poste mobile app), sends RIP
   to the platform's RIP / Account, gets a reference number.
6. POST /payments/baridi/settlement { amountCents, baridiReference, note? }
     → Settlement row created
     → Admin sees it in the Transactions table.
```

### 2.4 Admin side

- Sees the COD order in the Transactions table with `paymentMethod=COD`,
  `paymentStatus=SUCCESSFUL` once delivered.
- Sees rider Settlements in the same view, can verify them.
- A daily reconciliation script (out of scope for v1) matches BARIDI Mob
  credits to Settlement rows.

## 3. The `PaymentsService` interface

```ts
// packages/adapters/payments/interface.ts
export type PaymentProvider = 'fake' | 'baridi' | 'stripe';

export interface CreateIntentResult {
  clientSecret: string;   // never secret in the crypto sense for COD; opaque id
  provider: PaymentProvider;
}

export interface PaymentsService {
  /** Customer or system calls before order creation. Returns an opaque handle. */
  createIntent(orderId: string, amountCents: number): Promise<CreateIntentResult>;

  /** COD only: rider confirms they collected the cash. */
  confirmCash?(input: {
    orderId: string;
    riderId: string;
    cashCollectedCents: number;
  }): Promise<{ paymentStatus: 'SUCCESSFUL' }>;

  /** COD/BARIDI only: rider records end-of-day settlement. */
  recordSettlement?(input: {
    riderId: string;
    amountCents: number;
    baridiReference: string;
    note?: string;
  }): Promise<{ settlementId: string }>;

  /** Stripe only (Phase 5): verify the webhook. */
  verifyWebhook?(rawBody: Buffer, signature: string): Promise<{
    orderId: string;
    outcome: 'success' | 'failure';
  }>;
}
```

## 4. Tier selector

```ts
// packages/adapters/payments/index.ts
import { Fake } from './fake';
import { Baridi } from './baridi';
import { Stripe } from './stripe';

const tier = process.env.PAYMENTS_TIER ?? 'baridi';  // Algeria default

export const Payments: PaymentsService =
  tier === 'stripe' ? new Stripe() :
  tier === 'fake'   ? new Fake()   :
                      new Baridi();   // ← default
```

`PAYMENTS_TIER` accepts: `baridi` (default) | `fake` | `stripe`.

## 5. Per-tier behaviour

### 5.1 `baridi` (default, Phase 1)

```ts
// packages/adapters/payments/baridi.ts
export class Baridi implements PaymentsService {
  async createIntent(orderId, amountCents) {
    // No external call. The "intent" is the promise to collect on delivery.
    return { clientSecret: `cod_${orderId}`, provider: 'baridi' };
  }
  async confirmCash({ orderId, riderId, cashCollectedCents }) {
    // Validate, persist, emit event. No external call.
    await db.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: 'SUCCESSFUL',
        paymentCollectedByRider: true,
        cashCollectedCents,
        riderConfirmedAt: new Date(),
      },
    });
    await realtime.emitToUser(/* order customer */, 'payment:success', { orderId });
    return { paymentStatus: 'SUCCESSFUL' };
  }
  async recordSettlement({ riderId, amountCents, baridiReference, note }) {
    const s = await db.settlement.create({
      data: { riderId, amountCents, baridiReference, note },
    });
    await realtime.emit('role:admin', 'settlement:created', { settlementId: s.id });
    return { settlementId: s.id };
  }
  // no verifyWebhook
}
```

### 5.2 `fake` (development only)

Returns success deterministically; useful for tests that don't care about the
real cash flow but want to exercise the rest of the order lifecycle.

### 5.3 `stripe` (Phase 5 cloud promotion)

```ts
async createIntent(orderId, amountCents) {
  const intent = await stripe.paymentIntents.create({
    amount: amountCents,
    currency: 'dzd',
    metadata: { orderId },
  });
  return { clientSecret: intent.client_secret!, provider: 'stripe' };
}
async verifyWebhook(rawBody, signature) {
  const event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  if (event.type !== 'payment_intent.succeeded' && event.type !== 'payment_intent.payment_failed') return null;
  const pi = event.data.object as Stripe.PaymentIntent;
  return {
    orderId: pi.metadata.orderId,
    outcome: event.type === 'payment_intent.succeeded' ? 'success' : 'failure',
  };
}
```

## 6. Money & validation

- All amounts are **integer DZD** (no subdivision).
- `createIntent` is called with `order.totalCents`; the adapter MUST NOT
  recompute — totals are owned by `services/api/src/lib/money.ts`.
- `confirmCash.cashCollectedCents` MUST equal `order.totalCents`; if not,
  the API returns 422 (and the rider UI surfaces the mismatch).
- `recordSettlement.amountCents` MUST equal the sum of `cashCollectedCents`
  for the rider's `COMPLETED` orders since the last settlement; the API
  recomputes and 422s on mismatch. The rider UI shows the expected total
  before they press submit.

## 7. Admin reconciliation

- The admin Transactions table ([[../screens/admin/05-transactions]]) shows two
  streams side by side:
  - **Customer payments (orders):** `orderId`, `customer`, `restaurant`,
    `totalCents`, `paymentMethod`, `paymentStatus`, `completedAt`.
  - **Rider settlements (Settlements):** `settlementId`, `rider`, `amountCents`,
    `baridiReference`, `transferredAt`, `verifiedByAdmin?`.
- A daily reconciliation script (Phase 5) compares BARIDI Mob bank statement
  rows to Settlement rows and flags mismatches.

## 8. What this means for screens

- [[../screens/customer/08-checkout]] — defaults to COD; shows a one-line explainer
  ("Pay the rider in cash on delivery"). The card option is greyed-out in v1
  with "Coming soon" — Stripe is a Phase 5 promotion.
- [[../screens/rider/03-delivering]] — the "Slide to confirm delivery" pill
  triggers `confirmCash` in the background.
- [[../screens/rider/04-history]] — shows "Settle via BARIDI Mob" CTA when the
  rider has collected > 0 today. Opens a modal that:
  1. Shows the expected total (computed from completed orders since last settlement).
  2. Lets the rider paste the BARIDI reference and an optional note.
  3. Calls `recordSettlement`.
- [[../screens/admin/05-transactions]] — merged view of orders + settlements.

## 9. Out of scope for v1

- Refunds, partial refunds.
- Card payments (Stripe is a Phase 5 cloud promotion; the UI placeholder
  exists but the path is not wired).
- Multi-currency.
- Automatic BARIDI Mob reconciliation (the API accepts the reference; the
  matching to the bank statement is manual / Phase 5 script).