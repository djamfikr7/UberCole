---
tags: [audit, gaps, synthesis, technical-debt]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Audit Gap Analysis Summary

Cross-cutting synthesis of the comprehensive codebase audit against the [[Blueprint Velocity Platform]].

## Pre-Audit State (TRAE IDE handoff)

The platform had 16/16 blueprint tasks marked "complete" by the previous builder, but a deep audit revealed significant gaps:

### Critical Issues Found (all resolved)
1. **11 orphaned services:** Every backend service existed but zero were wired to routes. All routes contained inline SQL duplicating service logic.
2. **No optimistic locking:** 0 of 7 UPDATE statements used `WHERE id=? AND status=?`. Go `OrderLock` struct was dead code.
3. **No audit logging:** `order_state_changes` table existed but zero INSERTs anywhere.
4. **JWT HS256:** Used symmetric HMAC instead of blueprint-required RS256. No RSA key pair.
5. **Missing containers:** OSRM, Nominatim, Kong, Kafka not in docker-compose despite env vars referencing them.
6. **ML services stubs:** All 3 Python APIs returned random data. No models loaded.

### Resolved Fixes
- JWT migrated to RS256 (RSA 2048-bit keys)
- All 11 services wired to routes (orders.js/auth.js/deliverers.js refactored)
- 4 new route files created (payments, subscriptions, incentives, fraud)
- Optimistic locking on all order UPDATEs (REST only — WebSocket still bypasses, see below)
- `order_state_changes` INSERT via `logStateChange()` on every transition
- Auto-suspension at 10 penalty points in [[Rating Service]]
- OSRM, Nominatim, Kong (+DB+migration), Kafka (+Zookeeper), ml-recommendations added to docker-compose
- Kong config consolidated from 12 microservice URLs to single `backend:3000`
- Schema migration 003 added 4 missing columns + 2 indexes
- Currency unified (TSh→DZD in admin dashboard)
- ARB files copied to customer_app and deliverer_app
- validate-launch.sh extended with OSRM/Nominatim/Kong/Kafka/JWT checks

## 2026-04-30 Takeover Audit — 12 New Critical Findings

The [[Takeover Audit 2026-04-30]] revealed 12 additional critical issues not captured in the original audit:

### Contradictions with IMPLEMENTATION_STATUS.md
1. **RS256 already implemented** — code uses RS256 but doc still lists HS256→RS256 as a gap (RESOLVED in wiki, doc still stale)
2. **Optimistic locking partially implemented** — REST has it, WebSocket handlers bypass it

### Bugs
3. **Auth OTP double-generation** — `auth.js` lines 60-61 overwrite authService's OTP in Redis
4. **Seed data placeholder hashes** — `$2b$10$hash` is not valid bcrypt, login always fails
5. **Payment service Math.random()** — 5% random failure, no real gateway

### Infrastructure
6. **Socket.io no Redis adapter** — horizontal scaling impossible for WebSocket
7. **ML Dockerfile monolithic** — single Dockerfile for 3 services, ml-fraud missing DB env vars
8. **Docker port conflict** — Kong 8000 vs ML Demand 8000
9. **Docker service references** — backend env vars point to osrm/nominatim that may not resolve

### Database
10. **zone_demand_history partitions** — only Jan-Mar 2025, INSERTs after that fail
11. **order_events partitions** — only Jan-Mar 2025, INSERTs after that fail

### WebSocket
12. **order:accept bypasses optimistic locking** — race condition, double-accept possible
13. **order:status has no optimistic locking** — invalid state transitions possible via WebSocket

## Remaining Gaps (not yet addressed)
- **Express→Fastify migration** (blueprint §3.2 requirement)
- **Socket.IO Redis adapter** for horizontal scaling
- **BullMQ queues** for async order processing
- **Offline-first SQLCipher** in Flutter apps (not implemented)
- **Biometric auth** in mobile apps (not implemented)
- **ML models** in Python services (PropHet, XGBoost — all stubs)
- **Ad auction marketplace** (schema exists, no logic)
- **Kafka/Flink streaming** (containers exist, no topics/jobs)
- **Redis cluster** (single-node currently)
- **k6/Playwright E2E tests** (Jest only)
- **Weighted exponential decay rating** (basic recalculation only)
- **Partition maintenance** for zone_demand_history and order_events
- **Seed data real bcrypt hashes**
- **Real payment gateway integration**

## Architecture Verification
- 46 wiki pages document the complete platform (updated from 45)
- 11 route groups with 54 endpoints
- 18 Docker containers
- 41 database tables across 3 migrations
- 20 concepts mapped with cross-references
