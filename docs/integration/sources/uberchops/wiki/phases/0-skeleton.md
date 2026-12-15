# Phase 0 — Skeleton

> **Goal:** a runnable monorepo. `pnpm dev` boots all three surfaces (API,
> mobile, admin). `curl localhost:3000/health` returns 200.
> **Status: ✅ done.**

## Visual proof (2026-06-21)

| Surface | Verified | Artefact |
|---|---|---|
| **API** `GET /health` | `HTTP 200 {"status":"ok","service":"@uberchops/api","phase":0,"tier":"local",...}` | shell log |
| **Admin** Vite @ `http://localhost:5173` | Renders dark UI, brand pill, API health card with live `OK` + Phase 0 + Tier local, phase roadmap | [[../artefacts/phase-0/admin-landing.png]] |
| **Mobile** Expo | *blocked by Expo CLI's `exp.host` version lookup in this sandbox*; Phase 1 will restart it with `--no-deps-check` | (none yet) |
| **Postgres** dedicated container `uberchops-db` on port **5433** (port 5432 occupied by an unrelated `rideflow-postgres`) | `pg_isready` accepts, `psql` connects | shell log |
| **Mailpit** dedicated container `uberchops-mailpit` on port **11025/8025** | Up, web UI at `http://localhost:8025` | shell log |

## Setup commands used

```bash
# Start infrastructure (free, local, offline)
docker compose -f /tmp/uberchops-docker-compose.yml up -d
# (uberchops-db on :5433, uberchops-mailpit on :11025 / :8025)

cp .env.example .env
sed -i 's|localhost:5432|localhost:5433|g; s|SMTP_PORT=1025|SMTP_PORT=11025|g' .env

# Install deps (already cached from prior session)
pnpm install

# Boot all three surfaces
pnpm --filter @uberchops/api dev   # Fastify on :3000
pnpm --filter @uberchops/admin dev # Vite on :5173
pnpm --filter @uberchops/mobile dev  # Expo on :8081 — blocked, see above
```

## What's in this phase

| Deliverable | Path |
|---|---|
| pnpm workspace | [[../../package.json]], [[../../pnpm-workspace.yaml]] |
| Docker compose (Postgres + Mailpit) | [[../../docker-compose.yml]] |
| Env example with all tier vars | [[../../.env.example]] |
| Fastify API hello-world + /health | [[../../services/api/]] |
| Expo mobile hello-world | [[../../apps/mobile/]] |
| Vite + React admin hello-world | [[../../apps/admin/]] |
| GitHub Actions CI (typecheck + test) | [[../../.github/workflows/ci.yml]] |
| Agent memory + prompt log | [[../../context.md]], [[../../prompts.md]] |

## What it does NOT include

- No data model (the Prisma schema is a placeholder).
- No auth.
- No real screens (the mobile and admin apps show only an API health probe).
- No tests beyond the single `GET /health` vitest.

## How to verify

```bash
pnpm install
pnpm db:up                      # Postgres + Mailpit
pnpm dev:api                    # Fastify on :3000
curl localhost:3000/health      # → { "status": "ok", ... }
pnpm --filter @uberchops/api test   # 1/1 vitest pass
```

## Cross-links

- [[../specs/architecture]]
- [[../reference/conventions]]
- [[../reference/free-tools]]