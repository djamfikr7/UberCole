---
tags: [monitoring, observability, metrics, tracing]
sources: [MotoBike Delivery App Bis.md, docker-compose.yml]
created: 2026-04-29
updated: 2026-04-29
---

# Prometheus Grafana Jaeger Loki

Observability stack for metrics, visualization, tracing, and log aggregation.

| Tool | Port | Purpose | Status |
|---|---|---|---|
| Prometheus | 9090 | Metrics collection, TSDB storage | Config ready, docker-compose active |
| Grafana | 3005 | Dashboards and visualization | Config ready, datasources/dashboards provisioned |
| Jaeger | 16686 | OpenTelemetry distributed tracing | All-in-one container active |
| Loki | 3100 | Log aggregation with Promtail | Config in docker-compose.monitoring.yml |

## Integration
- Backend API: structured logs (Pino → Loki), metrics endpoints needed
- Matching Engine: tracing instrumentation planned, not implemented
- Admin Dashboard: no direct monitoring integration
