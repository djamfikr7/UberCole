---
title: Performance Targets
status: draft
last_updated: 2026-07-11
---

# Performance Targets

Measurable performance goals per [[NonFunctionalRequirements]].

---

## API Latency

| Endpoint | p50 | p95 | p99 |
|----------|-----|-----|-----|
| POST /auth/login | 200ms | 350ms | 700ms |
| POST /auth/register | 250ms | 500ms | 1s |
| GET /trips | 80ms | 200ms | 400ms |
| POST /trips | 200ms | 800ms | 1.5s |
| GET /pricing/estimate | 100ms | 250ms | 500ms |
| GET /drivers/:id | 50ms | 150ms | 300ms |
| POST /admin/drivers/approve | 150ms | 400ms | 800ms |

## Matching Engine

| Metric | Target | Notes |
|--------|--------|-------|
| Trip request to first offer | < 5s p95 | |
| Time to MATCHED state | < 15s p95 | |
| Workers processing rate | 100 jobs/sec/worker | BullMQ |
| Queue backpressure alert | > 200 in-flight | |

## Realtime (Socket.IO)

| Event | Latency (p95) |
|-------|--------------|
| `driver:location` broadcast | < 200ms |
| `trip:status` ack | < 150ms |
| `message:send` delivery | < 100ms |
| Connect from auth to first event | < 500ms |

## Database

| Query Type | Target (p95) |
|-----------|--------------|
| Single-row lookup (PK) | < 5ms |
| Trip listing (paginated) | < 50ms |
| Geo radius query (5km) | < 30ms |
| Aggregation (analytics) | < 200ms |
| Connection acquired | < 10ms |

### Indexing Strategy

Every foreign key + frequent-filter column indexed:

```sql
CREATE INDEX ON "Trip" ("riderId", "status");
CREATE INDEX ON "DriverProfile" ("status", "currentZoneId");
CREATE INDEX ON "Conversation" USING GIN ("participantIds");
```

PostGIS indexes for geo:

```sql
CREATE INDEX ON "DriverProfile" USING GIST (POINT(currentLng, currentLat));
```

## Map Rendering

| Frontend | Metric | Target |
|----------|--------|--------|
| Web (MapLibre GL) | First render | < 1.5s |
| Web | Pan/zoom FPS | 60fps |
| iOS | First render | < 1.5s |
| iOS | Pan/zoom FPS | 60fps |
| Android | First render | < 2s |
| Android | Pan/zoom FPS | 60fps |

## Frontend Bundle Sizes

| App | Initial JS | Target |
|-----|-----------|--------|
| rider-mobile | < 4 MB | |
| driver-mobile | < 4 MB | |
| admin-web | < 600 KB | gzip |
| dispatcher-web | < 800 KB | gzip |

## Search (Photon Geocoding)

| Operation | Latency p95 |
|-----------|-------------|
| Address → coords | < 250ms |
| Reverse geo | < 200ms |
| Search-as-you-type | < 80ms per keystroke |

## Memory

| Service | Max |
|---------|-----|
| Backend (per pod) | 512 MB |
| Admin/Dispatcher web (browser) | 200 MB |
| Mobile app (idle) | 80 MB |
| Mobile app (active) | 250 MB |

## Cold Start

| Service | Target |
|---------|--------|
| Backend | < 5s |
| Next.js web | < 3s |

## Caching Strategy

| Cache | Use | TTL |
|-------|-----|-----|
| HTTP Cache-Control (public) | vehicle types, vehicle list | 1h |
| Redis (driver geo coords) | hot geo queries | 5s |
| Postgres query cache | reports aggregate | 60s |
| CDN (tiles) | map raster/vector tiles | per region (24h) |

## Bundle Builds

| Type | Target |
|------|--------|
| Backend tsc build | < 60s |
| Web Next.js build | < 90s |
| Mobile bundle (Expo) | < 120s |
| CI lint + test pipeline | < 4 min |

## Profiling Tools

| Tool | Purpose |
|------|---------|
| Pino logs (timings) | request-level |
| Sentry Performance | transaction-level |
| Grafana Tempo | trace-level |
| pg_stat_statements | DB query heat-map |

## Related

- [[NonFunctionalRequirements]]
- [[Scalability]]
- [[Monitoring]]
- [[Backend]]
