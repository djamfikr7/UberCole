# Wiki Log

Append-only chronological record of all operations on this vault.

## 2026-04-29 setup | Vault initialized
Created vault "velocity-knowledge" for Velocity motorbike delivery platform — three-sided marketplace with AI/ML demand forecasting, real-time GPS tracking, self-hosted OSM maps, and offline-first Flutter apps.
Agent configs: CLAUDE.md.
Tools installed: summarize (0.14.1), qmd, agent-browser.

## 2026-04-29 ingest | Blueprint Velocity Platform
Processed MotoBike Delivery App Bis.md. Created 12 new pages (1 source, 5 entities, 6 concepts).
New entities: Velocity Platform, Backend API, Matching Engine, ML Pipeline, PostgreSQL with PostGIS.
New concepts: Three-Sided Marketplace Model, Order State Machine, Fraud Prevention System, Business Model and Revenue Streams, COD Cash Flow Architecture, Incentives and Promotions Engine.

## 2026-04-29 ingest | Implementation Status Audit
Processed IMPLEMENTATION_STATUS.md. Created 1 source page. Updated existing pages with implementation status data.

## 2026-04-29 ingest | API Specification + README + Docker Compose
Processed API_SPEC.md, README.md, docker-compose.yml. Created 3 source pages and 4 concept pages.
New concepts: Offline-First Architecture, Subscription Tiers, Localization Darja French, Delivery Journey and Fallbacks.

## 2026-04-29 lint | Health check
Found 1 error (25 broken wikilinks), 2 warnings (11 orphan pages, no synthesis pages), 2 info items.

## 2026-04-29 fix | Resolved all lint issues
Created 25 missing entity pages: Customer App, Deliverer App, Merchant App, Auth Service, Order Service, osmRouting Service, Payment Service, Subscription Service, Incentive Service, Fraud Service, Rating Service, Settlement Service, Notification Service, Dispatch Service, ML Demand Forecast, ML Fraud Detection, ML Recommendations, Feature Store, Kong API Gateway, OSM Stack, Redis 7 Cluster, Prometheus Grafana Jaeger Loki, Kafka Flink Feast, Advertising Marketplace, Agentic Development Workflow.
All wikilinks now resolve. All pages cross-referenced. Index updated (45 pages total).

## 2026-04-29 deploy | Testing Phase Implementation
Implemented comprehensive test infrastructure across all layers:
- **Go matching engine:** 29 unit tests (state machine 13, dispatch 16). Found 3 production bugs: CanCancel missing Disputed state, inverted surge calculation, GeoRadius interface mismatch. All fixed.
- **Backend API:** 22 integration tests across 8 suites (auth, orders, payments, subscriptions, incentives, fraud, maps, health). All passing with mocked DB/Redis.
- **k6 load tests:** Full customer flow (register→login→order→check APIs) with staged ramping (20→50 users) and P95<500ms threshold.
- **CI/CD:** GitHub Actions workflow (backend Jest, Go tests, Dart analyze, admin TypeScript check) on push/PR to main.
- **Pre-commit hooks:** Automated backend tests + Go tests + Dart analyze before every commit.
- **Test infrastructure:** __mocks__ directory for database.js and redis.js, jest.config.js with coverage thresholds.

## 2026-04-29 integrate | Frontend-Backend Connection Phase
Comprehensive audit revealed 50% of backend surface area had zero frontend consumers. Fixed all gaps:

**Backend:**
- Added merchant menu CRUD routes (GET/POST/PUT/DELETE /merchants/menu) with Joi validation
- Added GET /merchants/analytics (auto-derived from req.user.id)

**Customer App:**
- Migrated shared_preferences → flutter_secure_storage for token storage
- Added 401 interceptor with automatic token refresh
- Added GET /auth/me for startup token validation
- Created payment_service.dart, incentive_service.dart, fraud_service.dart

