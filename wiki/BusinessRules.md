---
title: Business Rules
status: draft
last_updated: 2026-07-11
---

# Business Rules

Core business logic rules governing the platform. All implementation MUST conform to these rules.

---

## Pricing Rules

### Base Fare Structure

| Component | Description | Example |
|-----------|-------------|---------|
| Base Fare | Fixed starting amount | $1.50 |
| Distance Rate | Per kilometer | $0.85/km |
| Time Rate | Per minute spent on trip | $0.18/min |
| Booking Fee | Fixed fee per trip | $1.00 |
| Minimum Fare | Floor price | $3.00 |
| Surge Multiplier | Demand-based multiplier | 1.0x – 3.0x |

**MVP Formula:** `Fare = (Base + Distancekm×DistanceRate + TimeMin×TimeRate) × Surge × (1 - PromoDiscount)`

### Vehicle Class Pricing Tiers

| Class | Base | Per km | Per min | Min Fare |
|-------|------|--------|---------|----------|
| Economy | $1.50 | $0.85 | $0.18 | $3.00 |
| Comfort | $2.00 | $1.10 | $0.25 | $4.00 |
| Premium | $3.00 | $1.75 | $0.45 | $6.00 |
| XL | $2.50 | $1.45 | $0.30 | $5.00 |
| Lux | $5.00 | $2.50 | $0.75 | $10.00 |
| Bike | $1.00 | $0.40 | $0.10 | $2.00 |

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
| Driver | Full refund to rider | Full refund to rider | Full refund to rider + $5 credit |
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
- Drivers below 4.5 for 30 days → temporary suspension
- Riders below 4.0 → warnings, then temp ban on repeated bad ratings
- Ratings weight: most recent 100 trips only
- Both parties rate within **24h** of trip completion — otherwise rating is missed

## Promotion Rules

| Type | Behavior |
|------|----------|
| Percentage | X% off fare, capped at promo's `maxDiscount` |
| Fixed | Flat $$ off fare |
| Free Ride | First trip free (capped at $10) |

- One promo per trip
- Promo code is locked once validated, not after trip completion
- Promos cannot stack with first-trip bonuses
- Max uses per user + global enforced

## Wallet Rules

- Riders can top up any amount up to $500/day
- Drivers can withdraw any amount above $0 after trip payout settles
- T+7 days: driver earnings available for withdrawal
- Negative balance on driver wallet blocks new trips until payoff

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
