---
title: Decision Log
status: implemented
last_updated: 2026-07-25
---

# Decision Log

Architecture Decision Records (ADRs) capturing WHY we made each major decision.

---

## ADR Template

Each decision lives in `wiki/decisions/NNNN-<slug>.md`. Format:

```markdown
# ADR-NNNN: <Title>

## Status

Accepted | Superseded | Deprecated

Date: YYYY-MM-DD

## Context

What is the issue / problem we're seeing?

## Decision

What we're going to do.

## Consequences

What becomes easier, harder?

## Alternatives Considered

- Option A — pros / cons — why rejected
- Option B — pros / cons — why rejected

## References

Links
```

---

## ADR-0001: Monorepo with npm Workspaces

**Status:** Accepted (2026-01-01)

**Context:** Need to coordinate shared code between rider-mobile, driver-mobile, admin-web, dispatcher-web, backend.

**Decision:** Use npm workspaces monorepo with structured `apps/*` and `packages/*`.

**Consequences:** ✓ Single install + lockfile everywhere. ✗ No built-in build cache (relies on tsx watch).

**Alternatives:** Turborepo / Nx (over-engineered for current size), Lerna (slower, deprecated pattern), pnpm workspaces (chose simpler to start).

---

## ADR-0002: Fastify over Express

**Status:** Accepted (2026-01-01)

**Context:** Need a fast, schema-validated HTTP framework with plugin architecture.

**Decision:** Fastify 5.

**Consequences:** ✓ 2-3x faster than Express. ✗ Smaller ecosystem than Express.

**Alternatives:** Express (slower, unmaintained), NestJS (heavier, more opinions), Hono (exciting but newer).

---

## ADR-0003: Prisma for ORM

**Status:** Accepted (2026-01-01)

**Context:** Need type-safe DB queries with auto-generated types compatible with our strict TypeScript.

**Decision:** Prisma 6.

**Consequences:** ✓ Same language for DB. ✗ Adds build step + binary runtime.

**Alternatives:** Drizzle (newer, less typesafe-generated), TypeORM (heavier), raw pg + manual SQL.

---

## ADR-0004: Local Authentication (MVP)

**Status:** Accepted (2026-01-01)

**Context:** Per spec — MVP uses simple local email/phone + password. No OAuth in MVP.

**Decision:** Argon2id hashing + JWT access tokens (15 min) + refresh tokens (7 days) with rotation.

**Consequences:** ✓ No third-party auth dependency. ✗ Without OAuth providers growth — V2 adds social login.

**Alternatives:** Firebase Auth (third-party), Auth0 (paid), NextAuth (web-only).

---

## ADR-0005: OpenStreetMap + MapLibre (no Mapbox)

**Status:** Accepted (2026-01-01)

**Context:** Need map rendering + tiles + routing + geocoding without paid provider.

**Decision:** OSM tiles + MapLibre GL + OSRM (routing) + Photon (geocoding) + Valhalla (alt routing).

**Consequences:** ✓ Free, open-source, no API keys needed. ✗ Self-host tile server; OSRM only works with preprocessed data.

---

## ADR-0006: React Native + Expo

**Status:** Accepted (2026-01-01)

**Context:** Need to ship rider-mobile and driver-mobile from one codebase.

**Decision:** Expo SDK 51+ with managed workflow.

**Consequences:** ✓ OTA updates possible. ✗ Some native modules limited; we picked Expo to reduce startup.

**Alternatives:** Bare React Native (no OTA out of box), Flutter (no shared code with web), iOS/Android native (duplicated effort).

---

## ADR-0007: Cash + Wallet only (MVP payments)

**Status:** Superseded by ADR-0013 (2026-01-01)

**Context:** MVP needs payment method. Adding Stripe in MVP scope is non-trivial + adds external dep.

**Decision:** Cash + internal wallet. Defer Stripe to V1.

**Consequences:** ✓ No PCI compliance burden. ✗ Limited conversion for users without cash on hand.

