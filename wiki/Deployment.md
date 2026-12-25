---
title: Deployment Architecture & Production Runbook
status: implemented
last_updated: 2026-08-25
---

# Deployment Architecture & Production Runbook

Local-first development with Docker Compose. Production deploys via Docker Compose + Caddy on a single VM (V1), with k8s migration path for V2.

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
| ~~Photon~~ | ~~2322~~ | ~~Geocoding~~ **DISABLED** (2026-08-25): Official Docker image removed from Hub; backend falls back to public https://photon.komoot.io |

**Note (2026-08-25):** Photon container is disabled in `docker-compose.yml` because the official `komoot/photon` image was removed from Docker Hub. The backend automatically falls back to the public Photon API when the local instance is unreachable. Re-enable if a valid Docker image becomes available.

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

## Production Deployment Runbook

### Prerequisites

| Requirement | Details |
|-------------|--------|
| VM | Ubuntu 22.04+, 4 vCPU, 8 GB RAM minimum |
| Docker | Engine 24+ with Compose v2 plugin |
| DNS | A records: `api.`, `realtime.`, `admin.`, `dispatch.` → VM IP |
| Ports | 80, 443 open to internet; 3001/3002/3000/3003 internal only |
| Secrets | `.env` file with production values (never committed) |

### Step 1: Build Images

```bash
# From repo root
export IMAGE_TAG=$(git rev-parse --short HEAD)

docker build -f apps/backend/Dockerfile -t ubercole/backend:$IMAGE_TAG .
docker build -f apps/admin-web/Dockerfile -t ubercole/admin-web:$IMAGE_TAG .
docker build -f apps/dispatcher-web/Dockerfile -t ubercole/dispatcher-web:$IMAGE_TAG .
```

### Step 2: Configure Environment

```bash
cp .env.example .env
# Edit .env with production secrets:
#   - Strong JWT_SECRET + JWT_REFRESH_SECRET (64+ chars)
#   - POSTGRES_PASSWORD (strong random)
#   - REDIS_PASSWORD
#   - CORS_ORIGIN=https://admin.ubercole.com,https://dispatch.ubercole.com
#   - NEXT_PUBLIC_API_URL=https://api.ubercole.com
#   - Notification channel keys (FCM, Twilio, SES) if available
```

### Step 3: Prepare Map Data (first deploy only)

```bash
cd infrastructure
./../scripts/prepare-osrm.sh <algeria-latest.osm.pbf>
# Photon data: download from download1.bbbike.org/osm/photon/
```

### Step 4: Start Services

```bash
cd infrastructure
docker compose -f docker-compose.prod.yml --env-file ../.env up -d

# Verify health
curl -s http://localhost:3001/health/live   # {"status":"alive"}
curl -s http://localhost:3001/health/ready  # all checks "ok"
```

### Step 5: Verify Deployment

```bash
# API smoke test
curl https://api.ubercole.com/health/ready

# Admin panel
curl -sI https://admin.ubercole.com  # 200

# Dispatcher
curl -sI https://dispatch.ubercole.com  # 200

# Socket.IO
curl "https://realtime.ubercole.com/socket.io/?EIO=4&transport=polling"  # 200
```

### Step 6: Seed Admin User (first deploy only)

```bash
docker exec ubercole-backend npx tsx prisma/seed.ts
```

---

## Rollback Procedure

1. Identify last-known-good tag: `git log --oneline -5`
2. Rebuild previous image OR retag: `docker tag ubercole/backend:<prev> ubercole/backend:latest`
3. Redeploy: `docker compose -f docker-compose.prod.yml up -d backend`
4. Database migrations are forward-only (never roll back schema)
5. If RTO > 5 min: page on-call per [[IncidentResponse]]

---

## Scaling Guidelines (V1 → V2)

| Component | V1 (single VM) | V2 (k8s) |
|-----------|----------------|----------|
| Backend | 1 container | HPA 2–10 pods |
| Socket.IO | Same process | Redis adapter + sticky sessions |
| PostgreSQL | Single instance | Primary + streaming replica |
| Redis | Single instance | Redis Cluster (3 nodes) |
| Web apps | 1 container each | 2+ replicas behind LB |

---

## Backup & Disaster Recovery

| Asset | Method | Frequency | RPO |
|-------|--------|-----------|-----|
| PostgreSQL | `pg_dump` to S3/MinIO | Daily + WAL archiving | 1 hour |
| Redis | RDB snapshot (volume) | Continuous | 5 min |
| MinIO | Bucket replication | Continuous | 0 |
| Map data | Re-downloadable | N/A | N/A |

```bash
# Manual backup
docker exec ubercole-postgres pg_dump -U ubercole ubercole | gzip > backup-$(date +%F).sql.gz
```

---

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

### On merge to master

```
build images → tag with git SHA → push to registry
  ↓
deploy to staging → smoke tests (scripts/smoke-test.sh)
  ↓
manual approval gate
  ↓
deploy to production (docker compose -f docker-compose.prod.yml up -d)
```

See [[ReleaseProcess]].

## Smoke Tests (Pre/Post Deploy)

```bash
# Run the full smoke suite
bash scripts/smoke-test.sh

# Or manual checks:
curl http://localhost:3001/health/live    # 200 {"status":"alive"}
curl http://localhost:3001/health/ready   # 200 all checks "ok"
# Auth: POST /api/v1/auth/login → 200 + token
# Trip: POST /api/v1/trips → 201
# Socket.IO: ws://localhost:3002 → connection established
```

## Related

- [[Infrastructure]] (separate /infrastructure docs)
- [[ReleaseProcess]]
- [[IncidentResponse]]
- [[Monitoring]]
