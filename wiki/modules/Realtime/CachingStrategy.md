# Caching Strategy

**Status:** implemented  
**Last updated:** 2026-07-25  
**Module:** Architecture (cross-cutting)

## Overview

UberCole uses Redis 7 as the caching and ephemeral data layer. All cache keys follow the pattern `<domain>:<entity>:<id>` with explicit TTLs.

## Cache Layers

### 1. Driver Locations (Redis GEO)

| Key | Type | TTL | Description |
|-----|------|-----|-------------|
| `drivers:locations` | GEO set | Persistent (removed on offline) | All online driver coordinates |

- Updated every 3s via Socket.IO `driver:location:update`
- Queried via `GEORADIUS` in matching worker (5/10/20 km progressive)
- Drivers removed from set on disconnect or status → OFFLINE

### 2. Surge Pricing

| Key | Type | TTL | Description |
|-----|------|-----|-------------|
| `surge:zone:<zoneId>:demand` | Set | 10 min sliding | Active trip request IDs in zone |
| `surge:zone:<zoneId>:supply` | Set | 10 min sliding | Online driver IDs in zone |
| `surge:multiplier:<zoneId>` | String (float) | 60s | Cached computed multiplier |

- Multiplier recomputed on each trip request; cached for 60s to avoid thundering herd
- Formula: `1 + max(0, demand/supply - 1) * 0.5`, clamped [1.0, 2.5]

### 3. Idempotency Keys

| Key | Type | TTL | Description |
|-----|------|-----|-------------|
| `idempotency:<key>` | String (JSON) | 24h | Cached response for deduplication |

- Set on POST/PUT/PATCH with `Idempotency-Key` header
- Returns cached response on duplicate request

### 4. Feature Flags

| Key | Type | TTL | Description |
|-----|------|-----|-------------|
| `feature_flag:<name>` | String ("0"/"1") | Persistent | Individual flag state |
| `feature_flags:index` | Set | Persistent | All flag names |

- Read on every request (sub-ms Redis GET)
- Written by admin API; no TTL (persistent until explicitly changed)

### 5. Driver Schedules (V2 preview)

| Key | Type | TTL | Description |
|-----|------|-----|-------------|
| `driver_schedule:<driverId>` | Hash | Persistent | Day → {startTime, endTime} |

### 6. Rate Limiting

- Handled by `@fastify/rate-limit` with Redis store
- Production: 100 req/min per IP
- Development: 1000 req/min per IP

## Invalidation Strategy

| Data | Invalidation | Method |
|------|-------------|--------|
| Driver location | On disconnect / status change | `ZREM drivers:locations <driverId>` |
| Surge multiplier | TTL expiry (60s) | Passive |
| Idempotency | TTL expiry (24h) | Passive |
| Feature flags | Admin toggle | Immediate `SET` |
| Rate limit counters | Sliding window (1 min) | Managed by plugin |

## What Is NOT Cached (V1)

- Trip data (always fresh from PostgreSQL)
- User profiles (low read frequency)
- Payment/wallet balances (consistency-critical)
- Ratings (write-heavy, low read)

## V2 Enhancements

- Response caching for `GET /api/v1/maps/geocode` (Photon results, 1h TTL)
- Route geometry caching (OSRM results keyed by coordinate hash, 24h TTL)
- Read replicas for analytics queries (offload from primary)
