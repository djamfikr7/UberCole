# 08 — Checkout (BARIDI Mob / Cash on Delivery)

> **The customer confirms the order.** Payment method defaults to
> **Cash on Delivery via BARIDI Mob** — the Algerian market default.
> Placing the order creates an order with `paymentStatus=UNCONFIRMED`,
> `paymentMethod=COD`, `orderStatus=PENDING`.

**Status:** 🟡 **Phase 2 — and this is where the BARIDI Mob requirement is implemented**
**Reference:** `prompts-for-image-generation.md` §2.1.8

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Checkout                                   │
│                                                │
│  Delivery address                       Change │
│  ┌────────┐                                    │
│  │ [map]  │  Hydra, Alger                      │
│  │ thumb  │  36.7538, 3.0588                   │
│  └────────┘                                    │
│                                                │
│  Delivery speed                                │
│  ┌──────────────────────────────────────┐      │
│  │ ● Standard · 935 دج   [8–10 min]     │      │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ○ Priority · 985 دج   [5–7 min]      │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Payment method                                │
│  ┌──────────────────────────────────────┐      │
│  │ ● Cash on Delivery (BARIDI Mob) ✓     │      │
│  │   Pay the rider in cash when your      │     │
│  │   order arrives.                       │     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ○ Card payment          Coming soon   │      │
│  └──────────────────────────────────────┘      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Total                              935 دج│   │
│  │                                       │     │
│  │ ┌─────────────────────────────────┐   │     │
│  │ │         Place order             │   │     │
│  │ └─────────────────────────────────┘   │     │
│  │ By placing this order you agree to    │     │
│  │ our Terms.                             │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `AddressCard` (map thumb + Change link → [[04-address-capture]])
- `RadioRow` × 2 (delivery speed)
- `PaymentMethodRow` × 2 (COD active, Card disabled)
- `TotalsCard` (total only here; details on [[07-cart]])
- `Button` (primary, full-width)

## Data

### API calls

**Step 1: create the intent**
```
POST /payments/intent { orderId? }    ← note: orderId is created server-side below
```
With `PAYMENTS_TIER=baridi` (default), the adapter returns:
```ts
{ clientSecret: `cod_<pendingOrderId>`, provider: 'baridi' }
```

For simplicity we call `POST /orders` first with `paymentMethod=COD`; the server
records `paymentStatus=UNCONFIRMED`. The "intent" round-trip is only meaningful
for Stripe (Phase 5).

**Step 2: create the order**
```
POST /orders
{
  restaurantId: string,
  items: [{ dishId, qty }],
  deliveryAddress: string,
  deliveryLat: number,
  deliveryLng: number,
  deliverySpeed: 'STANDARD' | 'PRIORITY',
  paymentMethod: 'COD'
}
→ { order: Order }
```

**Step 3 (no client action):** the server emits `order:created` to the
vendor's WebSocket room; the vendor's [[../vendor/01-orders]] screen receives
it without polling.

### Local state
```ts
{
  address: { displayName: string; lat: number; lng: number };
  deliverySpeed: 'STANDARD' | 'PRIORITY';
  paymentMethod: 'COD' | 'CARD';
  totals: { subtotalCents: number; deliveryFeeCents: number; serviceFeeCents: number; totalCents: number };
  submitting: boolean;
  error: string | null;
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Change** (address) | Push [[04-address-capture]] | — |
| Tap a delivery speed radio | Updates totals (PRIORITY recomputes fee) | `/geo/route` if PRIORITY |
| Tap **Cash on Delivery** | (already selected) | — |
| Tap **Card payment** | Greyed-out in v1; toast "Coming soon — Stripe in Phase 5" | — |
| Tap **Place order** | Spinner; on 201, navigate to [[10-order-tracking]] | `POST /orders` |

## Empty / loading / error states

- **Restaurant closed since cart was built:** modal "Mama Joy's Buka is now
  closed. Please pick another restaurant." → [[05-home]].
- **Address missing:** modal "Set a delivery address first." → [[04-address-capture]].
- **Item sold-out since cart was built:** modal lists the items; CTA to re-build cart.
- **Submitting:** button disabled, spinner, inputs disabled.
- **Network error:** toast + button re-enables.

## Accessibility

- The payment method rows announce their state via `accessibilityState={{ selected: true }}`.
- The "Coming soon" card has `accessibilityHint="Card payment is planned for a future release"`.

## Implementation notes

- This is **the** critical screen for the Algerian market: it MUST default
  to COD and make the alternative visibly disabled. The user expectation in
  this market is that COD is the norm; cards are exceptional.
- The rider's later [[../rider/03-delivering]] "Slide to confirm delivery" pill
  triggers `POST /payments/cod/confirm`, which is what flips
  `paymentStatus` to `SUCCESSFUL`. From the customer's perspective, payment
  is implicit in the delivery.
- Total is recomputed **server-side** in `POST /orders`. The client total is
  a preview; the server is the source of truth.
- The address Change link deep-links back to [[04-address-capture]]; on
  return, the new address is reflected.

## Tests

- **Unit:** delivery speed toggle updates totals; submitting state disables button.
- **Integration:** seed user + restaurant + 2 dishes; `POST /orders` returns 201 with
  `paymentMethod=COD`, `paymentStatus=UNCONFIRMED`, `orderStatus=PENDING`.
- **E2E:** [[../../golden-path]] step 9 (the customer places an order).

## Cross-links

- [[07-cart]]
- [[09-orders-history]]
- [[10-order-tracking]]
- [[../vendor/01-orders]] (receives the order via WS)
- [[../rider/03-delivering]] (the matching delivery screen)
- [[../../specs/payments]] (the central spec — **read this for the BARIDI Mob flow**)
- [[../../specs/api#4-orders]]
- [[../../adapters/payments]]
- [[../../requirements#19-payments--baridi-mob--cash-on-delivery-fr-pay]]