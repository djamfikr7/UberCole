---
title: Deployment Architecture
status: draft
last_updated: 2026-07-11
---

# Deployment Architecture

Local-first development with Docker Compose. Production deploys prepared but environment-agnostic.

---

## Local Dev Stack (docker compose)

`infrastructure/docker-compose.yml` orchestrates:

| Service | Port | Purpose |
|---------|------|---------|
| PostgreSQL 16 + PostGIS | 5432 | Primary DB |
| Redis 7 | 6379 | Cache + queue + pub/sub |
| MinIO | 9000 (API), 9001 (console) | Object storage |
| OSRM | 5000 | Routing |
| Valhalla | 8002 | Alt routing |
| Photon | 2322 | Geocoding |

### Start

```bash
cd infrastructure
docker compose up -d

# First time only: prepare OSRM/Photon data
./../scripts/prepare-osrm.sh <OSM-region-file-or-URL>
```

### Data Volumes

| Volume | Service |
|--------|---------|
| `postgres-data` | postgres |
| `redis-data`    | redis |
| `minio-data`    | minio |
| `./osrm-data`   | osrm (host bind mount) |
| `./valhalla-data` | valhalla |
| `./photon-data` | photon |

## Application Layout

```
apps/
  backend/         → port 3001 (REST), 3002 (Socket.IO)
  admin-web/       → port 3000 (Next.js)
  dispatcher-web/  → port 3003 (Next.js)
  rider-mobile/    → Expo dev server 8081
  driver-mobile/   → Expo dev server 8082
```

Backend dev:

```bash
npm run dev -w @ubercole/backend
```

Web clients dev:

```bash
npm run dev -w @ubercole/admin-web
npm run dev -w @ubercole/dispatcher-web
```

## Environment Management

### `.env.example` template

```ini
# Database
DATABASE_URL=postgresql://ubercole:ubercole@localhost:5432/ubercole

# Redis
REDIS_URL=redis://localhost:6379

# MinIO
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=ubercole
MINIO_SECRET_KEY=ubercole123
MINIO_BUCKET=ubercole

# Auth
JWT_SECRET=<minimum-32-char-secret>
JWT_REFRESH_SECRET=<minimum-32-char-secret>

# Server
PORT=3001
SOCKET_IO_PORT=3002
NODE_ENV=development

# Map services
OSRM_URL=http://localhost:5000
VALHALLA_URL=http://localhost:8002
PHOTON_URL=http://localhost:2322

# CORS
CORS_ORIGIN=http://localhost:3000,http://localhost:3003
```

### Production

Production secrets are environment-injected (Docker secrets, k8s Secret, or platform env). Never bake `.env` into image.

## Database Migrations

```bash
# Create migration
npm run -w @ubercole/backend db:migrate -- --name <description>

# Apply in production
npm run -w @ubercole/backend db:migrate -- deploy

# Reset (dev only)
npm run -w @ubercole/backend db:reset
```

Migrations are versioned in `apps/backend/prisma/migrations/` and committed.

## Production Deployment (Target Architecture)

### Container Build

Each app ships a Docker image:

```bash
docker build -t ubercole/backend:<sha> ./apps/backend
docker build -t ubercole/admin-web:<sha> ./apps/admin-web
docker build -t ubercole/dispatcher-web:<sha> ./apps/dispatcher-web
```

### Targets (preferred to least)

1. **Self-hosted k3s/k8s**
   - Helm charts or Kustomize manifests
   - Single-region to start; multi-region in V2
2. **Docker Swarm**
   - Simpler than k8s, sufficient for moderate scale
3. **Single VM + Docker Compose + Nginx + Caddy**
   - Suitable for V1 MVP if traffic < 5k concurrent users

### Reverse Proxy / TLS

Caddy or Nginx terminates TLS in front of all services:

```
api.ubercole.com    → backend:3001
realtime.ubercole.com → backend:3002 (WSS)
admin.ubercole.com  → admin-web:3000
dispatch.ubercole.com → dispatcher-web:3003
```

### Auto-scaling

- Stateless backend pods scaled horizontally (HPA on CPU + custom metric)
- Postgres vertical scale first; streaming replicas for reads
- Redis cluster for cache, scale on memory
- Socket.IO: requires sticky sessions OR Redis adapter (preferred)

## CI/CD Pipeline

### GitHub Actions workflow (`.github/workflows/ci.yml`)

```
PR opened / push to branch
  ↓
  install (npm ci)
  ↓  in parallel
  ├→ lint (eslint)
  ├→ typecheck (tsc)
  ├→ unit tests (vitest)
  ├→ build
  ↓
  pr-comment with results
```

### On merge to main

```
build images → push to registry → update staging → smoke tests
                                             ↓
                                  manual approval
                                             ↓
                                  deploy to prod
```

See [[ReleaseProcess]].

## Smoke Tests (Pre/Post Deploy)

```bash
curl http://localhost:3001/health/live    # should 200
curl http://localhost:3001/health/ready   # should 200 with all checks ok
# Database query
# Socket.IO connection test
# MinIO bucket upload test
```

## Rollback Procedure

1. Tag last-known-good image
2. Re-deploy previous image: `docker-compose pull && docker-compose up -d`
3. If database migration: forward-fix (don't roll back) — schema changes compatible
4. Page on-call if RTO > 5 minutes

## Related

- [[Infrastructure]] (separate /infrastructure docs)
- [[ReleaseProcess]]
- [[IncidentResponse]]
- [[Monitoring]]