**Superseded:** ADR-0013 permanently removes Stripe. The target market (Algeria) has no online/card payment infrastructure, so cash-on-delivery + internal wallet is the final model — Stripe is not deferred, it is dropped.

---

## ADR-0008: Single-region Postgres (MVP)

**Status:** Accepted (2026-01-01)

**Context:** Per NFR — start simple, scale later.

**Decision:** Single primary Postgres for MVP. Add streaming + replicas in V1.5.

**Consequences:** ✓ Simpler ops. ✗ Single point of failure for V1.

---

## ADR-0009: BullMQ + Redis for matching

**Status:** Accepted (2026-01-01)

**Context:** Real-time matching engine needs job orchestration.

**Decision:** BullMQ on Redis with worker autoscaling.

**Consequences:** ✓ Same Redis as cache + pub/sub. ✗ Requires Redis HA for queue durability.

**Alternatives:** Custom worker on Postgres (LISTEN/NOTIFY), Celery (Python), AWS SQS (managed but cloud).

---

## ADR-0010: Socket.IO (not raw WebSocket)

**Status:** Accepted (2026-01-01)

**Context:** Need bidirectional real-time push to thousands of mobile + web clients.

**Decision:** Socket.IO 4 with rooms + Redis adapter.

**Consequences:** ✓ Auto-reconnect + rooms + JSON messages. ✗ Slightly higher overhead than raw WS.

---

## ADR-0011: Conventional Commits + SemVer

**Status:** Accepted (2026-01-01)

**Context:** Need predictable release cadence.

**Decision:** Conventional commits enforced via commitlint. Versions automated via changesets or manual.

---

## ADR-0012: Strict TypeScript

**Status:** Accepted (2026-01-01)

**Context:** Same hang between mobile + web + backend; want compile-time safety.

**Decision:** `strict: true` + `noImplicitAny` + `noUncheckedIndexedAccess`.

**Consequences:** ✓ Catches entire classes of bugs at build time. ✗ Initial learning curve.

---

## ADR-0013: Remove Stripe — Cash-on-Delivery Only

**Status:** Accepted (2026-07-25)

**Context:** The MVP payment system initially included Stripe integration code (PaymentIntent, webhooks, card tokenization). This added external dependency, PCI compliance burden, and complexity without being needed for the target market where cash is the primary payment method.

**Decision:** Remove all Stripe integration code and implement a pure cash-on-delivery model with internal wallet as the only two payment methods. Drivers confirm cash receipt in-app; settlement (75/25 split) occurs atomically on confirmation.

**Consequences:** ✓ Zero external payment dependencies. ✓ No PCI scope. ✓ Simpler testing (no sandbox/webhook mocking). ✓ Faster development iteration. ✗ No card payments until V2. ✗ Requires driver discipline to confirm cash receipt.

**Alternatives:** Keep Stripe as optional (rejected: unused code adds maintenance burden), Mock Stripe in dev (rejected: false confidence in integration).

---

## ADR-0014: Automated Driver Suspension System

**Status:** Accepted (2026-07-25)

**Context:** Need a mechanism to maintain service quality by automatically suspending drivers who exhibit poor performance (low ratings, unconfirmed payments, excessive complaints, high cancellation rates). Manual admin-only suspension is insufficient for scale.

**Decision:** Implement threshold-based automatic suspension with escalation: temporary (7 days) → permanent (after 3 temporary suspensions). Evaluation runs on every trip completion. Admin retains override capability (manual suspend/lift).

**Consequences:** ✓ Proactive quality control without constant admin monitoring. ✓ Graduated escalation gives drivers opportunity to improve. ✓ Full audit trail via DriverSuspension model. ✗ Risk of false positives at thresholds (mitigated by admin override). ✗ Requires careful threshold tuning.

