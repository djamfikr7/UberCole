# Wiki Index

Master catalog of all pages in the Velocity knowledge base — 55 pages.

## Sources

- [[Blueprint Velocity Platform]] — 483-line comprehensive technical blueprint covering all 19 sections
- [[Implementation Status Audit]] — 263-line gap analysis mapping blueprint to codebase (updated 2026-04-30)
- [[API Specification]] — REST endpoint inventory for all API groups
- [[README Quickstart]] — developer onboarding with seed users and quick commands
- [[Docker Compose Configuration]] — 18-container orchestration setup (updated 2026-04-30 with port conflict findings)
- [[Takeover Audit 2026-04-30]] — 12 critical code-level findings contradicting or extending the implementation status

## Entities

### Platform
- [[Velocity Platform]] — three-sided motorbike delivery marketplace
- [[Backend API]] — Node.js/Express server with 11 route groups and 54 endpoints
- [[Matching Engine]] — Go 1.22 sub-ms geospatial dispatch service
- [[ML Pipeline]] — 3 Python FastAPI services for demand, fraud, and recommendations

### Mobile Apps
- [[Customer App]] — Flutter app for end customers (browse, order, track)
- [[Deliverer App]] — Flutter app for motorbike riders (accept, navigate, earn)
- [[Merchant App]] — Flutter app for stores (menu, orders, analytics)

### Backend Services
- [[Auth Service]] — JWT RS256 (already implemented), OTP, phone-first authentication; OTP double-generation bug
- [[Order Service]] — fee calculation, lifecycle management; WebSocket bypasses optimistic locking
- [[osmRouting Service]] — OSRM routing + Nominatim geocoding with haversine fallback
- [[Payment Service]] — COD + digital payments, wallet, settlement payouts; no real gateway (Math.random 5% fail)
- [[Subscription Service]] — 8 plans across 3 roles, renewal management
- [[Incentive Service]] — coins, streaks, referrals, quests, vouchers
- [[Fraud Service]] — behavioral scoring, GPS anomaly, contact prevention
- [[Rating Service]] — multi-source ratings, penalty points, auto-suspension
- [[Settlement Service]] — daily COD reconciliation and fee calculation
- [[Notification Service]] — push notifications via PostgreSQL + WebSocket
- [[Dispatch Service]] — deliverer scoring algorithm for order matching

### ML Services
- [[ML Demand Forecast]] — predictive heat maps (stub); port 8000 conflicts with Kong
- [[ML Fraud Detection]] — GPS anomaly + chat scanner (partial); missing DB env vars
- [[ML Recommendations]] — collaborative-filtering product recs (stub)
- [[Feature Store]] — Feast configuration (not connected)

### Infrastructure
- [[PostgreSQL with PostGIS]] — primary database with 41 tables; partition gap (Jan-Mar 2025 only); seed data broken
- [[Redis 7 Cluster]] — cache/pubsub/geo (single-node, not clustered); no Socket.io adapter
- [[Kong API Gateway]] — routes 11 API groups; port 8000 conflict with ML Demand
- [[OSM Stack]] — OSRM, Nominatim, TileServer; backend env vars may not resolve
- [[Prometheus Grafana Jaeger Loki]] — metrics, dashboards, tracing, logs
- [[Kafka Flink Feast]] — event streaming pipeline (infrastructure only)

## Concepts

- [[Three-Sided Marketplace Model]] — customer/deliverer/merchant platform dynamics
- [[Order State Machine]] — 11-state lifecycle with optimistic locking (REST only); WebSocket bypasses guards
- [[Fraud Prevention System]] — 4-layer fraud detection: contact, GPS, behavioral, incentivized honesty
- [[Business Model and Revenue Streams]] — 16 revenue streams across marketplace actors
- [[COD Cash Flow Architecture]] — COD vs digital payment flow with daily settlement
- [[Incentives and Promotions Engine]] — coins, streaks, referrals, quests, loyalty tiers
- [[Offline-First Architecture]] — SQLCipher, vector clock sync, conflict resolution
- [[Subscription Tiers]] — Merchant SaaS, Deliverer Pro/Elite, Customer Velocity Plus
- [[Localization Darja French]] — Algerian Arabic with French phonemes and RTL support
- [[Delivery Journey and Fallbacks]] — 30+ disruption scenarios with automatic recovery
- [[Advertising Marketplace]] — second-price auction, CPM/CPC, merchant self-service
- [[Agentic Development Workflow]] — CLAUDE.md harness, parallel agents, contract-first
- [[Architecture Diagram]] — text-based system diagram showing current vs blueprint architecture
- [[Implementation Gap Analysis]] — detailed blueprint vs implementation comparison across all dimensions
- [[Genetic Simulation Findings]] — Playwright evolutionary testing results: 10 seed scenarios, fitness scoring, API errors
- [[Monitoring Architecture]] — WebSocket event bus, backend logging, simulation dashboard, service health
- [[Lessons Learned From Failures]] — every failure documented with root cause, lesson, and fix
- [[Production Readiness Checklist]] — complete checklist for going to production (current: 3/10)
- [[Architecture Decisions]] — 8 key architectural decisions with trade-offs and rationale

## Synthesis

- [[Audit Gap Analysis Summary]] — findings from comprehensive codebase audit (updated 2026-04-30 with 12 new findings)
- [[Takeover Comprehensive Audit 2026-04-30]] — full-platform audit: 12 critical, 14 high, 8 medium, 7 low issues across Docker/auth/services/lifecycle
- [[Deep Project Review 2026-05-02]] — comprehensive review: architecture, API, DB, security, testing, production readiness (overall 5.2/10)
