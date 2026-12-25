---
title: "Observability"
tags:
  - operations
  - observability
  - monitoring
  - sre
  - ubar
created: 2026-06-21
type: spec
---

# 📈 Observability — UBAR

> Logs, metrics, traces. If you can't see it, you can't fix it.

## 🧱 The Three Pillars

### 📜 Logs
- **Sentry** for app errors and breadcrumbs.
- **Logflare** for structured app + Edge Function logs.
- **Supabase Logs** for Postgres slow query log, auth events, realtime disconnects.

### 📊 Metrics
- **PostHog** for product analytics (events, funnels).
- **Grafana Cloud** (free tier) for infra metrics — pulling from Supabase's Prometheus endpoint.
- **Sentry Performance** for client transactions.

### 🌐 Traces
- **Sentry Tracing** spans from client → Edge Function → Postgres.
- **OpenTelemetry** OTLP exporter from Edge Functions.

## 🎯 Top 10 Metrics (the Golden Signals)

| Metric | Source | Alert |
|---|---|---|
| **Driver inbound time-to-glass** | Custom event | p95 > 2 s |
| **Rider app cold start** | Sentry perf | p95 > 3 s |
| **Realtime disconnects / min** | Logflare | > 50 / min |
| **API error rate** | Sentry | > 1% in 5 min |
| **Active drivers online** | PostHog `drivers_online` | < 100 in city |
| **Rides INSERTed / min** | PostHog `ride_requested` | anomaly band ± 3 σ |
| **Surge multiplier (avg per cell)** | Postgres view | > 2.5 |
| **Distance Matrix latency** | Custom event | p95 > 1 s |
| **DB CPU** | Supabase metrics | > 80% for 10 min |
| **DB connections** | Supabase metrics | > 80% of pool |

## 📋 Dashboards

### `Rider Health`
- Cold start, screen render times, API errors by screen.
- Map render FPS.

### `Driver Health`
- App background/foreground ratio (proxy for stale drivers).
- Heartbeat freshness distribution.
- Reconnect rate.

### `Dispatch Health`
- Avg matching latency (INSERT → accepted).
- 10 s accept window miss rate.
- Active channels count per cell.

### `Backend Health`
- Edge Function p50/p95/p99 latency.
- Postgres slow queries.
- RLS policy violation errors.

### `Pricing Health`
- Surge distribution histogram per cell.
- Distance Matrix quota used vs. cap.

## 📣 Alerts

| Alert | Condition | Notify |
|---|---|---|
| **Realtime down** | Realtime events = 0 for 60 s | on-call Slack |
| **Surge stuck** | multiplier = 3.0 for 30 min | ops Slack |
| **Edge Function failure** | 5xx > 5% for 5 min | on-call |
| **Driver pool empty** | supply = 0 in any cell for 5 min | ops Slack |
| **DB CPU high** | > 80% for 10 min | on-call |

## 🛠️ Log Schema

All structured logs follow:

```json
{
  "ts":        "2026-06-22T12:34:56.789Z",
  "level":     "info|warn|error",
  "service":   "rider-app|driver-app|edge-fn|db",
  "trace_id":  "uuid",
  "user_id":   "uuid|null",
  "ride_id":   "uuid|null",
  "event":     "ride_requested|ride_accepted|...",
  "data":      { ... }
}
```

## 📥 Sample Event — Ride Requested

```ts
// From rider app
log('info', 'ride_requested', {
  ride_id: ride.id,
  tier: tier.slug,
  distance_km: 18.7,
  surge: 1.0,
  price: 3450,
});
```

## 🧪 Synthetic Monitoring

- A "ghost rider" Cypress script every 60 s that logs in, types a destination, and screenshots the result.
- A "ghost driver" script that goes online and waits; checks the realtime channel.

## 🔁 On-Call Rotation

- 1-week shifts, starting Monday 09:00 WAT.
- Runbook: [[../80-operations/02-runbooks|coming soon]].

## 🔗 Related

- [[70-security/01-threat-model]]
- [[../20-architecture/01-system-overview]]