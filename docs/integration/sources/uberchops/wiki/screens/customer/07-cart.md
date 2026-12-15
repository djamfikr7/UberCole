# 07 — Cart

> **The customer's cart for one restaurant.** Edit quantities, choose
> delivery speed (Standard free / Priority paid), and proceed to checkout.

**Status:** 🟡 Phase 2
**Reference:** `prompts-for-image-generation.md` §2.1.7

## Layout (390 × 844)

```
┌────────────────────────────────────────────────┐
│  ←  Your cart                                  │
│      From Mama Joy's Buka                      │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Jollof Rice          450 دج    │     │
│  │ │img │ + 0.50 دج extra            [- 1 +] │  │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│  ┌──────────────────────────────────────┐      │
│  │ ┌────┐ Fried Rice          400 دج    │     │
│  │ │img │                          [- 1 +] │    │
│  │ └────┘                                │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Add a note for the restaurant                 │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Add promo code                        │     │
│  └──────────────────────────────────────┘      │
│                                                │
│  Standard delivery      (selected, free)       │
│  Priority delivery      +50 دج                 │
│  Cutlery — yes please                          │
│                                                │
│  ┌──────────────────────────────────────┐      │
│  │ Subtotal           850 دج              │     │
│  │ Delivery             0 دج              │     │
│  │ Service fee        85 دج              │     │
│  │ ─────────────────────────             │     │
│  │ Total              935 دج              │     │
│  │                                       │     │
│  │ ┌─────────────────────────────────┐   │     │
│  │ │          Checkout              │   │     │
│  │ └─────────────────────────────────┘   │     │
│  └──────────────────────────────────────┘      │
└────────────────────────────────────────────────┘
```

## Components used

- `TopBar`
- `CartLine` (thumb + name + extras + stepper + price)
- `NoteInput` (single line, optional)
- `PromoInput` (Phase 2.1 — out of scope for v1)
- `RadioRow` × 2 (delivery speed)
- `ToggleRow` (cutlery)
- `TotalsCard`
- `Button` (primary, full-width)

## Data

### API
- (none — cart is local until checkout)
- On Checkout tap → push [[08-checkout]]

### Local state (Zustand)
```ts
{
  restaurantId: string;
  items: { dishId: string; name: string; priceCents: number; qty: number; note?: string }[];
  deliverySpeed: 'STANDARD' | 'PRIORITY';
  cutlery: boolean;
  promoCode?: string;       // Phase 2.1
}
```

### Derived totals (in `lib/money.ts`)
```
subtotal      = Σ item.priceCents × item.qty
deliveryFee   = 0 (STANDARD) | priorityFee (PRIORITY, computed from /geo/route)
serviceFee    = round(subtotal × 0.10)
total         = subtotal + deliveryFee + serviceFee
```

## User actions

| Action | UI feedback | API / navigation |
|---|---|---|
| Tap **+ / −** on a line | Updates qty; recomputes totals; haptic | — |
| Tap **Add a note** | Inline text input | — |
| Tap **Add promo code** | Inline input + Apply (Phase 2.1) | — |
| Tap **Standard / Priority** radio | Updates delivery fee | (PRIORITY calls `/geo/route` to compute fee once) |
| Tap **Cutlery** toggle | — | — |
| Tap **Checkout** | Validates cart ≥ 1 item | Push [[08-checkout]] |
| Tap **←** | Confirm modal if cart non-empty (Phase 2.1) | Back to [[06-restaurant-detail]] |

## Empty / loading / error states

- **Empty cart:** "Your cart is empty." with a "Browse restaurants" CTA → [[05-home]].
- **Restaurant now closed:** banner at top; Checkout disabled.
- **Item went sold-out:** banner; that line is greyed out with a "Remove" link.

## Accessibility

- Stepper buttons have `accessibilityLabel="Increase Jollof Rice quantity"` etc.
- Totals card is `accessibilityRole="summary"`.

## Implementation notes

- Cart persists in `AsyncStorage` (NOT SecureStore — cart isn't sensitive)
  under key `uberchops.cart.<restaurantId>` so a kill + reopen restores it.
- Switching restaurants in [[05-home]] clears the cart with a confirm modal
  if items exist.
- The "Priority delivery fee" is computed from `/geo/route` once when the
  radio is tapped; cached in the cart state.

## Tests

- **Unit:** totals, stepper bounds, restaurant-switch clear.
- **E2E:** [[../../golden-path]] step 7.

## Cross-links

- [[06-restaurant-detail]]
- [[08-checkout]]
- [[../../specs/data-model#5-money]]
- [[../../specs/api#4-orders]]