# Rider app screens

> **The courier's app.** Toggle online, accept an order, pick it up at the
> restaurant, deliver it, confirm **cash-on-delivery via BARIDI Mob**,
> settle the day's takings.

| # | Screen | Wiki | Phase |
|---|---|---|---|
| 1 | Available orders | [[01-available]] | 3 |
| 2 | Pickup | [[02-pickup]] | 3 |
| 3 | **Delivering (confirm COD)** | [[03-delivering]] | **3** |
| 4 | History + BARIDI settlement | [[04-history]] | **3** |

## Visual reference

See `screens/UberChops.jpeg` at the project root, row 3 — two rider screens visible:
- **Available Orders** (online toggle + accept card).
- **Delivery Map** (route + status + confirm slider).

The other two follow the same visual language; prompts in
`prompts-for-image-generation.md` §2.3.

## The COD-critical screens

- [[03-delivering]] — "Slide to confirm delivery" fires both
  `POST /orders/:id/deliver` and `POST /payments/cod/confirm`. This is the
  moment the order's `paymentStatus` flips to `SUCCESSFUL`.
- [[04-history]] — the **Settle via BARIDI Mob** modal records the rider's
  RIP transfer to the platform's account.

## See also

- [[../customer/08-checkout]] (the source of the order)
- [[../customer/10-order-tracking]] (customer mirror during delivery)
- [[../vendor/01-orders]] (vendor mirror until ready-for-pickup)
- [[../admin/05-transactions]] (admin sees both orders and settlements)
- [[../../specs/payments]] (the BARIDI Mob flow spec — **read this**)