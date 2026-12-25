# 11. Deployment and capacity: local vs cloud, backups, security

**Audience:** the project owner (non-technical) and the engineers who will run UberCole.
**Question answered:** "Can we run it locally or in the cloud? How many users can each setup handle? What about backups, maintenance, migration, security, redundancy?"
**Project:** UberCole (Algeria-first, cash-first, local-first). Everything here is written against this repository at `D:\project01\Haing drive`.

> **Short answer.** Both work. Local is for building and demos, not for real customers. A small cloud VPS is enough for a one-city pilot. The same code grows to a larger cloud setup later. The platform is designed local-first, so no cloud account is required in the critical path (`docs/integration/02-consolidated-blueprint.md` §2.2-2.3).

**How to read this document.** Facts that come from a file cite the path. Numbers marked **(estimate)** are engineering estimates from assumptions, not measured load-test results. The repo has load-test *plans* (`docs/integration/02-consolidated-blueprint.md` §4) but no published results, so treat every capacity number as planning guidance until you run k6 against your own hardware.

---

## 0. Plain-language glossary

| Term | What it means here |
|---|---|
| **Concurrent user** | Someone using the app *at the same moment*, not someone who merely has an account. |
| **Registered user** | An account that exists. Most registered users are offline at any moment. |
| **DAU** | Daily active users: distinct people who used the app in a day. |
| **Socket** | An open live connection between a phone and the server (Socket.IO), used for live trip status and driver location. One active app = one socket. |
| **Connection pool** | The fixed number of database connections one backend process may use. Set to 10 in `apps/backend/.env` (`connection_limit=10`). |
| **PgBouncer** | A "valve" in front of PostgreSQL that lets many app processes share a few real database connections (`wiki/Scalability.md`). |
| **Replica** | A live copy of the database that follows the primary. Used for failover and read-only queries. |
| **PITR** | Point-in-time recovery: replay archived database logs to restore to any minute, not just last night's dump. |
| **RPO / RTO** | How much data you can lose (RPO) and how long recovery may take (RTO). The project targets RPO < 5 min, RTO < 30 min (`wiki/NonFunctionalRequirements.md`). |
| **VPS** | A rented virtual server (one machine in a data centre). |
| **Managed service** | A database/Redis/object-storage service that the cloud provider runs, patches and backs up for you. |
| **CDN** | A content delivery network: copies of web assets and map tiles served from many locations. |
| **WAL** | Write-ahead log: PostgreSQL's journal. Archiving it enables PITR and replicas. |

---

## 1. Two deployment pictures

### 1.1 LOCAL: one laptop or PC (today's default)

The whole platform runs in Docker on one machine. Phones connect over the same Wi-Fi with Expo Go.

```
┌──────────────────────────── ONE LAPTOP / PC (Windows, Linux or macOS) ────────────────────────────┐
│                                                                                                  │
│  Docker                                                                                           │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌────────────────────┐  │
│  │ PostgreSQL 16│  │ Redis 7      │  │ MinIO        │  │ OSRM         │  │ Valhalla           │  │
│  │ + PostGIS    │  │ cache/queues │  │ files, docs  │  │ routing :5000│  │ routing :8002     │  │
│  │ :5432        │  │ :6379        │  │ :9000/:9001  │  │              │  │                    │  │
│  └──────▲───────┘  └──────▲───────┘  └──────▲───────┘  └──────▲───────┘  └─────────▲──────────┘  │
│         │                 │                 │                 │                    │             │
│  ┌──────┴─────────────────┴─────────────────┴─────────────────┴────────────────────┴──────────┐  │
│  │ UberCole backend (Fastify 5, Node)                                                         │  │
│  │   REST API :3001     Socket.IO :3002     matching / negotiation / stale-state workers      │  │
│  │                                            (all in the same process)                      │  │
│  └──────────────────────────────────▲─────────────────────────────────────────────────────────┘  │
│                                     │                                                            │
│  ┌──────────────────────────────────┴──────┐   ┌─────────────────────────────────────────────┐  │
│  │ admin-web (Next.js) :3000                │   │ dispatcher-web (Next.js) :3003               │  │
│  └──────────────────────────────────▲──────┘   └──────────────────────────────────▲──────────┘  │
│                                     │                                             │             │
└─────────────────────────────────────┼─────────────────────────────────────────────┼─────────────┘
                                      │  same Wi-Fi / LAN                           │
              ┌───────────────────────┴─────────────┐          ┌──────────────────┴──────────────┐
              │ rider-mobile    Expo Go :8081       │          │ driver-mobile   Expo Go :8082   │
              │ merchant-mobile Expo Go :8083       │          │ staff browsers (admin/dispatch) │
              └─────────────────────────────────────┘          └─────────────────────────────────┘
```

