---
title: Decision Log
status: draft
last_updated: 2026-07-11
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

**Status:** Accepted (2026-01-01)

**Context:** MVP needs payment method. Adding Stripe in MVP scope is non-trivial + adds external dep.

**Decision:** Cash + internal wallet. Defer Stripe to V1.

**Consequences:** ✓ No PCI compliance burden. ✗ Limited conversion for users without cash on hand.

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

## Related

- [[TechStack]]
- [[Architecture]]
- [[CodingStandards]]
