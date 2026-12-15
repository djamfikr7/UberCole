---
tags: [gaps, blueprint, implementation, business-model, revenue]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, docker-compose.yml]
created: 2026-05-02
updated: 2026-05-06
---

# Implementation Gap Analysis

Detailed gap analysis comparing the [[Blueprint Velocity Platform]] specification against actual implementation, covering revenue streams, subscriptions, order states, fraud layers, incentives, and API endpoints.

## Revenue Streams (16 Specified)

| # | Revenue Stream | Blueprint Rate | Status | Implementation |
|---|---------------|----------------|--------|----------------|
| 1 | Merchant Commission | 15-30% (tiered) | ✅ Active | `orderService.js` — 15% hardcoded |
| 2 | Merchant SaaS Subscription | $29-$299/mo | ✅ Active | `subscriptionService.js` — 4 plans |
| 3 | Customer Delivery Fee | $0.50-$3.00 | ✅ Active | `orderService.js` — distance-based |
| 4 | Customer Service Fee | 5-10% | ✅ Active | `orderService.js` — percentage |
| 5 | Small Order Fee | $1.00-$2.00 | ✅ Active | `orderService.js` — threshold |
| 6 | Surge Pricing | 1.2x-2.5x | ✅ Active | `matching-engine` + ML demand |
| 7 | Customer Velocity Plus | $4.99/mo | ✅ Active | `subscriptionService.js` |
| 8 | Deliverer Pro/Elite | $9.99-$19.99/mo | ✅ Active | `subscriptionService.js` |
| 9 | Sponsored Listings | Auction PPC/CPM | ❌ Schema only | `ad_campaigns` table exists, no auction logic |
| 10 | Display Ads | $5-$15 CPM | ❌ Schema only | `ad_campaigns` table exists, no serving logic |
| 11 | Priority Delivery | $1.50 skip-queue | ❌ Not implemented | — |
| 12 | Payment Processing Markup | 0.3-0.5% | ✅ Active | `paymentService.js` |
| 13 | Instant Payout Fees | $0.50 or 1% | ✅ Active | `paymentService.js` |
| 14 | Data & Insights API | $0.001/request | ❌ Not implemented | — |
| 15 | White-Label Delivery | Contract-based | ❌ Not implemented | — |
| 16 | Data API (B2B) | Per-request | ❌ Not implemented | — |

**Score: 10/16 revenue streams implemented (62.5%)**

## Subscription Tiers (8 Plans)

### Merchant SaaS (4 plans)

| Plan | Price | Commission | Order Limit | Analytics | Status |
|------|-------|------------|-------------|-----------|--------|
| STARTER | $29/mo | 20% | 500 | 7 days | ✅ Active |
| GROWTH | $79/mo | 17% | 2,000 | 30 days | ✅ Active |
| PRO | $199/mo | 15% | Unlimited | Real-time | ✅ Active |
| ENTERPRISE | Custom | Negotiated | Unlimited | Custom BI | ✅ Active |

### Deliverer (3 plans)

| Plan | Price | Commission | Features | Status |
|------|-------|------------|----------|--------|
| FREE | $0 | 20% | Basic | ✅ Active |
| PRO | $9.99 | 15% | Heatmap + Priority | ✅ Active |
| ELITE | $19.99 | 10% | VIP + Insurance | ✅ Active |

### Customer (2 plans)

| Plan | Price | Features | Status |
|------|-------|----------|--------|
| Plus Monthly | $4.99/mo | Free delivery, priority | ✅ Active |
| Plus Annual | $49.99/yr | + Family sharing | ✅ Active |

**Score: 8/8 subscription plans implemented (100%) — all have routes + services**

## Order States (11 States)

| # | State | Blueprint | Implemented | Transition Guard |
|---|-------|-----------|-------------|------------------|
| 1 | `pending_payment` | ✅ | ✅ | Initial state on creation |
| 2 | `confirmed` | ✅ | ✅ | Auto-confirm after creation |
| 3 | `preparing` | ✅ | ✅ | Merchant role check |
| 4 | `ready_for_pickup` | ✅ | ✅ | Merchant role check |
| 5 | `picked_up` | ✅ | ✅ | Deliverer role check + optimistic lock |
| 6 | `in_transit` | ✅ | ✅ | Deliverer role check |
| 7 | `near_destination` | ✅ | ✅ | Deliverer role check |
| 8 | `delivered` | ✅ | ✅ | Deliverer role check + optimistic lock |
| 9 | `cancelled` | ✅ | ✅ | Any role (with status check) |
| 10 | `refunded` | ✅ | ✅ | Admin role check |
| 11 | `disputed` | ✅ | ✅ | Enum exists, no explicit transition |