What the repo actually contains for this picture (`infrastructure/docker-compose.yml`):

- PostgreSQL 16 + PostGIS, Redis 7, MinIO, OSRM, Valhalla.
- Photon (geocoding) is **disabled** because its official image was removed from Docker Hub; the backend falls back to the public `https://photon.komoot.io` service (`wiki/Deployment.md`, 2026-08-25 note).
- Backend ports 3001 (REST) and 3002 (Socket.IO); web apps 3000 and 3003; Expo dev servers 8081/8082/8083 (`wiki/Deployment.md` §Application Layout).
- The dev database URL in `apps/backend/.env` already sets `connection_limit=10&pool_timeout=15`.

**Good for:** development, demos, investor demos, training dispatchers, testing with simulated drivers (`driver-sim*.js` in the repo root).
**Not good for:** paying customers. It dies when the laptop sleeps, the disk fails, or the Wi-Fi drops.

### 1.2 CLOUD: VPS first, then scaled

At pilot size, the production compose file is a single VM with Caddy, the backend, both web apps, PostgreSQL and Redis (`infrastructure/docker-compose.prod.yml`). At scale, each piece moves to a managed service and the backend becomes several instances behind a load balancer.

```
                     ┌──────────────────────────────────────────────┐
   phones / browsers │                  INTERNET                    │
   (Expo Go in dev,  │                                              │
    store builds in  │                                              │
    production)      └──────────────────────────────────────────────┘
                                      │
                      ┌───────────────┴────────────────┐
                      ▼                                ▼
            ┌──────────────────┐             ┌──────────────────────┐
            │ CDN + DNS        │             │ TLS / load balancer  │
            │ web assets,      │             │ (Caddy today,        │
            │ map tiles        │             │  nginx/ALB later)    │
            └──────────────────┘             └──────────┬───────────┘
                                                        │
                  ┌──────────────────┬──────────────────┼──────────────────┐
                  ▼                  ▼                  ▼                  ▼
            ┌───────────┐      ┌───────────┐      ┌───────────┐      ┌───────────┐
            │ backend 1 │      │ backend 2 │      │ backend 3 │ ...  │ backend N │
            │ REST + WS │      │ REST + WS │      │ REST + WS │      │ REST + WS │
            └─┬───┬───┬─┘      └─┬───┬───┬─┘      └─┬───┬───┬─┘      └─┬───┬───┬─┘
              │   │   │          │   │   │          │   │   │          │   │   │
              │   │   └──────────┴───┼───┴──────────┴───┼───┴──────────┴───┼───┘
              │   │                  │                  │                  │
              │   │                  ▼                  ▼                  ▼
              │   │        ┌──────────────────┐  ┌──────────────┐  ┌────────────────┐
              │   │        │ Managed Redis    │  │ PgBouncer    │  │ Object storage │
              │   │        │ cache, GEO,      │  │ 100-1000     │  │ S3 / MinIO     │
              │   │        │ pub/sub adapter, │  │ connections  │  │ docs, photos   │
              │   │        │ BullMQ queues    │  └──────┬───────┘  └────────────────┘
              │   │        └──────────────────┘         │
              │   │                                     ▼
              │   │                    ┌───────────────────────────────────┐
              │   └───────────────────►│ PostgreSQL primary (managed)      │
              │                        │ automatic backups + WAL archive   │
              │                        └───────────────┬───────────────────┘
              │                             WAL stream │
              │                        ┌───────────────▼───────────────────┐
              └───────────────────────►│ Read replica + point-in-time WAL  │
                                       └───────────────────────────────────┘

   Maps: OSRM / Valhalla / Photon on a dedicated map host, or a hosted routing API
   Workers: matching / billing / notifications split into their own processes at scale
```

