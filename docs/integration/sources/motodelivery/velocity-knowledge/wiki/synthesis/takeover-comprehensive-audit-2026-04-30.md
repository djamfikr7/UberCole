---
tags: [audit, critical, takeover, docker, auth, services, lifecycle]
sources: [takeover-audit-2026-04-30.md, IMPLEMENTATION_STATUS.md, docker-compose.yml]
created: 2026-04-30
updated: 2026-04-30
---

# Takeover Comprehensive Audit 2026-04-30

Full-platform audit after TRAE IDE handover. Combines Docker infrastructure, auth/security, service wiring, and lifecycle simulation findings from 4 parallel agents.

## Severity Summary

| Severity | Count | Domains |
|----------|-------|---------|
| CRITICAL | 12 | Auth, Docker, Lifecycle, DB |
| HIGH | 14 | Auth, Docker, Services, DB |
| MEDIUM | 8 | Docker, Services |
| LOW | 7 | Docker, ML |

---

## CRITICAL Issues (Platform Non-Functional)

### C1. OTP Double-Generation + Response Leak
**File:** `backend/src/routes/auth.js:59-62`

The `/auth/otp/send` endpoint calls `authService.sendOTP()` which generates and stores an OTP in Redis, then **immediately overwrites it** with a different random OTP on line 61. Additionally, the OTP is returned in the API response (line 62), making it accessible to anyone — a production security disaster.

### C2. Auth Middleware Does Not Check User Status
**File:** `backend/src/middleware/auth.js:12-14`

Suspended, banned, or `pending_kyc` users can access all authenticated endpoints. The `authenticate` middleware only verifies the JWT and checks user existence, not `status`.

### C3. No Refresh Token Revocation
**File:** `backend/src/services/authService.js:60-77`

`refreshAccessToken()` verifies the JWT signature but never checks the `refresh_tokens` table. Stolen refresh tokens work for 7 days with no revocation mechanism. The `refresh_tokens` table exists in schema but is never written to or read from.

### C4. Payment Service processSettlementPayout Signature Mismatch
**File:** `backend/src/routes/payments.js:64` vs `backend/src/services/paymentService.js:110`

Route calls: `processSettlementPayout(deliverer_id, amount, method)` — 3 positional args
Service expects: `processSettlementPayout(delivererId, settlementId, amount)` — 3 positional args with different meaning

This will cause `settlementId` to receive the `amount` value and `amount` to receive `method` string, corrupting wallet transactions.

### C5. Private RSA Key Committed to Repository
**Files:** `backend/keys/private.pem`, `backend/keys/public.pem`

The RS256 private key is in the source tree. Must be rotated, removed from VCS, and loaded via env vars (the code already supports `JWT_PRIVATE_KEY` base64 env var).

### C6. Missing OSRM and Nominatim Containers
**File:** `docker-compose.yml:47-48`

Backend env vars `OSRM_BASE_URL: http://osrm:5000` and `NOMINATIM_BASE_URL: http://nominatim:8080` reference services that don't exist. All routing/geocoding calls fail with connection refused.

### C7. Partition Tables Out of Date (13+ Months Missing)
**File:** `database/migrations/002_blueprint_schema.sql:180-185, 491-496`

`zone_demand_history` and `order_events` are `PARTITION BY RANGE (recorded_at)` with partitions only for Jan–Mar 2025. All inserts after March 2025 fail with "no partition of relation found for row". This breaks:
- Real-time demand tracking → [[ML Demand Forecast]] cannot store predictions
- Order event logging → analytics pipeline dead

### C8. Order Dispatch Flow Not Wired
**File:** `backend/src/routes/orders.js:75`

After order creation and auto-confirm, there is **no call to the matching engine** (`http://matching-engine:3001/dispatch`). Orders stay in `confirmed` status forever with no deliverer assignment. The entire marketplace flow breaks here.

### C9. Kong Gateway Config Dead Code
**File:** `infrastructure/kong/kong.yml`

Kong routes traffic to microservices (`user-service:3000`, `order-service:3000`, `payment-service:3002`, etc.) that don't exist. The actual backend is a single monolith at `backend:3000`. If Kong were deployed, all routes except matching-engine and ML services would fail.

