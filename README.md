# UberCole

Algeria-first, cash-first, local-first ride-hailing super-app — built from the
UberCole snapshot and consolidated with ideas harvested from the other local
ride-hailing projects (see `docs/integration/`).

## Apps & packages

| Path | What |
|---|---|
| `apps/backend` | Fastify 5 + Prisma 6 API, Socket.IO, BullMQ workers (`:3001` HTTP, `:3002` sockets, `/docs`, `/metrics`, `/health`) |
| `apps/rider-mobile` | Rider Expo app |
| `apps/driver-mobile` | Driver Expo app |
| `apps/merchant-mobile` | Merchant Expo app |
| `apps/admin-web` | Admin dashboard (Next.js) |
| `apps/dispatcher-web` | Dispatcher console (Next.js) |
| `packages/*` | `ui`, `shared` (i18n FR/AR/EN, DZD), `types`, `api`, `utils` |

## Quick start

Prerequisites: Node ≥ 20. Docker is needed only for the full local stack
(PostgreSQL/PostGIS, Redis, MinIO, OSRM, Valhalla, Photon).

```powershell
npm ci
npx prisma generate --schema apps/backend/prisma/schema.prisma
Copy-Item .env.example .env          # root values for Docker Compose / shared config
Copy-Item .env.example apps\backend\.env  # then fill in values (backend dev script reads this file)

# Optional infrastructure
npm run docker:up

# Backend only (unit tests below do not need the DB)
npm run dev -w @ubercole/backend
```

## Verify

```powershell
# Backend typecheck (needs generated Prisma client)
npm run typecheck -w @ubercole/backend

# Backend unit tests (excludes the PostgreSQL-backed auth integration suite)
npm test -w @ubercole/backend -- --exclude src/routes/auth.routes.test.ts

# Full suite (needs PostgreSQL on localhost:5432 + test DB)
npm test -w @ubercole/backend

# E2E (needs Docker stack + seeded DB + running backend)
npm run test:e2e
```

## Where things live

- **Vision & rules:** `CLAUDE.md`, `wiki/Vision.md`, `wiki/BusinessRules.md`, `wiki/DecisionLog.md`
- **Known gaps:** `wiki/GapAnalysis.md`
- **Consolidation blueprint/backlog:** `docs/integration/02-consolidated-blueprint.md`, `03-implementation-backlog.md`
- **Idea provenance:** `docs/integration/01-idea-inventory.md`, raw sources in `docs/integration/sources/`
- **Money/design integration:** `docs/integration/00-yassir-knowledge-base.md`
- **Project selection audit:** `SELECTION_REPORT.md`

## Notes

- Money is cash/wallet/BaridiMob-reference only — no card payments (ADR-0013).
- `GET /metrics` returns Prometheus text; set `METRICS_TOKEN` to require a bearer token.
- Session revoke API: `GET /api/v1/auth/sessions`, `DELETE /api/v1/auth/sessions/:id`,
  `POST /api/v1/auth/sessions/revoke-others|revoke-all` (client UI pending).
- Ratings expose both `avgRating` and recency-weighted `weightedRating` (90-day half-life).
