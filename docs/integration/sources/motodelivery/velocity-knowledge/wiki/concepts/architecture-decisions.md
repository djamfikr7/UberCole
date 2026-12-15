---
tags: [architecture, decisions, trade-offs, velocity]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, deep-project-review-2026-05-02.md]
created: 2026-05-03
updated: 2026-05-03
---

# Architecture Decisions

Key architectural decisions in the Velocity platform, their rationale, and trade-offs.

## 1. Monolith vs Microservices

**Decision:** Started with microservices (Kong routing to separate services), consolidated to monolith (single backend).

**Rationale:** The [[Blueprint Velocity Platform]] specified Kong API Gateway routing to independent services (auth, orders, payments, etc.). During implementation, all route handlers were consolidated into a single Node.js/Express backend.

**Trade-offs:**
- ✅ Simpler deployment — one container instead of 11
- ✅ Easier debugging — single process, single log stream
- ✅ No inter-service latency — direct function calls
- ❌ Harder to scale independently — can't scale orders without scaling auth
- ❌ Single point of failure — backend crash takes down all APIs
- ❌ Code coupling — all route files share the same dependencies

**Status:** Monolith is the correct choice for current scale. Revisit at 10K+ orders/day.

**Related:** [[Backend API]], [[Kong API Gateway]]

## 2. Flutter Web vs React

**Decision:** Used Flutter for mobile apps (Customer, Deliverer, Merchant), compiled to web. Admin Dashboard uses React + Vite.

**Rationale:** Blueprint specified Flutter for mobile-first offline-capable apps. Flutter Web compilation allows single codebase for mobile + web.

**Trade-offs:**
- ✅ Code reuse across Android, iOS, and Web from single Dart codebase
- ✅ Consistent UI across platforms
- ✅ Offline-first easier with Flutter's SQLite/SQLCipher ecosystem
- ❌ Web performance worse than React (larger bundle, slower rendering)
- ❌ Flutter Web SEO limitations (not relevant for app)
- ❌ Current issue: Flutter Web apps make zero API calls (see [[Lessons Learned From Failures]])

**Status:** Flutter for mobile is solid. Flutter Web needs debugging. Admin Dashboard correctly uses React.

**Related:** [[Customer App]], [[Deliverer App]], [[Merchant App]]

## 3. PostGIS vs Google Maps

**Decision:** Self-hosted OSM stack — OSRM for routing, Nominatim for geocoding, TileServer for map tiles.

**Rationale:** Blueprint specified self-hosted maps for Algeria (no Google Maps coverage in rural areas, cost control, data sovereignty).

**Trade-offs:**
- ✅ Zero API costs — no per-request charges
- ✅ Full control over map data — can customize for Algerian roads
- ✅ Data sovereignty — map data stays on infrastructure
- ❌ Requires maintenance — OSM data updates, server management
- ❌ Cold start — need to download and process Algeria OSM extract (~500MB)
- ❌ Currently broken — containers defined but no data files present

**Status:** Containers added to docker-compose but not started. Needs Algeria OSM extract downloaded and processed.

**Related:** [[OSM Stack]], [[osmRouting Service]]

## 4. Socket.io vs SSE

**Decision:** Used Socket.io for real-time communication (order tracking, delivery updates, merchant notifications).

**Rationale:** Blueprint specified bidirectional real-time for GPS tracking (deliverer→server), order status (server→all), and chat.

**Trade-offs:**
- ✅ Bidirectional — both client and server can push messages
- ✅ Auto-reconnection and fallback (WebSocket → polling)
- ✅ Room/namespace support for targeted messaging
- ❌ Needs Redis Adapter for horizontal scaling (currently missing)
- ❌ More complex than SSE for server→client only use cases
- ❌ WebSocket rate limiting not implemented

**Status:** Socket.io working for single-instance. Redis Adapter not configured — horizontal scaling blocked.

**Related:** [[Backend API]], [[Redis 7 Cluster]]

## 5. RS256 vs HS256 for JWT

**Decision:** Used RS256 (asymmetric, RSA key pair) for JWT signing.

**Rationale:** Blueprint specified RS256. Initially implemented as HS256, then upgraded. RS256 allows public key verification without exposing the signing key.