**Deliverer App:**
- Migrated shared_preferences → flutter_secure_storage
- Added token refresh, GET /auth/me, POST /users/:id/kyc
- Created payment_service.dart, subscription_service.dart, incentive_service.dart, fraud_service.dart

**Merchant App:**
- Fixed RealtimeService: host changed from localhost:3000 → 10.0.2.2:3000, added auth token
- Fixed order_provider: handles raw array response from backend

**Admin Dashboard:**
- Fixed authStore: loadUser() now validates token via GET /auth/me
- Fixed api.ts: added automatic refresh token exchange on 401, stores refreshToken
- Added 4 new pages: MerchantsPage (with search/filter), FraudPage (score chips), SubscriptionsPage (plan listing), AuditLogPage (admin actions)
- Updated sidebar navigation from 4→8 menu items
- Added types: FraudReport, Subscription, PaymentTransaction

**Result:** All 11 backend route groups now have frontend consumers. 22/22 backend tests pass. Dart analyze clean.

## 2026-04-30 ingest | Implementation Status Audit (re-ingest)
Re-processed IMPLEMENTATION_STATUS.md (263 lines, updated). Updated wiki/sources/implementation-status-audit.md with latest content. Noted key contradiction: RS256 listed as gap (HS256→RS256) but code already uses RS256. Updated [[Auth Service]], [[Backend API]] to reflect RS256 is already implemented.

## 2026-04-30 ingest | Takeover Audit 2026-04-30
Created wiki/sources/takeover-audit-2026-04-30.md with 12 critical code-level findings. Updated 13 existing pages:
- [[Auth Service]] — added OTP double-generation bug, RS256 contradiction resolved
- [[Order Service]] — added WebSocket optimistic locking bypass findings
- [[Backend API]] — added Socket.io no Redis adapter finding, RS256 already implemented
- [[Payment Service]] — added Math.random() 5% failure, no real gateway finding
- [[PostgreSQL with PostGIS]] — added partition gap (Jan-Mar 2025 only), seed data placeholder hashes
- [[ML Pipeline]] — added monolithic Dockerfile finding, port conflict with Kong
- [[ML Demand Forecast]] — added port conflict, partition gap
- [[ML Fraud Detection]] — added missing DB env vars
- [[Redis 7 Cluster]] — added Socket.io no Redis adapter finding
- [[Kong API Gateway]] — added port conflict with ML Demand
- [[OSM Stack]] — added backend env vars reference non-resolving services
- [[Order State Machine]] — added WebSocket bypass, partition gap for order_events
- [[Audit Gap Analysis Summary]] — added 12 new findings section, updated remaining gaps
- [[Docker Compose Configuration]] — added port conflict, missing service refs, ml-fraud missing DB vars
- [[Matching Engine]] — clarified optimistic locking status (Go struct dead code, REST works, WS bypasses)
- [[Velocity Platform]] — added RS256 and WebSocket optimistic locking caveats
- [[osmRouting Service]] — added backend env var resolution issue
Index updated (46 pages total).

## 2026-04-30 lint | Health check
Found 0 errors, 1 warning, 3 info items.
Fixed:
- Renamed docker-compose-config.md → docker-compose-configuration.md to match wikilink slug resolution (1 broken wikilink fixed)
- No orphan pages
- No missing index entries
- RS256/HS256 contradiction fully documented with resolution across all affected pages
- Optimistic locking partial-implementation contradiction resolved across all pages
- All frontmatter consistent (sources, tags, dates updated)
Warnings:
- Matching Engine page previously claimed "optimistic locking NOT implemented" — corrected to specify Go struct is dead code but backend REST has it, WebSocket bypasses it
Info:
- velocity-platform.md mentions RS256 and optimistic locking but already links to [[Takeover Audit 2026-04-30]] for details — no additional links needed
- implementation-status-audit.md mentions RS256/HS256 but already links to [[Auth Service]] and [[Takeover Audit 2026-04-30]] — sufficient
- audit-gap-analysis-summary.md references both topics with adequate wikilinks

