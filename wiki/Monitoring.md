---
title: Monitoring
status: draft
last_updated: 2026-07-11
---

# Monitoring

Health checks, metrics, alerting, logging, distributed tracing.

---

## Health Checks

### Liveness

`GET /health/live` — process is alive. Always 200 if responding.

```json
{ "status": "alive", "timestamp": "2026-01-11T10:00:00Z" }
```

### Readiness

`GET /health/ready` — dependencies are healthy:

```json
{
  "status": "ready",
  "checks": {
    "postgres": "ok",
    "redis": "ok",
    "minio": "ok",
    "photon": "ok"
  },
  "timestamp": "..."
}
```

Returns **503** if any dependency is down.

### Used by

- Kubernetes liveness/readiness probes
- Load balancer (rebalance on 503)
- Monitoring agent

## Metrics (Prometheus)

### Categories

| Category | Examples |
|----------|----------|
| HTTP | `http_requests_total`, `http_request_duration_seconds` |
| Realtime | `socket_connections`, `socket_events_per_sec` |
| Jobs | `queue_jobs_completed_total`, `queue_job_duration_seconds` |
| Business | `trips_completed_total`, `payments_revenue_total` |
| Database | `db_connection_pool_size`, `db_query_duration_seconds` |
| System | `process_cpu_seconds_total`, `nodejs_heap_size_bytes` |

### Endpoint

`GET /metrics` — Prometheus exposition format.

### Custom app metrics

| Metric | Type | Description |
|--------|------|-------------|
| `trips_requested_total` | counter | Trip creation |
| `trips_matched_total` | counter | Successful matches |
| `matching_duration_seconds` | histogram | Time to first offer |
| `active_drivers` | gauge | Online drivers |
| `active_riders` | gauge | Online riders |
| `payment_failures_total` | counter | By provider + reason |

## Logging (Pino)

### Structured logging

```json
{
  "level": "info",
  "time": 1700000000000,
  "service": "ubercole-backend",
  "request_id": "uuid",
  "user_id": "uuid",
  "method": "POST",
  "url": "/api/v1/trips",
  "status": 201,
  "duration_ms": 87,
  "msg": "request completed"
}
```

### Levels

| Level | Use |
|-------|-----|
| `fatal` | App crash imminent |
| `error` | 5xx + unexpected |
| `warn`  | 4xx (validation, rate-limit) |
| `info`  | Normal lifecycle |
| `debug` | Debug-only |
| `trace` | Full payload (debug only) |

### PII Redaction

Pino redact list:

```ts
{ redact: ['password', 'token', 'authorization', '*.passwordHash', 'req.body.creditCard'] }
```

### Aggregation

Pino → stdout → vector.dev → Loki (logs) + Elasticsearch optional.

## Distributed Tracing (OpenTelemetry)

### Stack

- `OpenTelemetry SDK` (Node)
- OTLP exporter → Grafana Tempo

### Traced components

- HTTP requests
- Socket.IO events
- Database queries (Prisma middleware)
- Redis commands
- BullMQ jobs
- External HTTP (Photon, OSRM, etc.)

### Span attributes

| Attribute | Example |
|-----------|---------|
| `trip.id` | clxxxxx |
| `user.id`  | clxxxxx |
| `driver.id` | clxxxxx |
| `payment.method` | CARD |
| `http.route` | /api/v1/trips/:id |

## Real-time Monitoring

### Grafana dashboards

| Dashboard | Indicators |
|-----------|------------|
| API | p50/p95/p99 latency, error rate |
| DB | Active conns, slow queries, locking |
| Cache | Hit/miss, memory |
| Queues | Backlog, retry rate |
| Realtime | Sockets, message throughput |
| Business | Trips/min, GMV, driver graph |
| Errors | by code, by route |

## Alerting (Grafana → PagerDuty)

### Severity Levels

| Sev | Response | Notify |
|-----|----------|--------|
| Sev 1 | Within 15 min | On-call + manager |
| Sev 2 | Within 1 hour | On-call |
| Sev 3 | Within 24 hours | Slack channel |
| Sev 4 | Backlog | Auto-create ticket |

### Alert Rules

| Alert | Condition | Sev |
|-------|-----------|-----|
| `api-5xx-spike` | > 5 errors/sec for 5 min | 1 |
| `api-p99-degraded` | p99 > 1s for 10 min | 2 |
| `db-conn-pool-exhausted` | > 90% utilization 5 min | 1 |
| `socket-disconnect-spike` | > 10% reconnects/sec | 2 |
| `matching-queue-backpressure` | depth > 200 | 1 |
| `photon-down` | 3 consec failures | 2 |
| `osrm-down` | 3 consec failures | 2 |
| `sentry-error-new-class` | new fingerprint | 3 |
| `disk-low` | < 10% free | 3 |

## Synthetic Monitoring

| Job | Frequency |
|-----|-----------|
| POST /auth/login smoke | 1 min |
| Map render check | 5 min |
| Realtime connection check | 1 min |
| Backup verification | daily |

## Uptime Reporting

Public status page: `status.ubercole.com` (V2). For now: internal Grafana dashboard.

## On-Call Runbook

1. Page arrives in PagerDuty → ack within 5 min
2. Open dashboard matching alert
3. Follow runbook in [[IncidentResponse]]
4. Communicate in #incidents Slack
5. After resolution: write incident report

## Related

- [[IncidentResponse]]
- [[PerformanceTargets]]
- [[Architecture]]
- [[APIStandards]]