**Trade-offs:**
- ✅ More secure — private key never shared, public key can be distributed
- ✅ Supports key rotation — generate new key pair, keep old public key for verification
- ✅ Industry standard for production auth systems
- ❌ Slower than HS256 (~10x for signing, ~10x for verification)
- ❌ More complex — requires key file management
- ❌ Was committed to repo (fixed 2026-04-30 — removed, loaded from env)

**Status:** RS256 working. Keys loaded from environment. Refresh token rotation implemented.

**Related:** [[Auth Service]]

## 6. PostgreSQL + PostGIS vs MongoDB

**Decision:** Used PostgreSQL 16 with PostGIS extension as primary database.

**Rationale:** Blueprint specified PostgreSQL for relational data (orders, users, payments) with PostGIS for geospatial queries (delivery zones, driver locations, heat maps).

**Trade-offs:**
- ✅ ACID compliance for financial transactions (orders, settlements, wallets)
- ✅ PostGIS native geospatial — ST_DWithin, ST_MakePoint, GIST indexes
- ✅ Mature ecosystem — pg_stat, pgBouncer, logical replication
- ✅ Partitioning support for time-series data (order_events, zone_demand_history)
- ❌ More complex schema migrations than MongoDB
- ❌ Horizontal scaling harder than MongoDB sharding

**Status:** PostgreSQL running. 41 tables across 3 migrations. Partition tables need migration 003.

**Related:** [[PostgreSQL with PostGIS]]

## 7. Go Matching Engine vs Node.js

**Decision:** Matching/dispatch engine written in Go, separate from Node.js backend.

**Rationale:** Sub-millisecond geospatial dispatch requires performance that Node.js can't guarantee. Go's goroutines handle concurrent dispatch evaluations efficiently.

**Trade-offs:**
- ✅ Performance — sub-ms dispatch for real-time matching
- ✅ Concurrency — goroutines for parallel driver evaluation
- ✅ Small binary, low memory footprint
- ❌ Separate codebase to maintain (Go + Node.js)
- ❌ Inter-service communication overhead (HTTP/REST currently, should be gRPC)
- ❌ Go engine has dead code (optimistic locking struct not used)

**Status:** 29 unit tests passing. Container defined but not started. Backend dispatches via HTTP POST.

**Related:** [[Matching Engine]], [[Dispatch Service]]

## 8. Genetic Simulation vs Traditional E2E

**Decision:** Built a Playwright-based genetic algorithm testing framework instead of traditional E2E test scripts.

**Rationale:** Explore user flows through evolutionary optimization — crossover successful paths, mutate to find edge cases, fitness-score for bug discovery.

**Trade-offs:**
- ✅ Discovers unexpected paths that manual E2E wouldn't cover
- ✅ Self-improving — gets better at finding bugs over generations
- ✅ Captures screenshots + videos as evidence
- ❌ Non-deterministic — different runs find different bugs
- ❌ Hard to reproduce specific failures
- ❌ 106 API errors dominated by connection issues, not logic bugs
- ❌ Fitness capped at 1420/2000 due to infrastructure issues

**Status:** Framework built with 10 seed scenarios. Limited by Flutter Web connection failure and missing containers.

**Related:** [[Genetic Simulation Findings]]

## Decision Log

| Date | Decision | Changed From | Reason |
|------|----------|-------------|--------|
| 2026-04-29 | Monolith over microservices | Blueprint microservices | Simpler deployment for MVP |
| 2026-04-29 | Flutter Web for all apps | — | Code reuse from mobile |
| 2026-04-29 | Self-hosted OSM | Google Maps | Algeria coverage, cost |
| 2026-04-29 | Socket.io | — | Bidirectional real-time |
| 2026-04-30 | RS256 over HS256 | HS256 initial impl | Security best practice |
| 2026-04-30 | Removed JWT key from repo | Committed key | Security fix |
| 2026-05-02 | Genetic simulation | Traditional E2E | Novel bug discovery |

## Related Pages

- [[Deep Project Review 2026-05-02]] — architecture score 6/10
- [[Lessons Learned From Failures]] — failures from these decisions
- [[Production Readiness Checklist]] — what each decision needs for production
- [[Implementation Gap Analysis]] — blueprint vs actual for each decision