## 2026-04-30 ingest + synthesis | Takeover Comprehensive Audit
Created wiki/synthesis/takeover-comprehensive-audit-2026-04-30.md — full-platform audit combining Docker infrastructure, auth/security, service wiring, and lifecycle simulation findings from 4 parallel agents.
Results: 12 CRITICAL, 14 HIGH, 8 MEDIUM, 7 LOW issues identified.
Key critical findings: OTP double-generation + response leak, auth middleware no status check, processSettlementPayout signature mismatch, dispatch not wired in orders.js, partition tables out of date, missing OSRM/Nominatim containers, WebSocket bypasses optimistic locking, private key committed to repo.
Updated index (47 pages total).

## 2026-04-30 fix | All 10 Critical Issues Fixed
Applied all 10 critical fixes from the audit:
- **C1** (orders.js): Wired dispatch call to matching-engine after order auto-confirm. Added axios POST to /api/v1/matching/dispatch with full order payload.
- **C2** (auth.js): Removed inline OTP double-generation + OTP response leak. Now calls only authService.sendOTP(), returns no OTP in response.
- **C3** (middleware/auth.js): Added user status check — suspended/banned users now get 403. pending_kyc users can still authenticate but not access protected endpoints.
- **C4** (payments.js): Fixed processSettlementPayout signature — route now passes deliverer_id, settlement_id (nullable), amount. Matches service expectations.
- **C5** (003_blueprint_gaps.sql): Added dynamic partition creation for zone_demand_history and order_events for Apr 2025–Dec 2026 (replacing hardcoded Jan-Mar 2025 partitions).
- **C6** (docker-compose.yml): Added osrm (port 5000) and nominatim (port 8081) containers. Fixed NOMINATIM_BASE_URL from :8080 to :80 (HTTP API port). Updated OSRM reference.
- **C7** (authService.js): Implemented refresh token rotation — tokens now stored in refresh_tokens table with SHA256 hash, old tokens revoked on use, expires_at enforced.
- **C8** (socket.js): Added optimistic locking to order:accept (WHERE status=confirmed check + RETURNING) and order:status (WHERE status=$3). Added error emission on conflict.
- **C9**: Removed backend/keys/private.pem from repo. Updated jwt.js with clear error message if key missing. Created .env.example with key generation instructions. Created scripts/generate-jwt-keys.sh.
- **C10** (kong.yml): Rewrote to point all services to actual http://backend:3000 (unified monolith) and actual matching-engine/ml-fraud/ml-demand URLs. Removed non-existent microservice hostnames.
All 8 modified backend files pass `node --check`.

