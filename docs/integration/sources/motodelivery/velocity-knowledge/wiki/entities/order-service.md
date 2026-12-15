---
tags: [orders, fees, lifecycle, backend-service]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Order Service

Core order lifecycle management — fee calculation, status updates, order details.

## Features
- `calculateFees()` — delivery fee (DZD 2500 base + 500/km), service fee (5% subtotal), small order fee (DZD 1500 if <10,000)
- `getOrderWithDetails()` — order + items + customer/merchant/deliverer names
- `updateOrderStatus()` — status transition with timestamp columns

## Optimistic Locking Status

- **REST endpoint** (`PUT /api/v1/orders/:id/status`): Uses `WHERE id=$2 AND status=$3` — optimistic locking works correctly
- **WebSocket `order:accept`** handler in `socket.js`: Direct UPDATE without `WHERE status=?` — **NO optimistic locking**. Race condition: two deliverers could accept the same order simultaneously.
- **WebSocket `order:status`** handler in `socket.js`: Direct UPDATE without `WHERE status=?` — **NO optimistic locking**. Invalid state transitions possible.

See [[Takeover Audit 2026-04-30]] findings #8 and #9.

## Route
`POST/GET/PUT /api/v1/orders/*` at `backend/src/routes/orders.js`

## Related
See [[Order State Machine]] for the complete state lifecycle.
