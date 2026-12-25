---
tags: [production-readiness, checklist, deployment, velocity, web, mobile]
sources: [deep-project-review-2026-05-02.md, takeover-comprehensive-audit-2026-04-30.md]
created: 2026-05-03
updated: 2026-05-08
---

# Production Readiness

Everything needed before Velocity goes to production. Current overall score: **4/10** (↑ from 3/10).

## Category Scores

| Category | Score | Change | Notes |
|----------|-------|--------|-------|
| Infrastructure | 3/10 | ↑1 | Docker core services running (postgres, redis, backend, admin) |
| Security | 5/10 | — | RS256, refresh token rotation, status checks in place |
| Testing | 5/10 | ↑1 | Genetic sim running against real Flutter apps, non-zero fitness |
| Monitoring | 1/10 | — | No scraping targets exist yet |
| Frontend | 6/10 | ↑1 | Flutter apps build + serve; semantic labels still needed |
| ML Services | 1/10 | — | Missing DB env vars |
| Data | 2/10 | — | Migrations partially applied |
| **Overall** | **4/10** | **↑1** | Target: 8/10 |

## Web/Mobile Readiness: 3/5 (↑ from 1/5)

| Aspect | Score | Detail |
|--------|-------|--------|
| Build | ✅ Working | `flutter pub get` + `flutter build web` produces web artifacts |
| Serve | ✅ Working | customer_app (8082), deliverer_app (8083), merchant_app placeholder (8084) |
| Authentication | ✅ Working | API fallback via `page.evaluate(fetch(...))` authenticates against real backend |
| DOM Accessibility | ❌ Missing | CanvasKit renders to `<canvas>` — no semantic HTML, no `<input>`, no `<button>` |
| Post-Login Interaction | ❌ Blocked | Cannot locate/add-to-cart/place-order via Playwright without DOM elements |

### What Changed (2026-05-08)

- **Build pipeline fixed** — missing pub package cache resolved by running `flutter pub get`
- **All 3 Flutter apps serving** — customer_app (8082), deliverer_app (8083), merchant_app placeholder (8084)
- **Login works end-to-end** — genetic simulation actors authenticate via API fallback against real backend
- **Genetic simulation achieves non-zero fitness** — bestFitness=35 at generation 0 (first non-zero score against real Flutter apps)

### What's Still Needed

1. **Add `Semantics` annotations to Flutter widgets** — expose `aria-label` and `data-testid` attributes so Playwright can locate interactive elements
2. **Create merchant_app** — currently placeholder; needs full Flutter scaffold
3. **Add Dockerfiles for Flutter apps** — currently built and served manually
4. **Add Flutter apps to docker-compose** — for CI/CD and automated test environments

## Infrastructure

- [x] Core Docker services running (postgres, redis, backend, admin)
- [ ] All Docker services running and healthy (4/12 running)
- [ ] Database migration 001 applied (16 core tables)
- [ ] Database migration 002 applied (24 blueprint tables)
- [ ] Database migration 003 applied (dynamic partitions for 2025-2026)
- [ ] Redis adapter for Socket.io (horizontal scaling)
- [ ] OSRM running with Algeria map data
- [ ] Nominatim running with Algeria OSM extract
- [ ] TileServer running with vector tiles
- [ ] Matching Engine container started and healthy
- [ ] Kafka + Zookeeper for event streaming
- [ ] Production Docker Compose with secrets externalized
- [ ] Healthcheck endpoints on all services
- [ ] Kong Gateway deployed OR dead config removed

## Security

- [ ] CORS restricted to specific origins (currently `origin: '*'`)
- [ ] Rate limiting on all endpoints (currently 100 req/15min on /api/ only)
- [ ] WebSocket rate limiting (currently none)
- [x] JWT private key secured (was in repo, now removed)
- [ ] JWT secret rotation plan documented
- [ ] Input validation (Joi) on all endpoints (currently partial)
- [x] SQL injection prevention — parameterized queries
- [x] XSS prevention — helmet headers configured
- [ ] Secrets externalized to Vault or AWS Secrets Manager
- [ ] HTTPS termination at reverse proxy

## Testing

- [ ] Unit tests for all services (currently 22 Jest + 29 Go)
- [ ] Integration tests for API endpoints (mocked DB/Redis)
- [ ] E2E tests for customer→deliverer→merchant flow
- [ ] Load testing with k6 (script exists, not regularly run)
- [x] Genetic simulation running against real apps (non-zero fitness achieved)
- [ ] Genetic simulation passing with fitness > 1500
- [ ] Property-based testing with fast-check
- [ ] Chaos/fault injection testing
- [ ] Security testing
- [x] Pre-commit hooks running

## Frontend — Customer App

- [x] Flutter web app building and serving (port 8082)
- [x] Login via API fallback working
- [ ] Browse merchants and menus (blocked: no semantic labels for Playwright)
- [ ] Place order with COD/digital payment
- [ ] Track delivery in real-time via WebSocket
- [ ] Rate deliverer after delivery
- [ ] Loyalty/rewards display
- [ ] Offline mode with SQLCipher

## Frontend — Deliverer App

- [x] Flutter web app building and serving (port 8083)
- [x] Login via API fallback working
- [ ] Accept/reject dispatch assignments (blocked: no semantic labels)
- [ ] Navigate to pickup with OSRM routing
- [ ] GPS tracking (5s interval)
- [ ] Earnings view and settlement clearing
- [ ] Subscription management

## Frontend — Merchant App

- [x] Placeholder serving on port 8084 (customer_app build)
- [ ] Full Flutter scaffold (directory does not exist)
- [ ] Menu management (CRUD)
- [ ] Order management (accept/reject/prepare)
- [ ] Analytics dashboard
- [ ] Subscription management

## Frontend — Admin Dashboard

- [x] Live KPI cards
- [x] Order management and overrides
- [x] Deliverer management and KYC approval
- [x] Settlement management
- [x] Fraud monitoring with score chips
- [x] Audit log viewer
- [ ] Heat map command center
- [ ] Ad marketplace management

## ML Services

- [ ] ML Demand Forecast connected to database
- [ ] ML Fraud Detection connected to database
- [ ] ML Recommendations container defined in compose
- [ ] Feature Store (Feast) connected
- [ ] ML services receiving real order data via Kafka

## Data

- [ ] Seed OSM data for Algeria
- [ ] Real payment gateway integrated (currently Math.random simulation)
- [ ] Seed data uses real password hashes
- [ ] All partition tables cover current date range

## Related Pages

- [[Genetic Simulation]] — evolutionary testing results and framework
- [[Gap Analysis]] — blueprint vs implementation gaps
- [[Lessons Learned]] — failures and solutions
