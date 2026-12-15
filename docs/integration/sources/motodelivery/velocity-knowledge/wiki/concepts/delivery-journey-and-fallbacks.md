---
tags: [delivery, fallbacks, resilience, edge-cases]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Delivery Journey and Fallbacks

Complete delivery lifecycle with 30+ documented disruption scenarios and automatic recovery.

## Happy Path
Customer places order → [[Matching Engine]] dispatches → Deliverer accepts (30s timeout) → picks up from merchant → delivers to customer → payment settled → COD remitted.

## Key Fallback Scenarios
1. **No rider available:** auto-cancel after 5 min, push notification to nearby offline riders
2. **Rider accepts then cancels:** silently re-dispatched, minor penalty to rider
3. **Customer unreachable:** 5-min countdown; COD order cancelled, items returned (rider compensated)
4. **GPS mismatch at delivery:** order flagged disputed, payment frozen, customer confirmation prompted
5. **App crash mid-delivery:** local state restored; if reassigned, rider sees "expired" notice + compensation
6. **Prolonged network loss:** local GPS caching; full sync on reconnect via event sourcing
7. **Payment gateway downtime:** COD orders continue; digital orders queued, retried every 5 min for 1 hour
8. **OSRM routing failure:** fallback to haversine straight-line distance (implemented in [[osmRouting Service]])

See [[Order State Machine]] for the full state transition diagram.
