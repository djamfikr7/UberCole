---
title: Business Rules
status: implemented
last_updated: 2026-08-25
---

# Business Rules

Core business logic rules governing the platform. All implementation MUST conform to these rules.

---

## Pricing Rules

### Base Fare Structure

> All monetary values in this document are Algerian Dinar (DZD / DA),
> matching the `DZD` currency in `pricing.service.ts` and the Algeria-first verticals.

| Component | Description | Example |
|-----------|-------------|---------|
| Base Fare | Fixed starting amount | DA 1.50 |
| Distance Rate | Per kilometer | DA 0.85/km |
| Time Rate | Per minute spent on trip | DA 0.18/min |
| Booking Fee | Fixed fee per trip | DA 1.00 |
| Minimum Fare | Floor price | DA 3.00 |
| Surge Multiplier | Demand-based multiplier | 1.0x – 3.0x |

**MVP Formula:** `Fare = (Base + Distancekm×DistanceRate + TimeMin×TimeRate) × Surge × (1 - PromoDiscount)`

### Vehicle Class Pricing Tiers

| Class | Base | Per km | Per min | Min Fare |
|-------|------|--------|---------|----------|
| Economy | DA 1.50 | DA 0.85 | DA 0.18 | DA 3.00 |
| Comfort | DA 2.00 | DA 1.10 | DA 0.25 | DA 4.00 |
| Premium | DA 3.00 | DA 1.75 | DA 0.45 | DA 6.00 |
| XL | DA 2.50 | DA 1.45 | DA 0.30 | DA 5.00 |
| Lux | DA 5.00 | DA 2.50 | DA 0.75 | DA 10.00 |
| Bike | DA 1.00 | DA 0.40 | DA 0.10 | DA 2.00 |

### Surge Rules

- Surge applies when demand exceeds supply in a zone
- Max multiplier capped at **3.0x**
- Surge is disabled for new users (first 3 trips)
- Surge is reset to 1.0x when driver supply catches up
- Surge shown to rider BEFORE request — never surprise-charged

### Cancellations

| Cancelled By | Within 2 min | Within 5 min | After 5 min |
|--------------|--------------|--------------|-------------|
| Rider | Free | 50% driver cancel fee | Full driver cancel fee |
| Driver | Full refund to rider | Full refund to rider | Full refund to rider + DA 5 credit |
| System (no driver) | Full refund | Full refund | Full refund |

## Trip Status State Machine

```
REQUESTED → MATCHING → MATCHED → DRIVER_ARRIVING → ARRIVED → IN_PROGRESS → COMPLETED
   ↓           ↓          ↓             ↓              ↓          ↓
[CANCEL]   [CANCEL]   [CANCEL]     [CANCEL]      [CANCEL]   [complete only]
```

Each transition is logged with timestamp for analytics.

### Status Transition Rules

| From | To | Trigger |
|------|-----|---------|
| REQUESTED | MATCHING | Trip created, starting matching |
| MATCHING | MATCHED | Driver accepted the request |
| MATCHED | DRIVER_ARRIVING | Driver en route to pickup |
| DRIVER_ARRIVING | ARRIVED | Driver within 50m of pickup |
| ARRIVED | IN_PROGRESS | Rider tapped "Start Trip" or driver started after 90s |
| IN_PROGRESS | COMPLETED | Driver tapped "End Trip" |
| * | CANCELLED_* | Cancellation rule |
| MATCHING | NO_DRIVER_FOUND | After 5min with no match |

## Ride Matching Rules

1. Distance: only drivers within **5 km** of pickup considered (to start)
2. Vehicle class: driver must serve selected class
3. Status: driver must be `ONLINE` (not on another trip)
4. Offer sequence: dispatch to closest driver → if no accept in 30s → next closest → repeating up to 5 drivers
5. After 5 drivers decline/timeout, mark `NO_DRIVER_FOUND`
6. Same driver can't be offered the same trip twice

## Rating Rules

- Min rating shown: **4.5** for drivers and **4.0** for riders to remain active
- Drivers below **3.0** rating → automatic temporary suspension (7 days)
- Drivers below 4.5 for 30 days → warning, then temporary suspension if unresolved
- Riders below 4.0 → warnings, then temp ban on repeated bad ratings
- Ratings weight: most recent 100 trips only
- Both parties rate within **24h** of trip completion — otherwise rating is missed
- Rating submission triggers driver suspension evaluation