### C10. WebSocket order:accept and order:status Bypass Optimistic Locking
**File:** `backend/src/realtime/socket.js:67, 87-95`

The REST endpoint `PUT /orders/:id/status` uses `WHERE status = $3` for optimistic locking, but the WebSocket handlers do direct `UPDATE` without status check. This allows race conditions where two deliverers could accept the same order.

### C11. Prometheus Targets Non-Existent Exporters
**File:** `infrastructure/prometheus/prometheus.yml:39-46`

Scrapes `postgres-exporter:9187`, `redis-exporter:9121`, `node-exporter:9100` — none exist. All targets permanently "down".

### C12. Docker Compose Migration Double-Execution Risk
**Files:** `docker-compose.yml:14` (mounts migrations to initdb.d) and `docker-compose.yml:60` (npm run migrate)

Both PostgreSQL init and Node.js migration script run the same `.sql` files. `001_init.sql` uses plain `CREATE TABLE` without `IF NOT EXISTS`, so the second execution fails.

---

## HIGH Issues (Service Degradation / Security Gaps)

### H1. Seed Data Bcrypt Hashes Placeholder
**File:** `database/seeds/001_seed.sql`

SQL has `$2b$10$hash` and `$2b$10$YourHashedPasswordHere`. The Node.js seed script (`backend/src/scripts/seed.js`) does regex replacement at runtime, so `npm run seed` works. But the SQL alone is broken if loaded directly.

### H2. No Redis Adapter on Socket.io
**File:** `backend/src/realtime/socket.js`

Plain `new Server(httpServer)` with no Redis adapter. WebSocket state is local to one process — breaks under horizontal scaling.

### H3. ML Services Missing DB Config
**File:** `docker-compose.yml:90-94, 107-109`

`ml-demand` and `ml-fraud` only have `DB_HOST` and `DB_PASSWORD` — missing `DB_PORT`, `DB_NAME`, `DB_USER`.

### H4. No Healthchecks on Non-Postgres Services
**File:** `docker-compose.yml`

Only `postgres` has a healthcheck. Redis, backend, matching-engine, ML services, admin all lack healthchecks. No readiness detection, no unhealthy recovery.

### H5. Redis depends_on service_started (Not service_healthy)
**File:** `docker-compose.yml:58-59`

Backend could attempt Redis connections before Redis is ready.

### H6. Suspicious Auth.js Inline Imports
**File:** `backend/src/routes/auth.js:74-78`

OTP verify endpoint does inline `require('../config/database')` and `require('../utils/jwt')` instead of using the module-level imports. Different code path than login — potential inconsistencies.

### H7. CORS Set to Origin Wildcard
**File:** `backend/src/server.js:30`

`cors: { origin: '*' }` — should be restricted to known frontend origins in production.

### H8. No Auto-Suspension at Penalty Threshold
**File:** `backend/src/services/ratingService.js`

Penalty points are tracked but no code automatically suspends deliverers at 10 points per blueprint.

### H9. Deliverer KYC Submission Endpoint Missing
**File:** `backend/src/routes/users.js` or `deliverers.js`

No dedicated endpoint for deliverers to submit KYC documents. The `kyc_verifications` table exists but there's no POST route to create a KYC verification.

### H10. Merchant Menu CRUD Missing from Active Routes
**File:** `backend/src/routes/merchants.js`

Previous audit added menu CRUD but these may not be in the current code. Needs verification.

### H11. Monitoring Compose External Network Mismatch
**File:** `infrastructure/docker-compose.monitoring.yml:184-185`

Declares `velocity_network` as external with `name: motodelivery_default`, but main compose defines no explicit networks. If project name differs, monitoring stack fails.

### H12. Grafana Dashboards Directory Empty
**File:** `infrastructure/grafana/dashboards.yml` references dashboard JSON files that don't exist.

### H13. Jaeger Not Connected to Any Service
**File:** `docker-compose.yml` — no service has OpenTelemetry/Jaeger env vars in the active compose. The matching-engine config defaults to Jaeger URL but it's not set.

### H14. Admin Dashboard Uses Dev Server
**File:** `admin_dashboard/Dockerfile:7`, `docker-compose.yml:136`

Runs `npm run dev -- --host` (Vite dev server) — not production-suitable.

---

