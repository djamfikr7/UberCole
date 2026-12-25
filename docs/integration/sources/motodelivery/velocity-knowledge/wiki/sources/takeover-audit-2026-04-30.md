---
tags: [audit, takeover, critical-issues, bugs, technical-debt]
sources: [takeover-audit-2026-04-30]
created: 2026-04-30
updated: 2026-04-30
---

# Takeover Audit 2026-04-30

**Source:** Codebase audit performed 2026-04-30
**Date ingested:** 2026-04-30
**Type:** code audit findings

## Summary

Deep code-level audit of the Velocity Platform revealed 12 critical issues that contradict or are missing from the [[Implementation Status Audit]]. Several items marked as gaps in IMPLEMENTATION_STATUS.md are already implemented, while other serious bugs exist undocumented.

## Critical Findings

### 1. JWT RS256 Already Implemented (CONTRADICTION)

**Location:** `backend/src/middleware/jwt.js`
**Finding:** `jwt.js` already reads from `backend/keys/private.pem` and `backend/keys/public.pem` with RS256 algorithm. The [[Implementation Status Audit]] §8 says "HS256→RS256" as a gap, but the code ALREADY uses RS256.
**Impact:** The IMPLEMENTATION_STATUS.md document is stale on this point. This item should be marked as resolved.
**Resolution:** Update [[Auth Service]] and [[Implementation Status Audit]] to reflect RS256 is already in production.
**Related:** [[Auth Service]], [[Audit Gap Analysis Summary]]

### 2. Auth Service OTP Double-Generation Bug

**Location:** `backend/src/routes/auth.js` lines 60-61
**Finding:** The OTP send endpoint calls `authService.sendOTP()` AND THEN ALSO directly sets OTP in Redis with a NEW random code, overwriting the one authService just set. The verify endpoint uses `authService.verifyOTP()` which reads from Redis — so it works, but the OTP delivered to the user (via authService) is NOT the one stored in Redis. The OTP is generated twice.
**Impact:** OTP verification will fail for the code actually sent to users. The second Redis write silently overwrites the correct OTP.
**Related:** [[Auth Service]]

### 3. Socket.io Has No Redis Adapter

**Location:** `backend/src/realtime/socket.js`
**Finding:** Socket.io uses plain in-memory adapter with no Redis adapter configured. WebSocket connections will NOT work across multiple backend instances.
**Impact:** Horizontal scaling of the backend is impossible for real-time features. If more than one backend container runs, WebSocket events emitted on one instance won't reach clients connected to another.
**Related:** [[Redis 7 Cluster]], [[Backend API]]

### 4. Seed Data Has Placeholder bcrypt Hashes

**Location:** `database/seeds/001_seed.sql`
**Finding:** Uses `'$2b$10$hash'` and `'$2b$10$YourHashedPasswordHere'` which are NOT valid bcrypt hashes. Login with any seed user will ALWAYS fail because bcrypt.compare() will never match these placeholder strings.
**Impact:** Development/testing is broken — no seed user can log in. Developers must manually reset passwords or generate real hashes.
**Related:** [[PostgreSQL with PostGIS]]

### 5. ML Dockerfile is Monolithic