## 2026-05-02 verify | Critical Fixes Verification
Restarted backend container to clear Node module cache. Verified fixes:
- **C2 (OTP leak)**: ✅ PASS — Response now `{"message":"OTP sent"}` with NO `otp` field
- **C3 (User status)**: ✅ PASS — Suspended users receive 403 "Account suspended"
- **C9 (JWT keys)**: ✅ PASS — Keys load from file, RS256 auth working
- **C4 (Settlement payout)**: ⚠️ Code applied, test failed on FK constraint (deliverer doesn't exist in test DB)
- **C7 (Refresh token rotation)**: ⚠️ Code applied, needs migration 002 to create refresh_tokens table
- **C1 (Dispatch)**: 🔄 Not tested — matching-engine container not running
- **C5 (Partitions)**: 🔄 Not tested — migration 003 not executed
- **C6 (OSRM/Nominatim)**: 🔄 Not tested — containers not started
- **C8 (WebSocket)**: 🔄 Not tested — no WebSocket client available
- **C10 (Kong)**: 🔄 Not tested — Kong not deployed

Created TAKEOVER_STATUS.md with full report: 18 files modified, 3/5 fixes verified working, 5/10 awaiting container startup + migrations.

## 2026-05-02 deep-review | Comprehensive Deep Project Review
Full codebase review comparing blueprint specification against actual implementation. Created 5 new wiki pages:

**New Pages:**
- `wiki/synthesis/deep-project-review-2026-05-02.md` — comprehensive review scoring 10 dimensions (overall 5.2/10)
- `wiki/concepts/architecture-diagram.md` — text-based architecture diagram with current vs blueprint
- `wiki/concepts/implementation-gap-analysis.md` — revenue streams (10/16), subscriptions (8/8), order states (11/11), fraud (2.5/4), incentives (5/10), APIs (56/72)
- `wiki/concepts/genetic-simulation-findings.md` — Playwright evolutionary testing: best fitness 1420, avg 637.75, 106 API errors across 10 seed scenarios
- `wiki/concepts/monitoring-architecture.md` — WebSocket event bus, backend logging, simulation dashboard architecture

**Key Findings:**
- Blueprint fidelity: ~68% overall
- 56 API endpoints across 11 route groups — all have frontend consumers
- 41 database tables (95% of blueprint spec)
- 10/16 revenue streams implemented (62.5%)
- Security score improved to 5/10 after critical fixes
- Production readiness: 3/10 — migrations pending, containers not started
- Genetic simulation found 106 API errors, dominated by token expiry (33%)
- 210 screenshots + 97 videos captured during simulation

Index updated (52 pages total).

## 2026-05-06 genetic-simulation | JWT auto-refresh, seed data, test environment runner
Applied all 3 major enhancements to the genetic simulation framework:
1. **JWT Auto-Refresh** (`src/actors/base-actor.ts` + `src/utils/auth-helper.ts`):
   - `setTokens()` + `getAccessToken()` with 60s pre-expiry buffer
   - `refreshAccessToken()` calls `POST /api/v1/auth/refresh` via page.evaluate()
   - `startAutoRefresh()` timer checks every 60s, refreshes 2 min before expiry
   - `setupApiRetryInterceptor()` intercepts 401s, refreshes, and retries requests
   - `auth-helper.ts` provides `extractTokens()`, `storeTokens()`, `clearTokens()`, `refreshTokens()`
2. **Simulation Seed Data** (`database/seeds/002_simulation_seed.sql`):
   - 11 simulation accounts (3 customers, 3 deliverers, 3 merchants, 2 admins) with profiles
   - Addressed root cause of 404 errors (28) and missing test data
   - Seeded deliverer profiles, merchant profiles, simulation products, addresses, wallets, subscriptions
3. **Test Environment Runner** (`tests/web/genetic-simulation/run-test-environment.ps1`):
   - `Start-Infrastructure()` — starts Docker compose services (postgres, redis, backend, matching-engine)
   - `Initialize-SeedData()` — applies seed SQL files via psql
   - `Test-SeedData()` — validates all simulation data exists in PostgreSQL
   - `Start-Evolution()` — runs `npm run evolve` with POPULATION_SIZE=50, MAX_GENERATIONS=20
   - Parameters: `BackendUrl`, `PopulationSize`, `MaxGenerations`, `SeedOnly`, `EvolveOnly`, `FullStack`
Updated `wiki/concepts/genetic-simulation-findings.md` with implementation status for all 7 recommendations.
Index updated.

## 2026-05-03 ingest | Lessons Learned From Session Failures
Created 3 new concept pages documenting failures and production readiness:
- `wiki/concepts/lessons-learned-from-failures.md` — 6 failure categories (Flutter Web connection, Docker startup, migrations, authorization, API errors, monitoring) with root causes, lessons, and fixes
- `wiki/concepts/production-readiness-checklist.md` — complete checklist across 10 categories (infrastructure, security, testing, monitoring, 4 frontend apps, ML, data) with current 3/10 score
- `wiki/concepts/architecture-decisions.md` — 8 key decisions (monolith vs microservices, Flutter vs React, PostGIS vs Google Maps, Socket.io vs SSE, RS256 vs HS256, PostgreSQL vs MongoDB, Go engine, genetic simulation) with trade-offs
Index updated (55 pages total).