**Alternatives:** Admin-only manual suspension (rejected: doesn't scale), ML-based scoring (rejected: over-engineered for MVP), Strike system without auto-suspension (rejected: too lenient).

---

## ADR-0015: Autonomous Multi-Agent E2E Testing Harness

**Status:** Accepted (2026-07-25)

**Context:** Need to validate end-to-end system behavior across multiple user roles (rider, driver, admin) interacting concurrently with the live backend. Traditional unit/integration tests don't capture cross-role interaction failures.

**Decision:** Build a self-contained E2E harness (`tests/e2e/run-e2e.ts`) using zero external dependencies (native `fetch`, `node:http`). Agents authenticate as real users and execute multi-step scenarios in parallel. Live SSE-powered HTML dashboard at port 9473 for real-time monitoring.

**Consequences:** ✓ Tests real API behavior end-to-end. ✓ Parallel scenario execution catches race conditions. ✓ Visual dashboard for non-developer stakeholders. ✓ No test framework dependency (runs anywhere with Node.js). ✗ Requires live backend (not suitable for CI without Docker). ✗ Test data accumulates in database.

**Alternatives:** Playwright E2E (browser-only, doesn't test API directly), Jest + Supertest (sequential, no live dashboard), k6 (load-focused, not scenario-focused).

---

## Lessons Learned

### Database Migration Discipline

- **Always run `prisma db push` or `prisma migrate dev` after schema changes** before testing. The E2E harness initially failed 4/6 scenarios because new columns (`completedTrips30d`, `unconfirmedPayments`, `DriverSuspension` table) didn't exist in the database.
- Prisma advisory locks can get stuck if the backend is running during migration. **Stop the backend before running migrations**, or use `prisma db push` which doesn't use advisory locks.
- After `prisma db push`, always run `npx prisma generate` to regenerate the client (though `db push` does this automatically).

### TypeScript Strict Mode (`exactOptionalPropertyTypes`)

- The project uses `exactOptionalPropertyTypes: true` which means `undefined` cannot be assigned to optional properties explicitly. Use conditional spreads (`...(value ? { key: value } : {})`) instead of `key: value | undefined`.
- When spreading `Partial<T>` into a full `T` object, cast with `as T` to satisfy the compiler.
- `Object is possibly 'undefined'` errors on indexed access require optional chaining (`?.`) with fallback (`?? ''`).

### E2E Harness Design Patterns

- Health check endpoint must match the actual route registration (`/health/live`, not `/health` or `/api/v1/health`).
- Use `Promise.allSettled` (not `Promise.all`) for parallel scenarios so one failure doesn't abort others.
- SSE (Server-Sent Events) is ideal for live dashboards — simpler than WebSocket for one-way data flow.
- `tsx` handles ESM TypeScript natively; `import.meta.url` errors from `tsc --noEmit` are false positives when using tsx runtime.
- Background processes with `nohup` + `tsx watch` fail with EBADF (stdin issue). Use `tsx` without `--watch` for background execution.

### Payment System Design

- Atomic transactions (`prisma.$transaction`) are essential for wallet operations to prevent partial updates.
- Idempotent payment creation (check existing payment before creating) prevents double-charges on retry.
- Late confirmation tracking (>24h) provides data for performance scoring without blocking the driver.
- The 75/25 split should use `Math.round(x * 100) / 100` for consistent 2-decimal precision.

---

## Decision Index

| ID | Title | Status |
|----|-------|--------|
| 0001 | npm workspaces monorepo | Accepted |
| 0002 | Fastify backend | Accepted |
| 0003 | Prisma ORM | Accepted |
| 0004 | Local auth MVP | Accepted |
| 0005 | OSM + MapLibre | Accepted |
| 0006 | React Native + Expo | Accepted |
| 0007 | Cash + Wallet only | Accepted |
| 0008 | Single-region Postgres | Accepted |
| 0009 | BullMQ + Redis matching | Accepted |
| 0010 | Socket.IO | Accepted |
| 0011 | Conventional commits | Accepted |
| 0012 | Strict TypeScript | Accepted |
| 0013 | Remove Stripe — Cash-on-Delivery | Accepted |
| 0014 | Automated Driver Suspension | Accepted |
| 0015 | Multi-Agent E2E Harness | Accepted |

## Related

- [[TechStack]]
- [[Architecture]]
- [[CodingStandards]]
