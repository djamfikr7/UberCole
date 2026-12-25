---
tags: [production-readiness, checklist, deployment, velocity]
sources: [deep-project-review-2026-05-02.md, takeover-comprehensive-audit-2026-04-30.md]
created: 2026-05-03
updated: 2026-05-06
---

# Production Readiness Checklist

Everything needed before Velocity goes to production. Current score: **3.5/10** (up from 3/10). See [[Deep Project Review 2026-05-02]].

## Infrastructure

- [ ] All Docker services running and healthy (currently 4/17 running)
- [ ] Database migration 001 applied (16 core tables)
- [ ] Database migration 002 applied (24 blueprint tables — subscriptions, fraud, incentives, partitions)
- [ ] Database migration 003 applied (alterations + dynamic partitions for 2025-2026)
- [ ] Redis adapter for Socket.io (enables horizontal scaling)
- [ ] OSRM running with Algeria map data (currently no data file)
- [ ] Nominatim running with Algeria OSM extract (currently no data file)
- [ ] TileServer running with vector tiles (currently empty data dir)
- [ ] Matching Engine container started and healthy
- [ ] Kafka + Zookeeper for event streaming (required by [[ML Pipeline]])
- [ ] Production Docker Compose with secrets externalized
- [ ] Healthcheck endpoints on all services
- [ ] Kong Gateway deployed OR dead config removed

## Security

- [ ] CORS restricted to specific origins (currently `origin: '*'`)
- [ ] Rate limiting on all endpoints (currently 100 req/15min on /api/ only)
- [ ] WebSocket rate limiting (currently none)
- [ ] JWT private key secured (currently loaded from env, was in repo)
- [ ] JWT secret rotation plan documented
- [ ] Input validation (Joi) on all endpoints (currently partial)
- [ ] SQL injection prevention — parameterized queries (currently safe)
- [ ] XSS prevention — helmet headers configured
- [ ] Secrets externalized to Vault or AWS Secrets Manager (currently hardcoded in compose)
- [ ] CORS preflight caching configured
- [ ] HTTPS termination at reverse proxy

## Testing

- [ ] Unit tests for all services (currently 22 Jest + 29 Go)
- [ ] Integration tests for API endpoints (currently mocked DB/Redis)
- [ ] E2E tests for customer→deliverer→merchant flow (not implemented)
- [ ] Load testing with k6 (script exists, not regularly run)
- [ ] Genetic simulation passing with fitness > 1800 (currently 1420 max)
- [ ] Property-based testing with fast-check (not implemented)
- [ ] Chaos/fault injection testing (only in genetic sim)
- [ ] Security testing (no dedicated suite)
- [ ] Pre-commit hooks running all test suites

## Monitoring

- [ ] Prometheus collecting metrics from all services (currently no exporters)
- [ ] Grafana dashboards provisioned as code (currently empty)
- [ ] Jaeger tracing configured with backend instrumentation (currently disconnected)
- [ ] Log aggregation — Loki or ELK stack (currently no logging service)
- [ ] Alerting rules configured (Prometheus Alertmanager)
- [ ] Backend exposes /metrics endpoint with Prometheus format
- [ ] Socket.io events logged for debugging
- [ ] Database query performance monitoring

## Frontend — Customer App

- [ ] Flutter web app connecting to backend (currently zero API calls)
- [ ] Browse merchants and menus
- [ ] Place order with COD/digital payment
- [ ] Track delivery in real-time via WebSocket
- [ ] Rate deliverer after delivery
- [ ] Loyalty/rewards display
- [ ] Family ordering (not built)
- [ ] Offline mode with SQLCipher (not built)

## Frontend — Deliverer App

- [ ] Flutter web app connecting to backend
- [ ] Accept/reject dispatch assignments
- [ ] Navigate to pickup with OSRM routing
- [ ] GPS tracking (5s interval)
- [ ] Earnings view and settlement clearing
- [ ] Heat map display (not built)
- [ ] Subscription management

## Frontend — Merchant App

- [ ] Flutter web app connecting to backend
- [ ] Menu management (CRUD)
- [ ] Order management (accept/reject/prepare)
- [ ] Analytics dashboard
- [ ] Ad campaign manager (not built)
- [ ] Subscription management

## Frontend — Admin Dashboard

- [ ] Live KPI cards
- [ ] Order management and overrides
- [ ] Deliverer management and KYC approval
- [ ] Settlement management and bulk clearing
- [ ] Fraud monitoring with score chips
- [ ] Audit log viewer
- [ ] Heat map command center (not built)
- [ ] Ad marketplace management (not built)

## ML Services

- [ ] ML Demand Forecast connected to database (currently missing DB env vars)
- [ ] ML Fraud Detection connected to database (currently missing DB env vars)
- [ ] ML Recommendations container defined in compose
- [ ] Feature Store (Feast) connected
- [ ] ML services receiving real order data via Kafka

## Data

- [ ] Seed OSM data for Algeria (OSRM extract, Nominatim database)
- [ ] Real payment gateway integrated (currently Math.random simulation)
- [ ] Seed data uses real password hashes (currently placeholder)
- [ ] All partition tables cover current date range

## Current Score Breakdown

| Category | Score | Target |
|----------|-------|--------|
| Infrastructure | 2/10 | 9/10 |
| Security | 5/10 | 8/10 |
| Testing | 4/10 | 8/10 |
| Monitoring | 1/10 | 8/10 |
| Frontend | 5/10 | 9/10 |
| ML Services | 1/10 | 7/10 |
| Data | 2/10 | 8/10 |
| **Overall** | **3/10** | **8/10** |

## Related Pages

- [[Deep Project Review 2026-05-02]] — detailed scoring and gaps
- [[Lessons Learned From Failures]] — what went wrong and why
- [[Implementation Gap Analysis]] — blueprint vs implementation
- [[Architecture Decisions]] — trade-offs that affect readiness