## MEDIUM Issues (Functional Gaps / Inconsistencies)

### M1. paymentService.processDigitalPayment Uses Math.random()
5% random failure rate. No real payment gateway integration.

### M2. ml-recommendations Service Missing from Active Compose
Code exists at `ml/recommendations/api.py` but no container in `docker-compose.yml`.

### M3. Kafka + Zookeeper Missing from Active Compose
Listed in requirements.txt (`kafka-python`, `flink-ml-python`) but no containers.

### M4. Grafana Loki Datasource Configured But No Loki Service
Datasource will show as unhealthy.

### M5. Tileserver Empty Data Directory
`docker/osm-data/` is empty. Tileserver starts but serves no tiles.

### M6. Prometheus Alert Rules Directory Missing
`infrastructure/prometheus/alerts/` does not exist.

### M7. pytorch Wrong PyPI Package Name
`ml/requirements.txt:8` — should be `torch`, not `pytorch`. `flink-ml-python` is also not standard PyPI.

### M8. No .env or .env.example File
No environment templates for onboarding new developers.

---

## LOW Issues

### L1. Compose version `3.8` deprecated (V2 ignores it)
### L2. No restart policies on application services
### L3. ML Dockerfile EXPOSEs all 3 ports regardless of service
### L4. Backend volume anonymous node_modules trick is fragile
### L5. No WebSocket rate limiting
### L6. SQL injection review — all queries use parameterized $1/$2 (clean)
### L7. Helm chart variables need alignment

---

## Lifecycle Simulation Break Points

### Customer Journey: 4 Critical Breaks

1. **No dispatch call after order creation** → orders never reach deliverers (C8)
2. **No deliverer auto-assignment** → matching engine never invoked
3. **Order rating doesn't update deliverer profile rating** → `ratingService.submitDelivererRating()` creates record but doesn't recalculate `deliverer_profiles.rating`
4. **No payment processing on order creation** → payment_status stays 'pending' unless manually triggered

### Deliverer Journey: 3 Critical Breaks

1. **No KYC submission endpoint** → deliverers can't become verified
2. **No admin KYC approval endpoint** (verified) → must check admin.js
3. **Settlement payout broken** → processSettlementPayout signature mismatch (C4)

### Merchant Journey: 2 Critical Breaks

1. **No ad campaign CRUD** → schema exists, no route or service
2. **No priority delivery / skip-queue** → not implemented

### Admin Journey: 1 Break

1. **Fraud score viewing works** but **no auto-action** on high scores

---

## Priority Fix Order

| # | Issue | Impact | Effort |
|---|-------|--------|--------|
| 1 | Wire dispatch call in orders.js after confirm | Marketplace dead without it | Low |
| 2 | Fix OTP double-generation + remove from response | Security critical | Low |
| 3 | Add user status check in auth middleware | Security critical | Low |
| 4 | Fix processSettlementPayout signature mismatch | Financial corruption | Low |
| 5 | Add 2025-2026 partitions to zone_demand_history + order_events | Data writes fail | Medium |
| 6 | Add OSRM + Nominatim containers to compose | Routing broken | Medium |
| 7 | Implement refresh token rotation (store + validate in DB) | Security | Medium |
| 8 | Add Redis adapter to Socket.io | Scaling blocker | Low |
| 9 | Add WebSocket optimistic locking | Race conditions | Low |
| 10 | Remove private.pem from repo, rotate keys | Security | Medium |

---

## Wiki Pages Updated

- [[Takeover Audit 2026-04-30]] — source findings
- [[Auth Service]] — RS256 resolved, OTP bug, refresh token gap
- [[Backend API]] — Socket.io, RS256 already implemented
- [[Payment Service]] — signature mismatch, Math.random gateway
- [[Order Service]] — dispatch not wired, WebSocket bypass
- [[PostgreSQL with PostGIS]] — partition gap, seed hashes
- [[Matching Engine]] — optimistic locking clarification
- [[Redis 7 Cluster]] — no Socket.io adapter
- [[Kong API Gateway]] — dead config, wrong hostnames
- [[OSM Stack]] — missing containers, empty data
- [[ML Pipeline]] — monolithic Docker, port risk
- [[Velocity Platform]] — RS256 resolved, WS caveats