**Location:** `ml/Dockerfile`
**Finding:** A single Dockerfile builds all 3 ML services but the container runs only one (via command override). The `ml-fraud` container in docker-compose has no `DB_NAME` or `DB_USER` env vars, so it cannot connect to PostgreSQL even if the code tried to.
**Impact:** Wasteful container images (all 3 services' dependencies in every image). ml-fraud specifically cannot access the database.
**Related:** [[ML Pipeline]], [[ML Fraud Detection]], [[Docker Compose Configuration]]

### 6. zone_demand_history Partitions Only Cover Jan-Mar 2025

**Location:** `database/migrations/002_blueprint_schema.sql`
**Finding:** The `zone_demand_history` table partitions only have 3 months (Jan, Feb, Mar 2025). Any INSERT after March 2025 will FAIL with a "no partition found" error.
**Impact:** The demand forecasting pipeline and any historical zone data recording is completely broken for any date after 2025-03-31.
**Related:** [[PostgreSQL with PostGIS]], [[ML Demand Forecast]]

### 7. order_events Partitions Also Only Cover Jan-Mar 2025

**Location:** `database/migrations/002_blueprint_schema.sql`
**Finding:** Same partition gap as zone_demand_history. The `order_events` table partitions only cover Jan-Mar 2025. Any INSERT after March 2025 will FAIL.
**Impact:** Order event logging is broken for all current and future orders. The audit/event-sourcing trail is non-functional.
**Related:** [[PostgreSQL with PostGIS]], [[Order State Machine]]

### 8. Socket.js order:accept Bypasses Optimistic Locking

**Location:** `backend/src/realtime/socket.js` — `order:accept` handler
**Finding:** The WebSocket handler for `order:accept` does a direct `UPDATE` without a `WHERE status=?` check. Unlike the REST `PUT /orders/:id/status` endpoint which uses `WHERE status = $3`, the WebSocket version doesn't verify the current status before updating.
**Impact:** Race condition — two deliverers could accept the same order simultaneously via WebSocket, both succeeding, leading to double-assignment.
**Related:** [[Order Service]], [[Order State Machine]]

### 9. Socket.js order:status Has No Optimistic Locking

**Location:** `backend/src/realtime/socket.js` — `order:status` handler
**Finding:** Same issue as finding #8 but for the generic `order:status` WebSocket event. Unlike the REST `PUT /orders/:id/status` which uses `WHERE status = $3`, the WebSocket version doesn't check current status before updating.
**Impact:** Any status transition via WebSocket skips the state machine guard, allowing invalid transitions (e.g., PENDING_PAYMENT directly to DELIVERED).
**Related:** [[Order Service]], [[Order State Machine]]

### 10. Payment Service processDigitalPayment Uses Math.random() > 0.05

**Location:** `backend/src/services/paymentService.js`
**Finding:** 5% random failure rate with `Math.random() > 0.05`. No real payment gateway integration. The function randomly fails 5% of digital payments.
**Impact:** Production payments would randomly fail. No actual gateway (Stripe, CIB, etc.) is integrated. This is development-only simulation code.
**Related:** [[Payment Service]]

### 11. Docker Compose References Non-Existent osrm and nominatim Services

**Location:** `docker-compose.yml` — backend environment variables
**Finding:** Backend env `OSRM_BASE_URL` and `NOMINATIM_BASE_URL` point to `http://osrm:5000` and `http://nominatim:8080` but these services are not defined in the compose file (or are defined with different names/ports). The [[OSM Stack]] containers may exist but the network resolution or port mapping is incorrect.
**Impact:** OSRM routing and Nominatim geocoding will fail at runtime. The haversine fallback in [[osmRouting Service]] will always be used instead.
**Related:** [[OSM Stack]], [[osmRouting Service]], [[Docker Compose Configuration]]

### 12. Docker Compose Port Conflict — Kong and ML Demand

**Location:** `docker-compose.yml`
**Finding:** Kong Gateway port 8000 conflicts with ML Demand service port 8000. Both services cannot bind to the same host port simultaneously.
**Impact:** One of the two services will fail to start. This is a deployment-blocking issue.
**Related:** [[Kong API Gateway]], [[ML Demand Forecast]], [[Docker Compose Configuration]]

## Entities Mentioned

- [[Auth Service]] — findings #1, #2
- [[Backend API]] — finding #3
- [[Redis 7 Cluster]] — finding #3
- [[PostgreSQL with PostGIS]] — findings #4, #6, #7
- [[ML Pipeline]] — finding #5
- [[ML Fraud Detection]] — finding #5
- [[ML Demand Forecast]] — findings #6, #12
- [[Order Service]] — findings #8, #9
- [[Order State Machine]] — findings #7, #8, #9
- [[Payment Service]] — finding #10
- [[OSM Stack]] — finding #11
- [[osmRouting Service]] — finding #11
- [[Docker Compose Configuration]] — findings #5, #11, #12
- [[Kong API Gateway]] — finding #12

## Concepts Covered

- [[Order State Machine]] — WebSocket handlers bypass the state machine's optimistic locking
- [[Fraud Prevention System]] — OTP bug (finding #2) undermines auth integrity