What is the same and what changes versus local:

| Piece | Local | Cloud |
|---|---|---|
| PostgreSQL | Container on the laptop | Container on the VM → managed PostgreSQL with backups, replica, PITR |
| Redis | Container | Container → managed Redis (adapter for Socket.IO, queues) |
| Backend | 1 process | 1 container → N instances behind a load balancer |
| Socket.IO | 1 process, no adapter | **Requires the Redis adapter** before running more than one instance (`docs/integration/02-consolidated-blueprint.md` §3.7) |
| Storage | MinIO volume | Managed S3-compatible bucket with versioning/replication |
| Maps | OSRM/Valhalla containers + public Photon fallback | Same, on a bigger host, or hosted routing |
| TLS | none (http://localhost) | Automatic HTTPS via Caddy (`infrastructure/Caddyfile`) |

> **Important engineering caveat.** Several background jobs (suspension expiry, shared-rides tick, stale-trip reaper) run on timers inside the API process, and the code explicitly assumes a single instance for the suspension timer (`apps/backend/src/index.ts:292-305`). If you run N backend instances, either keep the timer on one instance, add a Redis lock, or move workers to a separate process. BullMQ jobs themselves are lock-protected, but interval timers are not.

---

## 2. How many users can it handle?

### 2.1 The distinction that matters

- **Registered users** are accounts. They cost almost nothing while offline.
- **Concurrent active users** are the people connected right now. They cost sockets, memory, CPU and database writes.
- Capacity is almost always limited by **concurrency**, not registration.

Conversion rule used below (planning assumption, not measured): **peak concurrent riders ≈ 5% of registered rider accounts**, and **drivers online at peak ≈ 20% of driver accounts**. Ride-hailing is bursty, so the peak matters more than the average.

### 2.2 Capacity table (all numbers are estimates)

| Role | What "active" means | (a) Local single machine¹ | (b) Small cloud VPS² | (c) Scaled cloud³ |
|---|---|---:|---:|---:|
| **Rider** | app open, 1 socket, occasional API calls | 50–150 | 300–1,000 | 20,000–50,000 |
| **Driver** | online, location every 4–5 s, 1 socket | 10–30 | 60–200 | 4,000–10,000 |
| **Dispatcher** | web console open, polling every 4–5 s | 3–8 | 10–30 | 50–200 |
| **Admin** | web dashboard, occasional use | 1–3 | 3–10 | 20–100 |
| **Merchant** | app open, order bursts | 10–30 | 100–300 | 2,000–10,000 |
| **Total concurrent apps** | sockets + API | **~100–250** | **~500–1,500** | **~30,000–70,000** |
| Registered riders equivalent | concurrent ÷ 5% | ~1,000–3,000 | ~6,000–20,000 | ~400,000–1,000,000 |
| Driver accounts equivalent | online ÷ 20% | ~50–150 | ~300–1,000 | ~20,000–50,000 |

¹ Dev laptop/PC, 8 cores, 16 GB RAM, SSD, full Docker stack incl. map services.
² 4 vCPU / 8 GB is the documented minimum (`wiki/Deployment.md` §Prerequisites); 8 vCPU / 16 GB is realistic if maps also run on the box.
³ Managed PostgreSQL with replica, managed Redis, 4–10 backend instances, PgBouncer, Redis adapter, CDN.

**Reference points from the project's own documents (design targets, not measurements):**

| Source | Target |
|---|---|
| `infrastructure/docker-compose.prod.yml` header | "Single-VM deployment for V1 (up to ~5k concurrent users)" |
| `wiki/Scalability.md` | V1 MVP: 10k DAU, 1k concurrent riders, 200 drivers, 200 trips/min. V1.5: 100k DAU. V2: 1M DAU, 100k riders, 20k drivers, 15k trips/min |
| `wiki/NonFunctionalRequirements.md` | 100k concurrent riders, 20k drivers, 2,000 trips/min, 200k sockets, 1M+ DAU |

The single-VM "~5k concurrent" claim is plausible for *sockets*, but my safe planning number is lower (500–1,500) because the database, map services and the only backend process share that one box. My scaled-cloud estimate (20–50k concurrent riders) is deliberately below the wiki's 100k design target until load tests prove it.

### 2.3 The brief math behind the estimates

**Database connections.** `apps/backend/.env` sets `connection_limit=10` per backend process. PostgreSQL's default `max_connections` is 100. So:

- 1 backend = 10 connections → plenty of headroom.
- 10 backends = 100 connections → exactly the default limit, before admin/monitoring connections. At that point you need PgBouncer (the project plans 100–1000 pooled connections, `wiki/Scalability.md`) or a managed pooler.
- Prisma also holds connections during long transactions (payments, admin dashboards), which is why pool exhaustion is a known risk (`wiki/ResilienceAudit.md`).

**Sockets.** Roughly 50–100 KB of server memory per Socket.IO connection (estimate):

- 5,000 sockets ≈ 0.25–0.5 GB → fine on an 8 GB VPS.
- 100,000 sockets ≈ 5–10 GB → several backend instances, plus Redis adapter traffic.

**Redis memory.** The production compose caps Redis at 256 MB with `allkeys-lru` (`infrastructure/docker-compose.prod.yml:135`). That is fine for cache at pilot size, but **allkeys-lru can evict queued BullMQ jobs** under pressure. Use a separate Redis instance (or `noeviction`) for queues. 1–4 GB is the scaled estimate for cache + geo + queues.

**Driver location writes.** Each online driver emits a location every 4–5 s, and each emit does a Redis GEOADD, a database `updateMany` and a `trip.findFirst` (`wiki/ResilienceAudit.md`, `socket.handlers.ts`). That is ~0.2–0.25 write operations per driver per second:

- 100 drivers ≈ 20–25 writes/s → fine.
- 1,000 drivers ≈ 200–250 writes/s → a 4 vCPU Postgres on SSD will feel it.
- 10,000 drivers ≈ 2,000–2,500 writes/s → needs throttling/batching (already recommended in the audit) and a bigger database.

**Matching CPU.** Matching runs with concurrency 8 per process (`wiki/Scalability.md`), and each job costs maybe 10–50 ms of CPU plus queries (estimate):

- 200 trips/min ≈ 3.3 jobs/s → well under one core.
- 2,000 trips/min ≈ 33 jobs/s → 1–2 cores just for matching → separate worker process/instances.

**Storage.** A trip plus its payment, notifications and analytics rows is roughly 5–20 KB (estimate); 10,000 trips/day ≈ 50–200 MB/day ≈ 4.5–18 GB per 90 days. Driver documents (1–5 MB per driver, estimate) and delivery photos dominate object storage. Indexes typically add 30–50% over table size.

### 2.4 What breaks first, in order

1. **Database writes from driver locations** (the audit already flags this).
2. **Connection pool exhaustion** from long transactions and unbounded admin queries.
3. **Redis evictions** if queues share the 256 MB cache instance.
4. **Matching CPU** competing with API requests in the same process.
5. **Duplicate timers/workers** once you run more than one backend instance.

---

## 3. Database operations

### 3.1 Backup and restore

The project's documented baseline (`wiki/Deployment.md` §Backup & Disaster Recovery): daily `pg_dump` to S3/MinIO plus WAL archiving (RPO ~1 hour), Redis RDB snapshots, MinIO bucket replication. `wiki/NonFunctionalRequirements.md` asks for RPO < 5 min, RTO < 30 min, 90 days hot retention and a quarterly restore drill.

| What | How | How often | Keep | Where |
|---|---|---|---|---|
| PostgreSQL logical dump | `pg_dump -Fc` | Nightly 02:00 | 7 daily + 4 weekly + 6 monthly (90 days hot) | Local + offsite bucket |
| WAL archive | `archive_command` → object storage | Continuous | 7–30 days | Offsite (enables PITR) |
| Redis | AOF `everysec` + RDB | Continuous | 7 days | Offsite if queue loss matters |
| Object storage (documents, photos) | Bucket versioning + replication | Continuous | Per policy | Second bucket/region |
| Restore drill | Restore into scratch DB, smoke test | Quarterly | Evidence log | Scratch environment |

```bash
# Manual backup (documented in wiki/Deployment.md)
docker exec ubercole-postgres pg_dump -U ubercole -Fc ubercole > ubercole-$(date +%F).dump

# Restore drill
createdb -h localhost -U ubercole ubercole_restore
pg_restore -d ubercole_restore ubercole-2026-12-15.dump
cd apps/backend && npx prisma migrate status   # must report no pending migrations
# then boot the backend against ubercole_restore and run a login + create-trip smoke test
```

Rules: encrypt backups, copy them to a different machine/provider than the database, and **test the restore, not just the backup**. An untested backup is a hope, not a backup.

### 3.2 Maintenance

| Task | Frequency | Why / how |
|---|---|---|
| Autovacuum health | Weekly | Check dead tuples in `pg_stat_user_tables`; tune per-table if Trip/Notification bloat |
| `VACUUM (ANALYZE)` hot tables | Weekly or when bloat appears | Keeps planner statistics honest |
| Slow-query review | Weekly | `pg_stat_statements`; `EXPLAIN ANALYZE` on the top queries |
| Index bloat / unused indexes | Monthly | `pg_stat_user_indexes`; `REINDEX INDEX CONCURRENTLY` if needed |
| Long transactions / locks | Continuous alert | Set `idle_in_transaction_session_timeout`; a stuck transaction blocks vacuum |
| Disk space (data + WAL + backups) | Alert at 20% free | Running out of disk takes the DB down |
| Migration status | Before every deploy | `npx prisma migrate status`; watch for unfinished rows in `_prisma_migrations` |
| Partitioning | At ~10M Trip rows | Monthly partitions, per `wiki/Scalability.md` |
| Log retention | Weekly | Pino logs grow fast; rotate and archive |

### 3.3 Migrations

Migrations live in `apps/backend/prisma/migrations/`, are committed, and are applied with `prisma migrate deploy` (`wiki/Deployment.md` §Database Migrations).

> **Watch out:** the `db:migrate` script in `apps/backend/package.json` is development-oriented (`prisma migrate dev --name init`). In production use `npx prisma migrate deploy` from `apps/backend` with the production `DATABASE_URL`, or fix the script first.

Safe zero-downtime pattern — **expand → migrate → contract** (matches `wiki/ReleaseProcess.md` and `wiki/Deployment.md` §Rollback, "migrations are forward-only"):

1. **Expand:** add a nullable column / new table / new index (`CREATE INDEX CONCURRENTLY`). Nothing breaks.
2. **Deploy** code that writes both old and new shapes, reads the old one.
3. **Backfill** in batches (not one giant `UPDATE`), with progress logging.
4. **Switch reads** to the new shape; verify.
5. **Contract** in a later release: drop the old column/table only after nothing uses it.

Never drop or rename a column in the same release as the code that still uses it. Take a snapshot before every migration, test it on a copy of production data, set a short `lock_timeout`, and run during low traffic.

### 3.4 Security

| Layer | What to do | Where it is documented |
|---|---|---|
| In transit | TLS 1.3 at the edge (Caddy auto-HTTPS), HSTS; `sslmode=require` to managed Postgres; HTTPS for object storage | `infrastructure/Caddyfile`, `wiki/Security.md` |
| At rest | Encrypt the VPS disk, use provider encryption on managed DB/Redis, encrypt backups, MinIO server-side encryption | `wiki/NonFunctionalRequirements.md` (PII at rest), `wiki/Security.md` |
| Database roles | App role: SELECT/INSERT/UPDATE/DELETE only. Migration role: DDL. Backup role: read + replication. Admin: break-glass only. Never run the app as the Postgres superuser | This document; the compose `POSTGRES_USER` is a superuser by default |
| Secrets | `.env` is gitignored; `.env.example` is the template; production secrets via Docker secrets or platform secret manager. Rotate JWT secrets (rotation invalidates access tokens for ≤15 min, refresh tokens up to 7 days) | `wiki/Security.md` §Secrets Management, `apps/backend/src/index.ts:75-76` |
| Application access | RBAC per route + owner checks; Argon2id passwords; JWT 15 min + rotating refresh 7 days; rate limits | `wiki/Security.md`, `apps/backend/src/index.ts` |
| Row-level access | Server-side authorization is mandatory; PostgreSQL RLS only as defence-in-depth if direct DB access appears | `docs/integration/02-consolidated-blueprint.md` §5 |
| PII | Phone, email, name, documents, location. Redact logs; anonymise location history after 30 days; soft-delete + crypto-shred for deletion requests | `wiki/Monitoring.md`, `wiki/Security.md`, blueprint §3.5 |
| Admin surface | Restrict admin/dispatcher web to known IPs/VPN where possible; review the `AuditLog` table | `apps/backend/prisma/schema.prisma` (`AuditLog`), `wiki/Security.md` |

One honest caveat: Socket.IO currently allows `origin: '*'` (`apps/backend/src/index.ts:266`), and JWT secrets fall back to known dev values if environment variables are missing (`index.ts:75-76`). Both must be fixed before any public deployment.

### 3.5 Redundancy and failover

```
   Writers (backend, workers)
            │
            ▼
   ┌──────────────────┐      WAL (continuous)      ┌─────────────────────────┐
   │ PostgreSQL       │ ─────────────────────────► │ WAL archive → S3        │
   │ primary          │                            │ point-in-time recovery  │
   └───────┬──────────┘                            └───────────┬─────────────┘
           │ streaming replication                             │
           ▼                                                   │
   ┌──────────────────┐      nightly pg_dump -Fc     ┌─────────▼───────────┐
   │ Read replica     │ ───────────────────────────► │ Encrypted backups   │
   │ (failover)       │                              │ offsite bucket      │
   └──────────────────┘                              └─────────┬───────────┘
                                                               │ quarterly drill
   ┌──────────────────┐      bucket replication                ▼
   │ MinIO / S3 docs  │ ─────────────────────►  ┌──────────────────────────────┐
   │ versioning on    │                         │ Scratch DB → restore → smoke │
   └──────────────────┘                         │ test → measure RTO → destroy │
                                                └──────────────────────────────┘
```

| Layer | Today | Target |
|---|---|---|
| Database | One Postgres container | Streaming replica + automatic failover; PITR from WAL (`wiki/Scalability.md`, `wiki/RiskRegister.md` mentions Patroni at V1.5) |
| Application | One backend container | 2+ instances behind a load balancer |
| Redis | One container | Managed multi-AZ or replica + sentinel |
| Object storage | MinIO volume | Versioning + cross-region replication |
| Whole site | One VM (`infrastructure/docker-compose.prod.yml`) | Multi-AZ or at least separate DB host |

The current production compose is a **single point of failure**: one VM, one Caddy, one backend, one database. A host or disk failure is a full outage until you restore. That is acceptable for a pilot, not for a business that promises 99.95% uptime (`wiki/NonFunctionalRequirements.md`).

### 3.6 Monitoring: what to alert on

The project already defines alert rules (`wiki/Monitoring.md` §Alerting) and health endpoints `/health/live` and `/health/ready`.

| Alert | Threshold | Why it matters |
|---|---|---|
| Database unreachable | `/health/ready` 503 for 1 min | Everything stops |
| Connection pool | > 80–90% for 5 min | Requests will start queueing then failing |
| Replication lag | > 30 s | Failover would lose data |
| Disk space | < 20% warn, < 10% critical | Databases die when the disk fills |
| Backup age | > 26 h | You are unprotected |
| API p95 / p99 latency | p95 > 250 ms, p99 > 1 s | Users feel it; matches NFR targets |
| 5xx rate | > 5 errors/s for 5 min | Something is broken |
| Socket reconnect spike | > 5–10% of peers | Network or backend instability |
| Matching queue depth | > 200 jobs | Riders wait, dispatch stalls |
| Redis memory / evictions | > 80% or any key eviction | Queues or sessions may be lost |
| TLS certificate expiry | < 14 days | Caddy renews automatically, but watch it |
| Failed login spike | 10× baseline | Brute force or credential stuffing |

---

## 4. LOCAL vs CLOUD at a glance

| Dimension | LOCAL (laptop/PC) | CLOUD (VPS → scaled) |
|---|---|---|
| **Cost** | Hardware you own + electricity + internet. No subscription (estimate: one-off PC cost only) | VPS ~$20–80/mo for a pilot; the project's V1 sizing is ~$450/mo self-hosted (`wiki/Scalability.md`), plus domain, SMS/email usage, and managed-DB fees at scale (estimates) |
| **Uptime** | Best effort: only while the machine is on and online. No SLA | Provider SLA on hardware; app uptime depends on architecture. Project target: 99.95% API (`wiki/NonFunctionalRequirements.md`). Single VM ≈ 99.5–99.9% in practice (estimate) |
| **Backups** | Manual scripts, stored on the same disk → lost with the laptop | Automated dumps + WAL/PITR, offsite copies, restore drills |
| **Scaling** | One machine, fixed ceiling | Vertical first, then horizontal (more backend instances, DB replicas) |
| **Maps** | OSRM/Valhalla containers on the laptop; Photon disabled → public fallback (`infrastructure/docker-compose.yml`) | Same services on a dedicated map host, hosted routing API, CDN for tiles |
| **Storage** | MinIO on a local volume; limited disk | Managed S3-compatible bucket with versioning and replication |
| **Email/SMS** | Console stubs / dev keys (no real messages) | FCM push, Twilio SMS, SES email via env vars (`infrastructure/docker-compose.prod.yml`), or Algerian SMS gateways |
| **Security responsibility** | You do everything, including physical security | Shared: provider secures the data centre and hypervisor; you secure OS patches, DB roles, secrets, app config and access |
| **Legal / data residency** | Data stays wherever the machine is | Depends on the region and provider. For Algeria, Law 18-07 on personal data protection applies; choose an in-country or legally reviewed host, because managed services may replicate outside the region. Not legal advice — get a lawyer for this |

---

## 5. Recommended staged path

```
 Stage 0              Stage 1                 Stage 2                  Stage 3
 TODAY                PILOT                   GROWTH                   SCALE
 ┌──────────┐        ┌──────────────┐        ┌──────────────┐         ┌──────────────────┐
 │ 1 laptop │        │ 1 small VPS  │        │ app and DB   │         │ managed DB +     │
 │ full     │ ────►  │ + Postgres   │ ────►  │ separated,   │ ────►   │ replica + PITR,  │
 │ stack    │        │ nightly      │        │ PgBouncer,   │         │ managed Redis,   │
 │ demo,    │        │ backup + TLS │        │ 2 backends + │         │ 4-10 backends,   │
 │ dev      │        │ 100-500      │        │ Redis adapter│         │ CDN, 10-50k      │
 │          │        │ concurrent   │        │ 1-3k concurrent│       │ concurrent       │
 └──────────┘        └──────────────┘        └──────────────┘         └──────────────────┘
   ~0/mo              ~$30-80/mo (est.)       ~$100-250/mo (est.)      ~$450+/mo (ref.)
```

Stage 1 is the one to do first: a single small VPS, the production compose, TLS via Caddy, and **automated offsite Postgres backups**. That is enough for a one-city pilot of a few hundred concurrent users. Grow when a metric says so, not before:

> For a concrete zero-cost Stage 1 on Oracle Cloud's Always Free tier — exact resources, ARM image swaps and the resulting user numbers — see `docs/integration/15-oracle-oci-free-tier.md`.

| Trigger | Threshold | Action |
|---|---|---|
| API p95 latency | > 200 ms for 5 min | Add a backend instance, profile DB |
| DB connection use | > 80% | Add PgBouncer or raise pool carefully |
| Redis CPU/memory | > 70% / > 80% | Split cache and queues, raise memory |
| Matching queue depth | > 200 | Separate worker process |
| Socket reconnects | > 5% of peers/min | Check network, then scale sockets |

(Triggers from `wiki/Scalability.md` §Scaling Triggers.)

### 5.1 Minimum viable production checklist

- [ ] Production `.env` with strong, unique `JWT_SECRET`, `JWT_REFRESH_SECRET`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD` — no dev defaults (the backend falls back to known dev secrets if unset, `apps/backend/src/index.ts:75-76`)
- [ ] PostgreSQL and Redis not reachable from the internet (the prod compose does not publish 5432; verify with an external port scan)
- [ ] TLS on every public endpoint with automatic renewal (`infrastructure/Caddyfile`)
- [ ] Nightly encrypted `pg_dump` + WAL archiving if you want PITR; copies stored offsite
- [ ] One restore drill completed, with the recovery time recorded
- [ ] Every migration tested on a copy of production data, with a pre-migration snapshot
- [ ] Uptime check on `/health/live` and `/health/ready`, with an alert
- [ ] Alerts for disk, DB connections, 5xx, queue depth and backup age
- [ ] Socket.IO CORS restricted (currently `origin: '*'`, `apps/backend/src/index.ts:266`)
- [ ] Redis for BullMQ separated or set to `noeviction` (the prod cap is 256 MB `allkeys-lru`, `infrastructure/docker-compose.prod.yml:135`)
- [ ] Resource limits, restart policies and log rotation for every container
- [ ] Admin/dispatcher access restricted (IP allowlist or VPN) and the audit log reviewed
- [ ] Rate limits verified from outside (they are already in code)
- [ ] Load test at expected pilot peak (k6), and write down the safe concurrent number
- [ ] Documented rollback (previous image tag), on-call contact, and incident runbook (`wiki/IncidentResponse.md`)
- [ ] Privacy policy, terms, data-retention policy, and an Algerian data-protection review (Law 18-07)
- [ ] Driver-document bucket private, served only through expiring signed URLs

---

## Geospatial caveat: PostGIS vs. what the maps actually need

The in-app maps (rider, driver, merchant, admin, dispatcher) use **MapLibre GL** with OpenFreeMap vector tiles, routing goes through **OSRM/Valhalla**, geocoding through **Photon**, and live driver proximity uses **Redis GEO**. None of those require PostGIS.

PostGIS is only needed for *spatial SQL* (radius queries in PostgreSQL, GiST indexes, city polygons, geofence checks):

- The local compose stack uses `postgis/postgis:16-3.4`, so the extension is available. Verified on this machine: `postgis 3.4.3` is installed in the `ubercole` database.
- On a plain `postgres:16` image, or a managed database without the extension, `CREATE EXTENSION postgis` fails. The spatial migration is conditional (it checks `pg_available_extensions`), so the platform still boots, but every PostGIS-backed query/index is silently unavailable.
- When the database stack is not running at all (Docker Desktop stopped, no local PostgreSQL service), there is no geospatial database to check: maps still render from the tile/routing services, but nothing geospatial can be verified against the DB.

Before relying on PostGIS in a new environment:

1. Install the PostGIS package or use the `postgis/postgis` image.
2. Run `CREATE EXTENSION IF NOT EXISTS postgis;` and check with `SELECT postgis_full_version();`.
3. Re-apply the spatial migration and confirm the GiST indexes exist.
4. Keep Redis GEO as the live-matching path; it is what the app uses today.

---

## Sources

Repo facts in this document come from: `infrastructure/docker-compose.yml`, `infrastructure/docker-compose.prod.yml`, `infrastructure/Caddyfile`, `wiki/Scalability.md`, `wiki/NonFunctionalRequirements.md`, `wiki/Deployment.md`, `wiki/ReleaseProcess.md`, `wiki/Security.md`, `wiki/Monitoring.md`, `wiki/ResilienceAudit.md`, `wiki/RiskRegister.md`, `docs/integration/02-consolidated-blueprint.md`, `apps/backend/src/index.ts`, `apps/backend/.env`, `apps/backend/package.json`, `apps/backend/prisma/schema.prisma`.

Every number marked **(estimate)** is my engineering estimate from the assumptions in §2.3, not a measured benchmark. Run the load tests before committing to a capacity number.

---

## Summary

1. Local (one laptop) is for building and demos; a small VPS plus automated offsite Postgres backups is enough for a one-city pilot of a few hundred concurrent users.
2. Capacity is limited by concurrency and database writes, not by registered accounts: roughly 100–250 concurrent apps locally, 500–1,500 on a small VPS, and 30,000–70,000 in a scaled cloud (all estimates; drivers are the most expensive role).
3. Before real customers: fix the dev-secret fallbacks and Socket.IO CORS, split or reconfigure Redis for queues, test a restore, and alert on disk, connections, 5xx and backup age.
