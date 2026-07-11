---
title: FAQ
status: draft
last_updated: 2026-07-11
---

# Frequently Asked Questions

Common questions during development.

---

## Setup & Local Dev

### Q: How do I start the local stack?

```bash
cd infrastructure
docker compose up -d
cd ..
npm install
npm run db:migrate -w @ubercole/backend
npm run dev -w @ubercole/backend
```

Then `http://localhost:3001/docs` for API, `http://localhost:3001/health/ready` for status.

### Q: Where are environment variables?

`.env` in repo root plus per-app overrides. See `infrastructure/env.example`.

### Q: How do I seed test data?

```bash
npm run db:seed -w @ubercole/backend
```

### Q: My docker compose fails on first run

`OSRM`/`Photon` need map data first:

```bash
./scripts/prepare-osrm.sh https://download.geofabrik.de/europe/monaco-latest.osm.pbf
./scripts/prepare-photon.sh
```

Or skip them — backend runs but routing/geocoding stubs return errors.

### Q: How do I run only backend + DB (skip maps)?

```bash
docker compose up -d postgres redis minio
npm run dev -w @ubercole/backend
```

---

## Architecture

### Q: Why Fastify vs Express?

See [[DecisionLog#ADR-0002]].

### Q: Why not MongoDB?

See [[DecisionLog]] — relational data + transactions critical for trips/payments.

### Q: Why PostgreSQL + PostGIS built in?

Geo queries (find nearby drivers, geofencing) need spatial indexes. PostGIS is THE standard.

### Q: Why Socket.IO not plain WebSocket?

Auto-reconnect, rooms, fallbacks on flaky mobile networks. Detailed in ADR-0010.

### Q: How does matching work?

1. Rider posts trip → trip queued
2. BullMQ matching job runs
3. Reads driver geo set from Redis (`GEORADIUS`)
4. Filters by class + status
5. Sequentially offers to closest 5 drivers
6. First to accept wins
7. If nobody in 30s each, try next driver
8. After 5 misses → NO_DRIVER_FOUND

See [[Modules/Matching|Matching module]].

---

## Frontend

### Q: Why Expo over bare React Native?

OTA updates, simpler build pipeline, strong ecosystem. ADR-0006.

### Q: Why Next.js for admin?

RSC + API routes + SSR + nesting layouts.

### Q: How do I add a new screen?

1. Add to [[ScreenRegistry]] (wiki)
2. Create route + components
3. Wire API client
4. Add to nav config
5. Test
6. Update wiki & changelog

### Q: How are i18n strings managed?

JSON files in `apps/<app>/i18n/<locale>.json`. Single source: `en.json`. Adding a string requires adding same key to all locales (or marked TODO).

---

## Backend

### Q: How do I add a new API endpoint?

1. Update wiki: [[APIStandards]] (version bump)
2. Update wiki: matching module page
3. Write Zod schema
4. Write route + handler
5. Add role decorator (auth or admin check)
6. Add tests (unit + integration)
7. Update frontends (type gen)
8. Update wiki OpenAPI spec

### Q: How does auth work?

JWT (15 min) + Refresh (7d, rotation). Argon2id password hashing. Local-first (no OAuth providers in MVP).

### Q: Pricing formula?

`Fare = max(minFare, base + distanceKm × perKm + timeMin × perMin) × surge × (1 − promo)`

### Q: When does a trip become "no driver found"?

5 driver cascade with 30s each → 150s normally. Reduces if fewer drivers in zone.

### Q: How are payments atomic?

Two-phase model:
- Trip end → create Payment row (PENDING)
- Trigger billing job (creates driver earning, deducts rider wallet)
- Mark SUCCESS / FAILED

Card flow uses Stripe Payment Intent (V2 — currently mock).

---

## Realtime

### Q: How do drivers broadcast location?

```ts
socket.emit('driver:location', { lat: 36.75, lng: 3.05, heading: 90 });
```

Backend caches in `redis.geoadd('drivers:locations', lng, lat, userId)`.

### Q: How do I add a new socket event?

1. Add to type definitions in `packages/types/src/index.ts`
2. Add server handler in `apps/backend/src/realtime/socket.handlers.ts`
3. Add client caller in `packages/api/src/realtime.ts`
4. Document in wiki [[Realtime|Realtime module]]

---

## Database

### Q: How do I create a migration?

```bash
cd apps/backend
npx prisma migrate dev --name <description>
```

### Q: How do I reset DB?

```bash
docker compose down postgres
rm -rf postgres-data/*  # careful
docker compose up -d postgres
npm run db:migrate -w @ubercole/backend
```

### Q: How do I add a column?

1. Update `schema.prisma`
2. Run `npx prisma migrate dev`
3. Update related modules in wiki

### Q: Indexing strategy?

See [[PerformanceTargets]] — frequent filters indexed. PostGIS indexes for geo queries.

---

## Testing

### Q: How do I run only one test?

```bash
npx vitest run src/routes/auth.routes.test.ts
```

### Q: How do I run e2e?

```bash
npm run test:e2e
```

### Q: Why is my test failing on CI but works locally?

Likely a snapshot or environment variable difference. Check `.env` vs `.env.ci` and that the test doesn't rely on absolute paths.

---

## Deployment

### Q: How do I deploy?

See [[Deployment]] and [[ReleaseProcess]].

### Q: How do I roll back?

```bash
kubectl rollout undo deployment/backend
```

Or pin image version in docker-compose.

---

## Project Workflow

### Q: How do I propose a major change?

1. Author ADR in `wiki/decisions/`
2. Open PR with ADR + implementation
3. Discuss in team channel
4. Get approvals

### Q: Where do I report a bug?

Either project issue tracker or Slack #engineering.

---

## Related

- [[Contributing]]
- [[CodingStandards]]
- [[Glossary]]