## Promotion Rules

| Type | Behavior |
|------|----------|
| Percentage | X% off fare, capped at promo's `maxDiscount` |
| Fixed | Flat DA amount off fare |
| Free Ride | First trip free (capped at DA 10) |

- One promo per trip
- Promo code is locked once validated, not after trip completion
- Promos cannot stack with first-trip bonuses
- Max uses per user + global enforced

## Wallet Rules

- Wallet top-ups are cash-based and require reconciliation: a rider creates a top-up **request** (PENDING), pays an agent/platform in cash, and the balance is credited only after an admin confirms receipt (`POST /admin/wallet-topups/:id/confirm`). Balance is **never minted without confirmation**.
- Top-up requests are capped at DA 500 each (CASH method only); admins may confirm or reject pending requests (rejections record a reason and never change the balance)
- Drivers can withdraw any amount above DA 0 after trip payout settles
- T+7 days: driver earnings available for withdrawal
- Negative balance on driver wallet blocks new trips until payoff
- Driver earns **75%** of `fareFinal`; platform retains **25%**
- Settlement occurs on cash confirmation (CASH) or instantly (WALLET)

## Cash Payment Rules

- Payment created as PENDING when trip completes with CASH method
- Driver MUST confirm cash receipt via app (`POST /payments/:tripId/confirm`)
- Confirmation credits driver wallet with 75% of fare atomically
- Late confirmations (>24h after trip completion) are tracked for performance scoring
- **15+ unconfirmed payments triggers automatic suspension review** (raised from 5 on 2026-08-25 to accommodate high-volume cash testing and production use)
- Wallet payments require sufficient rider balance (rejected otherwise)
- Payment creation is idempotent (duplicate charges rejected with 422)
- Refunds reverse both rider charge and driver earning atomically
- No external payment gateway — all payments are CASH or WALLET

## Driver Suspension Rules

### Automatic Suspension Triggers

| Condition | Threshold | Action |
|-----------|-----------|--------|
| Low average rating | < 3.0 (over 10+ trips) | Temporary suspension (7 days) |
| Unconfirmed cash payments | **≥ 15** (updated 2026-08-25) | Temporary suspension (7 days) |
| Rider complaints | ≥ 10 (in 30 days) | Temporary suspension (7 days) |
| Cancellation rate (30d) | > 40% (over 20+ trips) | Temporary suspension (7 days) |
| 3rd temporary suspension | cumulative | **Escalation to permanent** |

**Notes:**
- Unconfirmed payment threshold raised from 5 → 15 on 2026-08-25 to reduce false positives during intensive testing and accommodate real-world cash payment workflows
- Rating and cancellation thresholds require minimum trip counts for statistical significance
- All thresholds are configurable in `payments.service.ts`

### Suspension Behavior

- Temporary suspension: driver status → `SUSPENDED_TEMPORARY`, expires after 7 days
- Permanent suspension: driver status → `SUSPENDED_PERMANENT`, requires admin lift
- Suspended drivers are excluded from the matching pool
- Auto-lift: expired temporary suspensions are lifted automatically (cron)
- Admin can manually suspend or lift any suspension
- Suspension evaluation runs on every trip completion
- Each suspension records: reason, triggeredBy, rating/complaints at time of suspension

### Performance Tracking

- `completedTrips30d` / `cancelledTrips30d` — rolling 30-day counters
- `unconfirmedPayments` — decremented on confirmation, incremented on cash trip
- `lateConfirmations` — incremented when confirmation is >24h after completion
- `complaintCount` — incremented by admin/support actions
- `rating` — recalculated on each new rating submission

## Driver Schedule Rules

- Max online hours per day: **12 hours** (enforced)
- Required offline break every **6 consecutive hours** (30 min minimum)
- Friday/Saturday peak demand: driver can opt-in to bonus surge multipliers

## Compliance Rules

- Driver rating minimum: **4.5** stars
- Document expiry check: must re-submit 14 days before expiry
- Background check refresh: annually
- Vehicle age limit: 8 years for Economy, 5 years for Premium, 10 years for XL/Lux

## Related

- [[Trips]]
- [[Pricing]]
- [[Matching]]
- [[Promotions]]
- [[Drivers]]
- [[Wallet]]