**Score: 11/11 order states implemented (100%)**

### State Transition Issues
- REST endpoint has optimistic locking (`WHERE status = $3`) ✅
- WebSocket `order:accept` has optimistic locking (fixed 2026-04-30) ✅
- WebSocket `order:status` has optimistic locking (fixed 2026-04-30) ✅
- `order_state_changes` audit log populated on REST transitions ✅
- WebSocket transitions do NOT log to `order_state_changes` ❌

## Fraud Prevention Layers (4 Layers)

| # | Layer | Blueprint | Status | Implementation |
|---|-------|-----------|--------|----------------|
| 1 | Off-App Contact Prevention | ✅ | ✅ Active | `communication_logs` table + `fraudService.detectPhonePattern()` |
| 2 | GPS-Based Anomaly Detection | ✅ | ⚠️ Partial | ML service exists, not connected to real-time pipeline |
| 3 | Behavioral Fraud Scoring | ✅ | ✅ Active | `fraudService.calculateDelivererFraudScore()` — cancellation ratio, COD mismatches, penalty points |
| 4 | Incentivized Honesty | ✅ | ❌ Not implemented | No reward mechanism for reporting off-app contact |

### Fraud Score Auto-Actions (Blueprint vs Actual)

| Threshold | Blueprint Action | Implemented |
|-----------|-----------------|-------------|
| Score > 40 | Enhanced monitoring | ✅ `getFraudScoreSummary()` returns ENHANCED_MONITORING |
| Score > 60 | Restrict to digital payments | ✅ Returns RESTRICT_TO_DIGITAL + COD_BLOCKED |
| Score > 80 | Temporary suspension + review | ✅ Returns SUSPEND_AND_REVIEW |
| Auto-suspend at threshold | Automatic enforcement | ❌ No automatic enforcement — only returns action recommendations |

**Score: 2.5/4 fraud layers active (62.5%)**

## Incentive Types (10 Types)

| # | Type | Blueprint | Status | Implementation |
|---|------|-----------|--------|----------------|
| 1 | Welcome Bonus | 2000 coins (~$8) | ✅ Active | `incentiveService.assignWelcomeBonus()` |
| 2 | Daily Streak | Escalating discounts | ✅ Active | `incentiveService.processDailyStreak()` — 3-day=100, 7-day=500 coins |
| 3 | Flash Sales | Time-limited group discounts | ❌ Not implemented | Schema supports, no trigger mechanism |
| 4 | Referral Program | $3 credit + $2 bonus | ✅ Active | `incentiveService.processReferral()` — 750 coins each |
| 5 | Quest Challenges | "Complete 10 deliveries" | ✅ Active | `incentiveService.assignQuest()` + `updateQuestProgress()` |
| 6 | Loyalty Tiers | Bronze→Platinum | ✅ Active | `customer_profiles.loyalty_tier` field |
| 7 | Seasonal Promo | Cultural promotions | ❌ Not implemented | Schema supports, no trigger |
| 8 | Rating Bonus | Commission reduction | ❌ Not implemented | No automatic bonus on high rating |
| 9 | Merchant Discount | Data-driven suggestions | ❌ Not implemented | No recommendation engine |
| 10 | Top Performer | Badge + priority heatmap | ❌ Not implemented | No badge system |

**Score: 5/10 incentive types implemented (50%)**

## API Endpoint Coverage

### Blueprint Specified vs Implemented

| API Group | Blueprint Endpoints | Implemented | Coverage |
|-----------|--------------------:|------------:|----------|
| Auth | 6 | 6 | 100% |
| Users | 4 | 3 | 75% |
| Orders | 8 | 7 | 87.5% |
| Deliverers | 7 | 6 | 85.7% |
| Merchants | 6 | 8 | 133% (exceeded) |
| Admin | 8 | 5 | 62.5% |
| Maps | 4 | 3 | 75% |
| Payments | 5 | 4 | 80% |
| Subscriptions | 4 | 5 | 125% (exceeded) |
| Incentives | 6 | 6 | 100% |
| Fraud | 5 | 4 | 80% |
| Ads | 4 | 0 | 0% |
| Heat Maps | 3 | 0 | 0% |
| Data Insights | 2 | 0 | 0% |

