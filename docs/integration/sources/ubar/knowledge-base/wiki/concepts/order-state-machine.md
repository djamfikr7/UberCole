---
tags: [concept, orders, state-machine, cod, transitions, stock]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Order State Machine

Every order in [[Ubar]] moves through a small, explicit state machine. The state lives in `orders.status` and every transition is recorded in `order_status_history`. The transition logic is enforced server-side by the `transition_order_status` Edge Function and is the single gatekeeper for stock, payment confirmation, and cancellation.

See also: [[Cash on Delivery in Algeria]] (the lifecycle a COD order goes through), [[Row Level Security]] (policies gate who can mutate), [[SPECIFICATION]] §7.

## States

Five states, two of which are terminal.

| State | Meaning | Set by |
|---|---|---|
| `pending` | Order placed by customer; not yet accepted by admin. | `place_order` Edge Function (customer) |
| `confirmed` | Admin accepted the order; goods are reserved, courier pickup pending. | `transition_order_status` (admin) |
| `out_for_delivery` | Courier has the package. | `transition_order_status` (admin) |
| `delivered` | Handed to customer; COD cash collected. Terminal. | `transition_order_status` (admin), writes `cod_amount` + `cod_collected_at` |
| `cancelled` | Aborted before `delivered`. Stock restored. Terminal. | `transition_order_status` (admin, any non-terminal) **or** customer (only while `pending`) |

## Diagram

```mermaid
stateDiagram-v2
    [*] --> pending: place_order (customer)
    pending --> confirmed: admin accepts
    pending --> cancelled: customer or admin cancels
    confirmed --> out_for_delivery: admin marks dispatched
    confirmed --> cancelled: admin cancels
    out_for_delivery --> delivered: COD collected
    out_for_delivery --> cancelled: admin cancels (failed delivery)
    delivered --> [*]
    cancelled --> [*]
```

## Transition table

| From | To | Who can trigger | Server action |
|---|---|---|---|
| (none) | `pending` | customer via `place_order` | atomic: validate cart → decrement `products.stock` → insert `orders` + `order_items` → clear `cart_items` → insert `order_status_history` row |
| `pending` | `confirmed` | admin via `transition_order_status` | write history row |
| `pending` | `cancelled` | customer (own order) or admin | restore stock for each `order_items` row → write history row with `cancel_reason` |
| `confirmed` | `out_for_delivery` | admin | write history row |
| `confirmed` | `cancelled` | admin | restore stock → write history row with `cancel_reason` |
| `out_for_delivery` | `delivered` | admin | require `cod_amount` and `cod_collected_at` in request → write history row → update `orders.cod_amount`, `orders.cod_collected_at`, `orders.delivered_at` |
| `out_for_delivery` | `cancelled` | admin (failed delivery) | restore stock → write history row with `cancel_reason='failed_delivery'` (or free text) |

Any other transition is rejected with HTTP 409 Conflict by the Edge Function.

## Invariants

These are enforced by the `place_order` and `transition_order_status` Edge Functions, not by [[Row Level Security]]:

1. **Stock is decremented atomically with `orders` insertion.** `place_order` runs all of `validate stock`, `decrement products.stock`, `insert orders`, `insert order_items`, `clear cart_items` in one Postgres transaction. If any step fails, the transaction rolls back. No half-placed orders.
2. **Stock is restored on cancel.** When `transition_order_status` flips any state to `cancelled`, it increments `products.stock` for every `order_items` row. Done in the same transaction as the `orders.status` update.
3. **Every transition is audited.** `order_status_history` gains exactly one row per successful transition, with `from_status`, `to_status`, `changed_by` (FK profiles), `changed_at`, and optional `note`.
4. **Only the owning customer can cancel a `pending` order.** The Edge Function checks `orders.user_id = auth.uid()` before allowing the transition.
5. **`delivered` is terminal.** The Edge Function rejects any attempt to leave `delivered`. (A future `returned` state is open question OQ-04.)
6. **`out_for_delivery → delivered` requires the COD amount.** Request must include `cod_amount` (integer DZD) and the server stamps `cod_collected_at = now()`.

## API surface

One RPC-style call shape for status changes (called from the admin web app):

```ts
// admin transition
await supabase.functions.invoke('transition_order_status', {
  body: {
    order_id: '...',
    to_status: 'confirmed',
    note: null,
  },
});

// delivered (extra fields)
await supabase.functions.invoke('transition_order_status', {
  body: {
    order_id: '...',
    to_status: 'delivered',
    cod_amount: 1500, // DZD
  },
});

// customer cancel (own pending order)
await supabase.functions.invoke('transition_order_status', {
  body: {
    order_id: '...',
    to_status: 'cancelled',
    cancel_reason: 'changed_mind',
  },
});
```

## Failure modes to handle

- **Stock went OOS between cart-add and checkout.** FR-CHK-006 requires `place_order` to detect this and surface a blocking alert. The transaction rolls back; the cart keeps the items so the customer can adjust.
- **Network failure mid-`place_order`.** The transaction either committed (order is `pending`) or it did not. The mobile app retries idempotently with a client-generated idempotency key.
- **Admin and customer race.** The state machine is the single source of truth; the last successful `transition_order_status` call wins. The customer cannot cancel a `pending` order that has just become `confirmed`.
- **Courier lost the package.** Admin cancels from `out_for_delivery`; stock is restored; the courier is replaced for v1.1's courier-integration work (OQ-01).

## Related

- [[Cash on Delivery in Algeria]] — the lifecycle from the customer's perspective.
- [[Row Level Security]] — RLS policies gate *who* can call these endpoints; this page documents *what the endpoints enforce*.
- [[Ubar]] — FRs that depend on this (FR-ORD-003, FR-ADM-O-003, FR-ADM-O-004, FR-ADM-O-005).
- [[Architecture Overview]] — where the Edge Functions live.
- [[SPECIFICATION]] §7.
