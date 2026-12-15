# 03 — Rider: Delivering (confirm COD)

> **The rider is delivering to the customer.** Same chrome as [[02-pickup]]
> but the map now shows the route restaurant → customer, and the slider
> says **"Slide to confirm delivery"**. This action is what flips the
> order's `paymentStatus` from `UNCONFIRMED` → `SUCCESSFUL` — because the
> customer is paying **cash on delivery via BARIDI Mob**.

**Status:** 🟡 **Phase 3 — this is the screen where COD is confirmed**
**Reference:** `screens/UberChops.jpeg` row 3, col 2 (with status "Sliding")
**Image prompt:** `prompts-for-image-generation.md` §2.3.3

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Order #UC-8F2A1         [Delivering]      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │   [280 px map:                        │      │
│  │    🟠 restaurant → 🟢 rider → 🔵 home]│      │
│  └──────────────────────────────────────┘      │
│                                                │
│  Distance 3.4 km   Earnings 935 دج   ETA 12 min │
│                                                │
│  Customer                                      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Alex ✓ paid 935 دج            │     │
│  │ │avt │ +213 555 12 34 56   [📞 Call]   │     │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Items                                         │
│  • Jollof Rice × 1                             │
│  • Fried Rice × 1                             │
│                                                │
│  💰 Collect 935 دج cash on delivery            │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ◐ ─── Slide to confirm delivery ──    │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

Same as [[02-pickup]] plus:
- `CashReminder` (the "Collect X دج" banner)
- The status pill flips to **Delivering** (green)

## Data

### API (both fire on slide-complete)
- `POST /orders/:id/deliver` — flips `DELIVERING → COMPLETED`
- `POST /payments/cod/confirm` — flips `paymentStatus: UNCONFIRMED → SUCCESSFUL`
  ```ts
  {
    orderId: string,
    riderId: string,
    cashCollectedCents: number   // must equal order.totalCents; server 422s if not
  }
  ```

The two calls are wrapped in a single client-side promise so the UI flips
together; the server is idempotent on the second call.

### WS
- `order:status { orderId, status: 'COMPLETED' }` is emitted to the customer
  ([../customer/10-order-tracking]] shows the "Delivered" banner).

### Local state
```ts
{
  order: Order;
  cashToCollect: number;     // order.totalCents, displayed prominently
  sliding: boolean;
  confirming: boolean;      // while the two API calls are in flight
}
```

## User actions

| Action | UI feedback | API |
|---|---|---|
| Tap **Call** | Opens dialer | `tel:+213...` |
| Slide **Slide to confirm delivery** | Green confirm animation; spinner overlay; on 200, navigate to [[04-history]] with a success toast | `POST /orders/:id/deliver` + `POST /payments/cod/confirm` |
| Tap the "Tap to confirm" alt button | Same | same |

## Empty / loading / error states

- **Cash mismatch (422):** "The collected amount doesn't match the order total. Re-enter." → modal with cash input.
- **Already delivered (409):** "Already delivered. Returning to history." → [[04-history]].
- **Network error:** "Couldn't confirm delivery. Try again." → retry button.

## Accessibility

- The cash reminder is `accessibilityRole="text"` with
  `accessibilityLabel="Collect 935 Algerian dinars in cash"`.
- Slide-to-confirm has the same tap-alternative as [[02-pickup]].

## Implementation notes

- The order's `cashCollectedCents` is set on `confirmCash`; if the rider
  collects the exact total (the common case), it's a single field. If the
  customer pays a different amount (rare), the rider edits the field in a
  modal before confirming — and the server 422s if it doesn't match a
  closed set of acceptable values (exactly the total, or 0 for a refusal
  which then flips `paymentStatus=FAILED` and notifies admin).
- After confirmation, the app pops to [[04-history]] with a success toast
  ("Delivered! Settle via BARIDI Mob when you're done for the day.").

## Tests

- **Unit:** double-API call atomicity, mismatch validation.
- **Integration:** seed order in `DELIVERING`; both calls return 200; assert
  `paymentStatus=SUCCESSFUL`, `cashCollectedCents=order.totalCents`.
- **E2E:** [[../../golden-path]] step 14 (the COD acceptance).

## Cross-links

- [[02-pickup]] (previous)
- [[04-history]] (next, with settlement CTA)
- [[../customer/10-order-tracking]] (the customer's mirror)
- [[../../specs/payments]] (the central BARIDI Mob flow spec — **read this**)
- [[../../specs/api#6-payments]]
- [[../../adapters/payments]]