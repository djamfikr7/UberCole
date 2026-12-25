---
tags: [monitoring, websocket, dashboard, real-time, observability]
sources: [tests/web/genetic-simulation/src/reporting/, backend/src/realtime/socket.js]
created: 2026-05-02
updated: 2026-05-02
---

# Monitoring Architecture

How the [[Velocity Platform]] monitoring and real-time event systems work — from backend logging to the genetic simulation dashboard.

## Real-Time WebSocket Event Bus

### Backend Socket.io Server (`backend/src/realtime/socket.js`)

The backend runs a Socket.io server attached to the Express HTTP server:

```
Client (Flutter/React)
    │
    │── WebSocket connect (JWT auth)
    │
    ▼
Socket.io Server (port 3000)
    │
    ├── Middleware: JWT verification
    │   └── Verifies token, loads user from DB
    │
    ├── Room Management
    │   ├── user:{userId}     — personal notifications
    │   ├── role:{role}       — role-based broadcasts
    │   └── order:{orderId}   — order-specific updates
    │
    ├── Deliverer Events
    │   ├── location:update   — GPS tracking (5s interval)
    │   ├── order:accept      — accept dispatch (with optimistic lock)
    │   └── disconnect        — set offline status
    │
    └── Order Events
        ├── subscribe:order   — join order room
        └── order:status      — update status (with optimistic lock)
```

### Event Types

| Event | Direction | Payload | Optimistic Lock |
|-------|-----------|---------|-----------------|
| `order:update` | Server→Client | `{orderId, status, delivererLocation, progress, eta}` | — |
| `order:accepted` | Server→Client | `{orderId}` | — |
| `order:error` | Server→Client | `{orderId, error}` | — |
| `location:update` | Client→Server | `{lat, lng, accuracy, speed, heading, battery_level, order_id}` | — |
| `order:accept` | Client→Server | `{orderId}` | ✅ `WHERE status=confirmed` |
| `order:status` | Client→Server | `{orderId, status}` | ✅ `WHERE status=$3` |
| `subscribe:order` | Client→Server | `orderId` | — |

## Backend API Logging Interceptor

### Request Logging (Morgan)

```javascript
app.use(morgan('dev'));  // Logs: METHOD URL STATUS RESPONSE_TIME
```

### Health Check Endpoint

```
GET /health → { status: 'ok'|'degraded', db: bool, redis: bool }
```

### Error Handler Middleware

All errors flow through `middleware/errorHandler.js` which:
- Catches unhandled errors
- Returns standardized error responses
- Logs to console (no structured logging to Loki)

### What's Missing

| Feature | Blueprint | Actual |
|---------|-----------|--------|
| Structured logging (Pino) | Required | ❌ Console.log only |
| Loki log aggregation | Required | ❌ Not deployed |
| OpenTelemetry traces | Required | ❌ No instrumentation |
| Prometheus /metrics | Required | ❌ No metrics endpoint |
| Request ID tracking | Required | ❌ Not implemented |
| Slow query logging | Required | ❌ Not implemented |

## Playwright Simulation Event Capture

### Event Bus Architecture (`tests/web/genetic-simulation/src/reporting/event-bus.ts`)

The genetic simulation uses a singleton EventEmitter pattern:

```
Evolution Loop
    │
    ├── Scenario Executor (Playwright)
    │   ├── Each step emits events
    │   ├── Fault injector emits events
    │   └── Result collector emits events
    │
    ▼
EvolutionEventBus (singleton)
    │
    ├── Event Types:
    │   ├── generation_start    — new generation beginning
    │   ├── generation_complete — generation stats (best/avg/worst fitness)
    │   ├── chromosome_start    — individual test starting
    │   ├── chromosome_complete — test result (pass/fail, duration)
    │   ├── step_start          — individual action starting
    │   ├── step_complete       — action result
    │   ├── fault_injected      — fault type + target
    │   ├── bug_found           — anomaly details
    │   └── evolution_complete  — final summary
    │
    ├── Listeners:
    │   ├── Dashboard Server (SSE)
    │   ├── Report Generator
    │   └── Logger
    │
    └── Output:
        ├── Console (real-time)
        ├── JSON reports (per generation)
        └── HTML dashboard (SSE stream)
```

## Pop-Up Notification System

The monitoring dashboard (`tests/web/genetic-simulation/src/reporting/dashboard.html`) implements a toast notification system:

### Toast Types

| Type | Color | Trigger | Duration |
|------|-------|---------|----------|
| `info` | Blue (#58a6ff) | Generation start, step events | 5s auto-dismiss |
| `success` | Green (#3fb950) | Generation complete, chromosome pass | 5s auto-dismiss |
| `warning` | Yellow (#d29922) | Fault injected, connection issues | 5s auto-dismiss |
| `critical` | Red (#f85149) | Bug discovered, uncaught exception | 5s auto-dismiss |

### Dashboard Components

| Panel | Content | Update Frequency |
|-------|---------|-----------------|
| **Sidebar** | Evolution stats (generation, fitness, diversity, bugs, mutation rate) | Per event |
| **Fitness Trajectory** | Canvas chart — best/avg/worst over generations | Per generation |
| **Actor Activity Heatmap** | Canvas bar chart — action distribution by actor | Per step |
| **Recent Bugs** | Scrollable list — last 20 bugs with generation tag | Per bug |
| **Chromosome Log** | Scrollable list — pass/fail with duration | Per chromosome |
| **Activity Log** | Scrollable list — real-time actor actions | Per event |

### SSE Connection

```javascript
const evtSource = new EventSource('/events');
evtSource.onmessage = (e) => handleEvent(JSON.parse(e.data));
evtSource.onerror = () => showToast('Connection lost', 'warning');
```

## Service Health Monitoring

### Current State

| Service | Healthcheck | Metrics | Logging |
|---------|-------------|---------|---------|
| PostgreSQL | ✅ `pg_isready` | ❌ No exporter | ❌ |
| Redis | ❌ None | ❌ No exporter | ❌ |
| Backend | ❌ None | ❌ No /metrics | Morgan (console) |
| Matching Engine | ❌ None | ❌ No /metrics | ❌ |
| ML Demand | ❌ None | ❌ No /metrics | ❌ |
| ML Fraud | ❌ None | ❌ No /metrics | ❌ |
| Admin | ❌ None | ❌ No /metrics | ❌ |

### Prometheus Configuration (Not Running)

`infrastructure/prometheus/prometheus.yml` scrapes:
- `postgres-exporter:9187` — ❌ container doesn't exist
- `redis-exporter:9121` — ❌ container doesn't exist
- `node-exporter:9100` — ❌ container doesn't exist
- `backend:3000/metrics` — ❌ no metrics endpoint

### Grafana Configuration (Not Running)

- Datasources: Prometheus (configured), Loki (configured, no service)
- Dashboards: Empty directory — no JSON files

## Recommended Monitoring Stack

To reach blueprint spec, deploy:

1. **postgres-exporter** — Prometheus metrics for PostgreSQL
2. **redis-exporter** — Prometheus metrics for Redis
3. **node-exporter** — System metrics
4. **Backend /metrics** — Add prom-client middleware to Express
5. **Matching Engine /metrics** — Add Prometheus handler to Go service
6. **Loki** — Log aggregation
7. **Promtail** — Log shipper from containers to Loki
8. **Grafana dashboards** — JSON files for each service
9. **Alert rules** — Prometheus alerting rules for critical thresholds
