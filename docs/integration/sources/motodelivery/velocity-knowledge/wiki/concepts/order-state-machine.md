---
tags: [orders, state-machine, workflow]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Order State Machine

Order lifecycle with 11 states and role-gated transitions. Every transition is INTENDED to be guarded by optimistic locking (UPDATE WHERE id=? AND status=?) and logged to order_state_changes table.

## States (Happy Path)
```
PENDING_PAYMENT → CONFIRMED → PREPARING → READY_FOR_PICKUP → PICKED_UP → IN_TRANSIT → NEAR_DESTINATION → DELIVERED
```

## Cancellation/Dispute Paths
```
Any active state → CANCELLED (requires reason, logged by cancelled_by)
DELIVERED → DISPUTED → DELIVERED (resolved) or REFUNDED
```

## Role-Based Authorization
- **Admin/Super Admin:** confirm, cancel, refund, assign deliverer
- **Merchant:** preparing, ready_for_pickup
- **Deliverer:** picked_up, in_transit, near_destination, delivered
- **Customer:** cancel (own orders only)
- **System:** disputed (auto-triggered on GPS mismatch)

## Implementation

### REST (orders.js) — Optimistic locking WORKS
- `PUT /:id/status` uses `UPDATE orders SET status=$1 WHERE id=$2 AND status=$3 RETURNING *`
- Audit log: INSERT into order_state_changes on every transition

### WebSocket (socket.js) — Optimistic locking BYPASSED
- `order:accept` handler: direct UPDATE without WHERE status=? check
- `order:status` handler: direct UPDATE without WHERE status=? check
- **Impact:** Race conditions (double-accept) and invalid state transitions possible via WebSocket
- See [[Takeover Audit 2026-04-30]] findings #8, #9

### Matching Engine (Go)
- `matching-engine/internal/models/state_machine.go` — Go state machine with Validate() and CanCancel()

## Partition Gap
The `order_events` table (used for event logging) has partitions only covering Jan-Mar 2025. Any INSERT after March 2025 will FAIL. See [[Takeover Audit 2026-04-30]] finding #7.

## Fallback Scenarios
See [[Delivery Journey and Fallbacks]] for 30+ documented disruption scenarios.