**Total: 72 blueprint endpoints → 56 implemented = 77.8% coverage**

### Missing Endpoint Categories
1. **Ad Marketplace** — CRUD for campaigns, auction logic, metrics
2. **Heat Map Command Center** — zone management, surge controls, broadcast
3. **Data & Insights API** — B2B analytics endpoint
4. **White-Label API** — external delivery integration

## Summary Gaps

| Category | Specified | Implemented | Gap % |
|----------|----------:|------------:|------:|
| Revenue Streams | 16 | 10 | 37.5% |
| Subscription Plans | 8 | 8 | 0% |
| Order States | 11 | 11 | 0% |
| Fraud Layers | 4 | 2.5 | 37.5% |
| Incentive Types | 10 | 5 | 50% |
| API Endpoints | 72 | 56 | 22.2% |
| Database Tables | ~45 | 41 | 8.9% |
| Docker Services | ~20 | 12 | 40% |

**Overall Blueprint Fidelity: ~68%**

## Infrastructure Fixes Applied (2026-05-06)

| Fix | File | Description |
|-----|------|-------------|
| PostgreSQL migration PKs | `database/migrations/002_blueprint_schema.sql` | Partitioned tables (`zone_demand_history`, `order_events`) now include partition column in PRIMARY KEY — required by PostgreSQL partitioning |
| Backend Dockerfile | `backend/Dockerfile` | Changed CMD from `npm run dev` (nodemon missing in prod image) to `npm start` |
| Docker Compose backend command | `docker-compose.yml` | Overrode default `npm run dev` with `command: npm start` |
| Nominatim removed | `docker-compose.yml` | Commented out (requires external login credentials) |
| Simulation seed data | `database/seeds/002_simulation_seed.sql` | Fixed invalid UUIDs, added `CREATE TABLE IF NOT EXISTS` for categories/addresses/wallets/subscriptions, fixed `deliverer_tier`/`commission_tier` enum casts |
| Seed UUID fix | `database/seeds/002_simulation_seed.sql` | Categories now use `GEN_RANDOM_UUID()` instead of hand-crafted UUIDs that failed validation |

## Docker Services Status (2026-05-06)

| Service | Status | Port | Notes |
|---------|--------|------|-------|
| postgres | ✅ Running | 5432 | Healthy |
| redis | ✅ Running | 6379 | Connected |
| backend | ✅ Running | 3000 | `npm start` (was broken with nodemon) |
| admin | ✅ Running | 5173 | Vite dev server |
| matching-engine | ❌ Not started | 3002 | Build exists, not started |
| ml-demand | ❌ Not started | 8000 | Missing DB env vars |
| ml-fraud | ❌ Not started | 8001 | Missing DB env vars |
| osrm | ❌ Not started | 5000 | Missing Algeria OSM data |
| tileserver | ❌ Not started | 8080 | Empty data dir |
| prometheus | ❌ Not started | 9090 | Config exists |
| grafana | ❌ Not started | 3005 | Datasources exist |
| jaeger | ❌ Not started | 16686 | Not instrumented |
| nominatim | ❌ Removed | — | Commented out (login required) |

**Running: 4/13 defined services (31%)** — up from 0/13 at start of session

## Frontend App Gaps (2026-05-06)

| App | Directory | Has Dockerfile | In docker-compose | Port | Status |
|-----|-----------|---------------|-------------------|------|--------|
| Customer App | `customer_app/` | ❌ No | ❌ Not included | 8082 | Flutter project, no web build |
| Deliverer App | `deliverer_app/` | ❌ No | ❌ Not included | 8083 | Flutter project, no web build |
| Merchant App | ❌ Missing | ❌ No | ❌ Not included | 8084 | Directory does not exist |
| Admin Dashboard | `admin_dashboard/` | ✅ Yes | ✅ Yes | 5173 | Running |

**This is the primary blocker for the [[Genetic Simulation Findings]] — scenarios execute against localhost:8082/8083/8084 which are down, resulting in zero fitness.**
