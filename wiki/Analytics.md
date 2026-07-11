---
title: Analytics
status: draft
last_updated: 2026-07-11
---

# Analytics

Key metrics, event tracking, dashboards, and business intelligence.

---

## Event Taxonomy

### User Actions (Rider)

| Event | Properties |
|-------|-----------|
| `rider.signed_up` | role, locale, referral_source |
| `rider.logged_in` | method (email/phone) |
| `rider.searched_location` | query, result_count |
| `rider.requested_trip` | vehicle_type, fare_estimate |
| `rider.cancelled_trip` | reason, time_after_request |
| `rider.rated_driver` | score |
| `rider.tipped_driver` | amount, currency |
| `rider.wallet_topup` | amount, payment_method |
| `rider.opened_support` | category |

### Driver Actions

| Event | Properties |
|-------|-----------|
| `driver.come_online` | zone |
| `driver.go_offline` | reason |
| `driver.accepted_trip` | trip_id, time_to_accept_sec |
| `driver.declined_trip` | reason |
| `driver.completed_trip` | duration_sec, distance_km |
| `driver.received_earning` | amount, currency |
| `driver.withdrawal` | amount, method |

### Admin Actions

| Event | Properties |
|-------|-----------|
| `admin.driver_approved` | driver_id |
| `admin.driver_rejected` | reason |
| `admin.promo_created` | code, value |
| `admin.support_resolved` | ticket_id, time_to_resolve |

## Tracking Implementation

### Backend: emit event alongside business action

```ts
// apps/backend/src/events/analytics.ts
import { queues } from './queues';
export async function track(event: string, properties: Record<string, any>, userId?: string) {
  await queues.analytics.add('event', { event, userId, properties, ts: new Date() });
}
```

### Schema

```ts
type AnalyticsEvent = {
  event: string;
  userId?: string;
  properties: Record<string, any>;
  ts: Date;
};
```

Stored in `analytics_event` Postgres table + exported to data warehouse.

## Key Metrics Dashboard (Grafana + BI)

### Rider KPIs

| Metric | Window | Goal |
|--------|--------|------|
| DAU | daily | grows +5% WoW |
| New signups | daily | grows +10% MoM |
| Trips per active user | weekly | ≥ 3 |
| Trip completion rate | weekly | > 92% |
| Average fare | weekly | stable + market specific |
| Cancellation rate | weekly | < 8% |
| Repeat trip (24h) % | daily | > 30% |

### Driver KPIs

| Metric | Goal |
|--------|------|
| Active drivers per hour | trends with demand |
| Acceptance rate | > 70% |
| Utilization (online hours / 24h) | 30% |
| Avg earnings per online hour | baseline + epsilon |
| Cancellation rate | < 4% |

### Revenue KPIs

| Metric | Goal |
|--------|------|
| GMV (gross) | grow monthly |
| Platform take rate | 20-25% |
| Net revenue | > 0 |
| ARPDAU | > market median |

## Cohort Analysis

### User Cohorts by Signup Week

| Metric | W0 | W1 | W4 | W8 |
|--------|----|----|----|-----|
| Retention | 100% | 40% | 25% | 18% |
| Trips | 1.2 | 2.0 | 3.5 | 4.5 |

Track across all key onboarding milestones.

## Funnel

```
Visit signup → start registration → complete → first trip
   100%           70%                 55%         35%
```

Each step instrumented to identify drop-offs.

## A/B Test Framework

- Flag service in `packages/utils`
- Test assignment by userId hash
- Auto-instrumented events
- Decision dashboard (pre-registered hypothesis, success criteria)

## Attribution

- First-touch vs last-touch
- Channel: organic, paid_social, paid_search, referral
- Promo-track by code

## Data Warehouse

V2 target: Postgres data → dbt → ClickHouse for high-concurrency dashboards.

V1 just ships:
- `analytics_event` table
- Aggregated views (`daily_active_users`, `trip_stats_daily`)
- Direct Grafana queries

## Privacy Considerations

| Item | Approach |
|------|----------|
| User-level export | GDPR compliant (CCPA too) |
| User-level delete | Hard delete events after 13 months |
| PII hashed | `user.id` hashed if joined with paid data |
| Consent | Per-marketing-communication opt-in |

## Reporting Cadence

| Report | Frequency | Audience |
|--------|-----------|----------|
| Daily ops snapshot | daily | ops team |
| Weekly business | weekly | execs + product |
| Monthly board-ready | monthly | leadership |
| Quarterly cohort review | quarterly | leadership |

## Real-time / Live Dashboard

Live trip counter on admin landing page:
- Active trips (last 60s accepted)
- Active drivers online right now
- Active riders in app
- New support tickets

## Related

- [[Modules/Analytics]]
- [[Monitoring]]
- [[NonFunctionalRequirements]]
