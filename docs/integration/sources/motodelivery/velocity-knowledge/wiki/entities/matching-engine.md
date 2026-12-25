---
tags: [go, matching, dispatch, geospatial]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Matching Engine

Go 1.22 service on port 3001 providing sub-millisecond geospatial dispatch for order-to-deliverer matching.

## Architecture
- **Language:** Go 1.22
- **API:** HTTP REST (api/server.go)
- **DB:** PostgreSQL with PostGIS (ST_DWithin proximity queries)
- **Redis:** Connected but currently unused in dispatch flow
- **Dispatch timeout:** 30 seconds
- **Max radius:** 5000 meters

## State Machine

Implements `internal/models/state_machine.go` with 11 states:
`pending_payment → confirmed → preparing → ready_for_pickup → picked_up → in_transit → near_destination → delivered / cancelled / disputed / refunded`

Note: `picked_up` is an extra state not in the blueprint — the blueprint goes directly from `ready_for_pickup` to `in_transit`.

## Features
- Role-based transition authorization (admin/merchant/deliverer/customer)
- Surge pricing calculation (capped at 2.5x)
- `CanCancel()` method with proper terminal state blocking
- Optimistic locking struct defined (`OrderLock`) but not yet wired in Go code

## Gaps (as of 2026-04-30)
- Optimistic locking: Backend REST endpoint implements it (`WHERE status=$3`), but Go matching engine's `OrderLock` struct is still dead code, and WebSocket handlers in `socket.js` bypass it entirely. See [[Takeover Audit 2026-04-30]] findings #8, #9.
- No `order_state_changes` INSERT on transitions in Go code (backend handles this)
- Redis connected but dispatch uses PostGIS instead of GEO commands
- Surge query endpoint returns hardcoded values (not real calculations)
- 5 unused Go dependencies, zero test files
