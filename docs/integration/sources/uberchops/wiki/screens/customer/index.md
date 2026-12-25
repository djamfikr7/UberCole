# Customer app screens

> **The customer journey.** Login → browse → cart → checkout (COD via BARIDI
> Mob) → live tracking.

| # | Screen | Wiki | Phase |
|---|---|---|---|
| 1 | Login | [[01-login]] | 1 |
| 2 | Sign up — role picker | [[02-signup-role]] | 1 |
| 3 | Sign up — form | [[03-signup-form]] | 1 |
| 4 | Address capture | [[04-address-capture]] | 1 |
| 5 | Home | [[05-home]] | 1 |
| 6 | Restaurant detail | [[06-restaurant-detail]] | 1 |
| 7 | Cart | [[07-cart]] | 2 |
| 8 | **Checkout (BARIDI Mob COD)** | [[08-checkout]] | **2** |
| 9 | Orders history | [[09-orders-history]] | 2 |
| 10 | Live tracking | [[10-order-tracking]] | 2 |

## Visual reference

See `screens/UberChops.jpeg` at the project root, row 1 — five customer screens are visible
in the master mockup:
- Login · Home · Restaurant Detail · Cart · Live Tracking.

The remaining five (signup-role, signup-form, address-capture, checkout,
orders-history) follow the same visual language; their prompts are in
`prompts-for-image-generation.md` §2.1.

## Cross-screen state

A Zustand store (or React Context) carries the in-progress signup payload
across [[02-signup-role]] → [[03-signup-form]] → [[04-address-capture]].

The cart store is keyed by `restaurantId`; switching restaurants in
[[05-home]] clears it (with a confirm modal in Phase 2.1).

The auth store holds the tokens; `expo-secure-store` persists them across
app restarts.

## The COD-critical screens

- [[08-checkout]] — defaults to Cash on Delivery; the alternative is visibly
  disabled in v1 (Stripe cloud promotion in Phase 5).
- [[10-order-tracking]] — shows a "Delivered — thanks!" banner; payment is
  implicit in the delivery (no client-side payment confirmation).

## See also

- [[../vendor/index]] — receives the order created at [[08-checkout]]
- [[../rider/index]] — picks it up, delivers it, confirms COD
- [[../../specs/payments]] — the BARIDI Mob flow spec