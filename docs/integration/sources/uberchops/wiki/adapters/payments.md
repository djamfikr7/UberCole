# Payments adapter

> **Three tiers:** `baridi` (default, Algeria COD via BARIDI Mob), `fake`
> (deterministic dev), `stripe` (cloud, Phase 5).
> The full spec is in [[../specs/payments]]; this page is the **adapter
> mechanics**.

## 0. Files

```
packages/adapters/payments/
├── interface.ts        ← PaymentsService
├── baridi.ts           ← COD default (Phase 1)
├── fake.ts             ← deterministic dev (tests)
├── stripe.ts           ← cloud (Phase 5; stubbed)
└── index.ts            ← reads PAYMENTS_TIER; exports the right one
```

## 1. Interface (recap)

```ts
export interface PaymentsService {
  createIntent(orderId: string, amountCents: number): Promise<CreateIntentResult>;
  confirmCash?(input: { orderId: string; riderId: string; cashCollectedCents: number }): Promise<{ paymentStatus: 'SUCCESSFUL' }>;
  recordSettlement?(input: { riderId: string; amountCents: number; baridiReference: string; note?: string }): Promise<{ settlementId: string }>;
  verifyWebhook?(rawBody: Buffer, signature: string): Promise<{ orderId: string; outcome: 'success' | 'failure' }>;
}
```

## 2. `baridi` (default, Phase 1, Algeria)

### `createIntent`
Returns `{ clientSecret: "cod_<orderId>", provider: "baridi" }`. No external call.
The "intent" is just an acknowledgement that the order is queued for COD.

### `confirmCash`
```ts
async confirmCash({ orderId, riderId, cashCollectedCents }) {
  // Idempotent: if already SUCCESSFUL, no-op.
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.totalCents !== cashCollectedCents) {
    throw new ApiError(422, 'CASH_MISMATCH', `Expected ${order.totalCents}, got ${cashCollectedCents}`);
  }
  await db.order.update({
    where: { id: orderId },
    data: {
      paymentStatus: 'SUCCESSFUL',
      paymentCollectedByRider: true,
      cashCollectedCents,
      riderConfirmedAt: new Date(),
    },
  });
  await realtime.emitToUser(order.customerId, 'payment:success', { orderId });
  return { paymentStatus: 'SUCCESSFUL' };
}
```

### `recordSettlement`
```ts
async recordSettlement({ riderId, amountCents, baridiReference, note }) {
  // Recompute expected; 422 on mismatch.
  const expected = await computeRiderCollectedSinceLastSettlement(riderId);
  if (expected !== amountCents) throw new ApiError(422, 'SETTLEMENT_MISMATCH', `Expected ${expected}, got ${amountCents}`);

  const s = await db.settlement.create({ data: { riderId, amountCents, baridiReference, note } });
  await realtime.emit('role:admin', 'settlement:created', { settlementId: s.id });
  return { settlementId: s.id };
}
```

### What it does NOT do
- It does **not** call BARIDI Mob's API. Algérie Poste does not expose a
  public RIP API for receiving transfers; the rider initiates the transfer
  in their own BARIDI Mob app and pastes the reference here. This is the
  same pattern Uber, Yassir, and Temtem use in Algeria.
- It does **not** auto-reconcile with the bank statement. Admin verifies
  manually in [[../screens/admin/05-transactions]].

## 3. `fake` (tests + dev)

`createIntent` returns a deterministic success; `confirmCash` is a no-op
that flips `paymentStatus`; `recordSettlement` accepts any positive amount.
Useful for tests that don't care about the BARIDI flow but exercise the
order lifecycle.

## 4. `stripe` (Phase 5 cloud)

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
  // ...
}
```

Stripe is **opt-in** for v1; the customer app's [[../screens/customer/08-checkout]]
shows it as disabled with "Coming soon". Promoting to Stripe in Phase 5
unlocks card payments for users who prefer them.

## 5. Tier selector

```ts
const tier = process.env.PAYMENTS_TIER ?? 'baridi';   // Algeria default
export const Payments: PaymentsService =
  tier === 'stripe' ? new Stripe() :
  tier === 'fake'   ? new Fake()   :
                      new Baridi();
```

## 6. Env vars

```bash
# Default (Algeria, no keys needed):
PAYMENTS_TIER=baridi

# Tests / dev:
# PAYMENTS_TIER=fake

# Cloud (Phase 5):
# PAYMENTS_TIER=stripe
# STRIPE_SECRET_KEY=sk_test_…
# STRIPE_PUBLISHABLE_KEY=pk_test_…
# STRIPE_WEBHOOK_SECRET=whsec_…
```

## 7. What this enables

- [[../specs/payments]] — the full BARIDI Mob spec.
- [[../specs/api#6-payments]] — the endpoints.
- [[../screens/customer/08-checkout]] — the COD default.
- [[../screens/rider/03-delivering]] — the COD confirmation.
- [[../screens/rider/04-history]] — the BARIDI Mob settlement CTA.
- [[../screens/admin/05-transactions]] — the merged view.

## 8. Promotion checklist (Stripe)

1. Create Stripe account; capture test + live keys.
2. Implement `stripe.ts`.
3. Set `PAYMENTS_TIER=stripe` + keys in staging.
4. Re-run [[../golden-path]] (the COD path still works because the
   `PaymentsService` interface is unchanged).
5. Enable the card UI in [[../screens/customer/08-checkout]] (Phase 5.1).
6. Promote to prod.