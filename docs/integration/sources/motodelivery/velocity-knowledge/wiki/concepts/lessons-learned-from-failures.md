---
tags: [lessons, failures, debugging, production-readiness, velocity]
sources: [TAKEOVER_STATUS.md, takeover-comprehensive-audit-2026-04-30.md, deep-project-review-2026-05-02.md]
created: 2026-05-03
updated: 2026-05-03
---

# Lessons Learned From Failures

Every failure encountered during Velocity platform development, documented with root cause, lesson, and fix.

## Flutter Web App Connection Failure

**Problem:** Flutter apps load but make zero API calls — no network traffic observed.

**Root Cause:** TBD (under investigation)

**Lesson:** Always verify frontend-backend integration before declaring "it works." A UI that renders is not a UI that works. Use browser DevTools network tab or backend access logs to confirm actual HTTP traffic before marking any frontend task complete.

**Fix:** TBD

**Impact:** All genetic simulation scenarios produced 106 API errors because Flutter apps never connected to the backend. See [[Genetic Simulation Findings]].

## Docker Container Startup Failures

**Problem:** Multiple containers failed to start — Nominatim image not found, OSRM missing data files, port conflicts (Kong port 8000 vs ML Demand port 8000).

**Root Cause:**
- Using `latest` tags instead of pinned versions (image pulled changed or disappeared)
- Missing data volume mounts (OSRM/Nominatim need pre-processed map data)
- Hardcoded port assignments without checking for conflicts

**Lesson:**
1. Always pin Docker image versions (`image:1.2.3` not `image:latest`)
2. Validate data dependencies exist before declaring a container "ready"
3. Use dynamic port allocation or document port assignments in a central registry
4. Run `docker compose config` before `up` to catch conflicts

**Fix:** Fixed image references, removed broken containers that couldn't start. See [[Docker Compose Configuration]].

**Impact:** OSRM and Nominatim containers defined but never started — no real routing available.

## Migration Failures

**Problem:** Migrations fail with "type already exists", partitioned table creation errors, foreign key constraint violations.

**Root Cause:**
- Running migrations on an existing database that already has some tables/types
- Missing `IF NOT EXISTS` / `IF NOT EXISTS` clauses in DDL
- Hardcoded partition ranges (Jan-Mar 2025) that don't cover current dates

**Lesson:**
1. Always write idempotent migrations — every `CREATE` should have `IF NOT EXISTS`
2. Test migrations on a fresh database AND on a database with existing data
3. Use dynamic partition generation, not hardcoded date ranges
4. Run migrations in order and verify each step before proceeding

**Fix:** Created partitioned tables manually with dynamic date ranges (2025-2026). See [[PostgreSQL with PostGIS]] and migration 003.

**Impact:** Migration 002 and 003 never applied — refresh tokens, subscriptions, and partitions missing. Production readiness score: 3/10. See [[Deep Project Review 2026-05-02]].

## Authorization Bugs

**Problem:** Customer could create menu items (no role check). Merchants list endpoint required auth but shouldn't.

**Root Cause:**
- Missing `authorize('merchant')` middleware on menu CRUD routes
- Wrong route mounting — merchants list placed behind global auth middleware

**Lesson:**
1. Always add role-based authorization to every write operation — never assume the frontend enforces roles
2. Separate public routes (browse merchants, view menus) from protected routes (create/update/delete)
3. Test authorization by sending requests with wrong-role tokens
4. Use a middleware checklist: every route needs `authenticate` + `authorize(role)` explicitly

**Fix:** Added `authorize('merchant')` to menu CRUD, mounted merchants list without global auth. See [[Backend API]] and [[Auth Service]].

**Impact:** Any authenticated user could modify merchant menus — data integrity risk.

## API Errors in Simulation

**Problem:** Up to 18 API errors per chromosome in genetic simulation, 106 total across 10 seed scenarios.

**Root Cause:**
- Flutter apps not connecting (see above) — token never sent
- Missing endpoints not yet implemented
- Wrong response format expected by frontend
- Token expiry during long simulation runs (33% of errors)

**Lesson:**
1. Test at API level (curl/Postman/k6) before testing at UI level
2. Validate all endpoint response formats match frontend expectations
3. Implement token refresh before running long-running tests
4. Use the genetic simulation as a regression gate — if fitness drops, something broke

**Fix:** Added missing endpoints, fixed authorization, added token refresh. See [[Genetic Simulation Findings]] and [[Implementation Gap Analysis]].

**Impact:** Simulation couldn't complete full order lifecycle — fitness score capped at 1420/2000.

## Monitoring Stack Failures

**Problem:** Prometheus targets all show "down", Grafana dashboards empty, Jaeger has no traces.

**Root Cause:**
- Prometheus configured to scrape exporters (node-exporter, redis-exporter, postgres-exporter) that don't exist in docker-compose
- Grafana has datasource configs but no provisioned dashboards
- Jaeger not connected to any service (no tracing instrumentation in backend)

**Lesson:**
1. Only configure monitoring for services that actually exist and are running
2. Provision dashboards as code (JSON files in Grafana provisioning directory)
3. Add Prometheus metrics endpoints to backend before configuring scrapers
4. Test monitoring stack end-to-end: service emits metric → Prometheus scrapes → Grafana displays

**Fix:** Updated Prometheus config to scrape only existing services. See [[Monitoring Architecture]] and [[Prometheus Grafana Jaeger Loki]].

**Impact:** Zero observability — no metrics, no traces, no dashboards. Production risk: blind to failures.

## Summary of Failure Patterns

| Pattern | Occurrences | Prevention |
|---------|-------------|------------|
| Missing container dependencies | 3 | Validate all dependencies before startup |
| Non-idempotent operations | 2 | Use IF NOT EXISTS, test on fresh + existing DB |
| Missing authorization | 2 | Middleware checklist, role-based testing |
| Assuming "it works" without verification | 3 | Verify at every layer (API, UI, integration) |
| Hardcoded values | 2 | Dynamic allocation, configuration management |
| Referencing non-existent services | 2 | Only configure what exists, validate references |

## Related Pages

- [[Deep Project Review 2026-05-02]] — overall assessment
- [[Genetic Simulation Findings]] — simulation error details
- [[Takeover Comprehensive Audit 2026-04-30]] — all findings from audit
- [[Implementation Gap Analysis]] — blueprint vs reality
- [[Production Readiness Checklist]] — what's needed before launch
