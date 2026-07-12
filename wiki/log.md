---
title: Wiki Log
status: draft
last_updated: 2026-07-11
---

# Wiki Log

Timestamped entries for all wiki changes. Append a new entry here when adding/editing wiki pages.

---

## 2026-07-11 — Initial Wiki Bootstrap | System Scaffold

**Author:** Hermes Agent + Spec-driven foundation

**Summary:** Initial creation of the full UberCole living wiki from spec-first master prompt.

**Pages created (25 top-level):**

- [[Overview]]
- [[Vision]]
- [[Architecture]]
- [[Roadmap]]
- [[BusinessRules]]
- [[FunctionalRequirements]]
- [[NonFunctionalRequirements]]
- [[TechStack]]
- [[Security]]
- [[CodingStandards]]
- [[GitWorkflow]]
- [[Deployment]]
- [[APIStandards]]
- [[TestingStrategy]]
- [[PerformanceTargets]]
- [[Scalability]]
- [[ErrorHandling]]
- [[Accessibility]]
- [[Localization]]
- [[Monitoring]]
- [[Analytics]]
- [[IncidentResponse]]
- [[ReleaseProcess]]
- [[DecisionLog]] (12 ADRs)
- [[RiskRegister]]
- [[Glossary]]
- [[FAQ]]
- [[Contributing]]
- [[index|index.md]]

**Module pages created (22):** [[Authentication|Auth]] · [[Users]] · [[Drivers]] · [[Vehicles]] · [[Trips]] · [[Pricing]] · [[Matching]] · [[Realtime]] · [[Payments]] · [[Wallet]] · [[CashPayments]] · [[Promotions]] · [[Notifications]] · [[Messaging]] · [[Ratings]] · [[Reviews]] · [[Support]] · [[Dispatcher]] · [[Admin]] · [[Analytics]] · [[Maps]] · [[OfflineSync]]

**Foundation scaffold created:**

- Monorepo structure (apps/* + packages/*)
- Docker Compose local stack (PostgreSQL + Redis + MinIO + OSRM + Valhalla + Photon)
- Fastify backend with auth (JWT + Argon2), trip routes, Socket.IO realtime
- Prisma schema (32 models: User, RiderProfile, DriverProfile, Vehicle, Trip, Pricing, Wallet, etc.)
- Shared types package
- Design system docs (ScreenRegistry, DesignTokens, PatternLibrary)

---

## 2026-07-11 — Backend Loop Pass + Testing + CI | System Scaffold

**Summary:** Backend implementation loop — wrote, built, type-checked, fixed, committed.

**Backend completed:**
- 10 REST route files (auth, user, driver, trip, pricing, wallet, rating, admin, notification, health)
- Socket.IO realtime handlers (driver location, trip status, chat messages)
- BullMQ matching worker (5-driver cascade with 30s timeout)
- Prisma schema (32 models) — `prisma generate` succeeds
- Seed script (admin/rider/driver + 6 pricing tiers + promotion code)
- `npm install` passed
- `npx tsc --noEmit` — **0 errors** ✓

**Testing:**
- `auth.routes.test.ts` — 8 integration test cases (register, login, refresh rotation, validation)
- `vitest.config.ts` — coverage thresholds at 80% lines

**CI/CD:**
- `.github/workflows/ci.yml` — 3 jobs: quality (lint+typecheck+build), test (Postgres+Redis services, prisma migrate, test), security (npm audit)

**Auth API endpoints implemented (per [[Modules/Authentication|Authentication module spec]]):**
- POST /api/v1/auth/register (email OR phone + password, Argon2id hashing)
- POST /api/v1/auth/login (JWT access 15m + refresh 7d with rotation)
- POST /api/v1/auth/refresh (token rotation revokes old)
- POST /api/v1/auth/logout (revokes refresh tokens)
- GET /api/v1/auth/me (current user profile)

**Trip API endpoints (per [[Modules/Trips|Trips module spec]]):**
- POST /api/v1/trips (fare estimate + matching queue)
- GET /api/v1/trips (paginated list with role-based filter)
- GET /api/v1/trips/:id (detail with authz)
- POST /api/v1/trips/:id/cancel (state-machine guarded)
- POST /api/v1/trips/:id/rate (rating + average update)

**Pending:** Frontend scaffolds for 4 apps (3 parallel subagents in-flight)

---

## 2026-07-11 — Frontend Scaffolds Complete | Loop Iteration

**Summary:** All 4 frontend apps now have functional source trees.

**frontend/scaffolds:**

| App | Stack | Key Files |
|-----|-------|-----------|
| admin-web | Next.js 15 + Shadcn UI + Tailwind | Dashboard, Login, Button/Card/Input, useAuth store |
| dispatcher-web | Next.js 15 + MapLibre GL | dispatch-map.tsx (live OSM + driver markers), ActiveRidesPanel |
| rider-mobile | Expo SDK 51 + nativewind | (auth)/login+register, (tabs)/home with MapView, expo-secure-store |
| driver-mobile | Expo SDK 51 + nativewind | (tabs)/dashboard with offer accept/decline, online toggle, Socket.IO |

**Backend tsc state:** ✓ 0 errors
**Total commits:** 4
**Total tracked files:** 118
**Sub-agents used:** 5 dispatched, 2 timed out (absorbed manually)

**What each app can do today (out of the box, when wired up):**
- Login → redirects to role-specific dashboard
- Real-time Socket.IO for: driver location (dispatcher), trip:offer (driver), trip:status updates
- Map rendering via OSM tiles + MapLibre (web) and react-native-maps (mobile)
- JWT access + refresh token lifecycle

**Next iteration (loop step):**
- Add app-level routing (e.g., admin-web users/drivers/promotions screens)
- Add pricing engine integration
- Add API contract tests
- Add ESLint tuning for backend
- Add production Docker image builds
