---
title: Drivers
status: implemented
last_updated: 2026-07-25
parent_module: Drivers
---

# Drivers

Driver onboarding, online status, earnings, performance monitoring, and automated suspension system.

---

## Overview

The Drivers module manages the full driver lifecycle: registration, vehicle management, availability status, location tracking, earnings/wallet, performance scoring, and an automated suspension system that escalates from temporary to permanent based on behavioral thresholds.

References: [[../../Architecture]] · [[../../BusinessRules]] · [[CashPayments]] · [[Wallet]]

## Driver Status State Machine

```
                    ┌─────────────────────────────────────┐
                    │                                     │
                    ▼                                     │
OFFLINE ──→ AVAILABLE ──→ BUSY ──→ AVAILABLE             │
    ▲           │                                         │
    │           ▼                                         │
    │     SUSPENDED_TEMPORARY ──(expiry/auto-lift)──→ OFFLINE
    │           │
    │           ▼ (3rd temporary suspension)
    │     SUSPENDED_PERMANENT
    │           │
    └───────────┘ (admin lift only)
```

### Status Values

| Status | Description |
|--------|-------------|
| `OFFLINE` | Not accepting rides |
| `AVAILABLE` | Online, eligible for matching |
| `BUSY` | Currently on a trip |
| `SUSPENDED_TEMPORARY` | Auto-suspended (7 days default), auto-lifts on expiry |
| `SUSPENDED_PERMANENT` | Permanently suspended, requires admin intervention |

## Performance Monitoring

### Tracked Metrics (on DriverProfile)

| Field | Type | Description |
|-------|------|-------------|
| `rating` | Float | Average rider rating (0-5) |
| `totalTrips` | Int | Lifetime completed trips |
| `completedTrips30d` | Int | Completed trips in last 30 days |
| `cancelledTrips30d` | Int | Cancelled trips in last 30 days |
| `unconfirmedPayments` | Int | Cash payments not yet confirmed |
| `lateConfirmations` | Int | Payments confirmed >24h after completion |
| `complaintCount` | Int | Total rider complaints filed |
| `totalEarnings` | Decimal | Lifetime earnings |

### Performance Endpoint

`GET /api/v1/drivers/me/performance` returns:

```json
{
  "driverId": "...",
  "rating": 4.2,
  "totalTrips": 150,
  "completedTrips30d": 45,
  "cancelledTrips30d": 3,
  "cancellationRate": 0.0625,
  "unconfirmedPayments": 1,
  "lateConfirmations": 2,
  "complaintCount": 0,
  "totalEarnings": "1250.50",
  "suspensionHistory": [...],
  "isSuspended": false,
  "currentSuspension": null
}
```

## Suspension System

### Automatic Triggers

| Condition | Threshold | Action |
|-----------|-----------|--------|
| Low rating | < 3.0 | Temporary suspension |
| Unconfirmed payments | ≥ 5 | Temporary suspension |
| Complaints | ≥ 10 | Temporary suspension |
| Cancellation rate | > 40% | Temporary suspension |
| 3rd temporary suspension | cumulative | **Escalation to permanent** |

### Suspension Configuration

```typescript
TEMPORARY_SUSPENSION_DAYS = 7
ESCALATION_TO_PERMANENT_COUNT = 3
LOW_RATING_THRESHOLD = 3.0
UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD = 5
COMPLAINT_SUSPENSION_THRESHOLD = 10
LATE_CONFIRMATION_THRESHOLD_HOURS = 24
```

### Suspension Model

```prisma
model DriverSuspension {
  id                   String         @id @default(cuid())
  driverId             String
  type                 SuspensionType  // TEMPORARY | PERMANENT
  reason               String
  triggeredBy          String          // "SYSTEM" | admin userId
  startedAt            DateTime       @default(now())
  expiresAt            DateTime?      // null for permanent
  liftedAt             DateTime?
  liftedBy             String?
  ratingAtSuspension   Float?
  complaintsAtSuspension Int?
}
```

### Suspension Lifecycle

```
Trigger detected (trip completion, admin action)
     │
     ├── evaluateSuspension() → checks all thresholds
     │
     ├── applySuspension()
     │     ├── Creates DriverSuspension record
     │     ├── Sets driver status to SUSPENDED_TEMPORARY/PERMANENT
     │     └── Sets expiresAt (now + 7 days for temporary)
     │
     ├── Auto-lift (processExpiredSuspensions)
     │     └── Cron: lifts temporary suspensions past expiresAt
     │
     └── Admin lift
           └── POST /admin/drivers/:id/lift-suspension
```

## API Endpoints

### Driver-Facing

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/drivers/register` | Register as driver |
| GET | `/api/v1/drivers/me` | Get own profile |
| PATCH | `/api/v1/drivers/me/status` | Update availability |
| POST | `/api/v1/drivers/me/location` | Report GPS location |
| GET | `/api/v1/drivers/me/earnings` | Earnings summary |
| GET | `/api/v1/drivers/me/performance` | Full performance metrics |
| GET | `/api/v1/drivers/me/pending-payments` | Unconfirmed cash payments |
| GET | `/api/v1/drivers/me/suspension` | Current suspension status |
| GET | `/api/v1/drivers/me/vehicles` | List vehicles |
| POST | `/api/v1/drivers/me/vehicles` | Add vehicle |

### Admin-Facing

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/admin/drivers` | List all drivers |
| GET | `/api/v1/admin/drivers/suspended` | List suspended drivers |
| GET | `/api/v1/admin/drivers/:id/performance` | Driver performance detail |
| POST | `/api/v1/admin/drivers/:id/suspend` | Manually suspend driver |
| POST | `/api/v1/admin/drivers/:id/lift-suspension` | Lift suspension |

## Service Layer

### `driver-suspension.service.ts`

| Function | Purpose |
|----------|---------|
| `evaluateSuspension(prisma, driverProfileId)` | Check all thresholds, return violations |
| `applySuspension(prisma, driverProfileId, type, reason, triggeredBy)` | Create record + update status |
| `liftSuspension(prisma, suspensionId, liftedBy)` | Lift + restore to OFFLINE |
| `checkAndApplyAutoSuspension(prisma, driverProfileId)` | Evaluate + apply if needed |
| `getDriverPerformance(prisma, driverProfileId)` | Full metrics + history |
| `processExpiredSuspensions(prisma)` | Auto-lift expired temporaries |

## Integration Points

- **Trip completion** → increments `completedTrips30d`, triggers `checkAndApplyAutoSuspension()`
- **Cash payment confirmation** → decrements `unconfirmedPayments`, tracks late confirmations
- **Rating submission** → recalculates driver `rating` average
- **Matching worker** → excludes `SUSPENDED_*` drivers from matching pool

## Testing

- Unit: Suspension threshold evaluation, escalation logic, expiry processing
- E2E: `tests/e2e/run-e2e.ts` — Scenario 3 (Admin Oversight) + Scenario 4 (Driver Performance)

## Related

- [[CashPayments]] — unconfirmed payments trigger suspension
- [[Matching]] — suspended drivers excluded from matching
- [[Wallet]] — earnings accumulation
- [[../../BusinessRules]] — suspension policy
