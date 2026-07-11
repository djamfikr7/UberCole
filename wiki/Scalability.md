---
title: Scalability
status: draft
last_updated: 2026-07-11
---

# Scalability

How the platform grows from 1k to 1M+ daily active users.

---

## Capacity Targets

See [[PerformanceTargets]] — p95 latencies hold at:

| Scale | DAU | Concurrent Riders | Concurrent Drivers | Trips/min |
|-------|-----|-------------------|--------------------|-----------|
| V1 MVP | 10k | 1k | 200 | 200 |
| V1.5 | 100k | 10k | 2k | 1,500 |
| V2 | 1M | 100k | 20k | 15,000 |

## Horizontal Scaling

### Stateless API Servers

- Backend Fastify pods behind load balancer
- All session state in Redis (not in-process)
- All sockets use Redis adapter (cluster-ready)
- HPA on CPU + custom metric (request queue depth)

### Database (PostgreSQL)

| Strategy | When |
|----------|------|
| Vertical scale primary | V1 |
| Streaming replication + read replicas | V1.5 |
| Connection pooling (PgBouncer) | Always |
| Partition trips/payments by month | V2 (>=10M rows) |
| Sharding by region | V3 if needed |

### Redis

| Strategy | When |
|----------|------|
| Single instance | V1 |
| Master-replica | V1.5 |
| Redis cluster (sharded) | V2 |
| Cluster with sentinel | V2 for HA |

### Object Storage (MinIO)

- Erasure-coded for durability
- Multiple nodes (4-8 disks)
- Distributed across zones

### Realtime (Socket.IO)

- Sticky sessions OR Redis pub/sub adapter (chosen)
- Redis adapter enables horizontal scale across pods
- Client reconnects automatically with backoff

## Connection Pooling

PgBouncer in transaction pooling mode:

```
DATABASE_URL=postgresql://ubercole:xxx@pgbouncer:6432/ubercole?pgbouncer=true
```

Connection sizes:

| Service | Min | Max |
|---------|-----|-----|
| Backend pod | 5 | 25 |
| PgBouncer (default) | 100 | 1000 |
| Redis (per pod) | 5 | 20 |

## Read/Write Split

V1.5+:

```
@app.post('/trips') → primary
@app.get('/trips')  → replica (random)
```

User read consistency: same user → replicated within 5s lag.

## Caching Layers

### L1 — In-process

For data that doesn't change often:

```ts
const vehicleTypes = cached(() => prisma.vehicleType.findMany(), { ttl: 300_000 });
```

### L2 — Redis

```ts
const driverNearby = await redis.geoadd('drivers:locations', lng, lat, driverId);
const radius = await redis.georadius('drivers:locations', lng, lat, 5, 'km');
```

### L3 — Postgres

Hot indexes:

```sql
CREATE INDEX trips_recent_idx ON trips (status, requested_at DESC);
CREATE INDEX driver_active_idx ON driver_profiles (status, current_zone_id);
```

### L4 — CDN

- Map tiles (TileServer-GL) via CDN
- Static assets (mobile bundle updates)
- Admin web assets (Next.js)

## Queue Scaling (BullMQ)

```ts
// Workers scale independently
const worker = new Worker('matching', processor, { 
  connection: redis,
  concurrency: 8, 
});
```

Matching worker autoscaled on:

- Queue depth > 100
- Lagging job age > 30s

## Caching Patterns

| Pattern | Use |
|---------|-----|
| Cache-aside | Most reads |
| Write-through | Critical data |
| Refresh-ahead | Periodic hot data |
| Invalidation on event | Trip state |

## Geographic Scale

V1: single region. V2:

- Multi-region active-active for ride dispatch
- Pin user to nearest region by geo-IP
- Cross-region failover with DNS-based routing

## Cost Sizing

Rough monthly cost (self-hosted, single region):

| Component | Phase | Cost |
|-----------|-------|------|
| 4× backend pods (small) | V1 | $100 |
| Postgres (4 vCPU, 16GB) | V1 | $80 |
| Redis (2 vCPU, 4GB) | V1 | $50 |
| MinIO 4× 1TB | V1 | $40 |
| OSM tile server (2 cores) | V1 | $40 |
| OSRM | V1 | $40 |
| Networking (load balancer, egress 1TB) | V1 | $100 |

Total V1: ~$450/mo self-hosted.

## Scaling Triggers

Trigger scale-out when:

| Metric | Threshold |
|--------|-----------|
| API p95 latency | > 200ms for 5 min |
| Postgres connection utilization | > 80% |
| Redis CPU | > 70% |
| Queue depth | > 200 in-flight |
| Socket reconnects/min | > 5% of peers |

## Bottlenecks to Watch

| Bottleneck | Mitigation |
|------------|------------|
| Postgres write throughput | Partitioning, deferred writes, queue |
| Socket memory per connection | Idle timeout, Redis adapter |
| Geo queries (PostGIS) | Materialized aggregate, indexed radius |
| Bullet-proof SVG rendering (admin) | Already optimized |
| Image upload (MinIO) | Multipart, separate ingress |

## Related

- [[Architecture]]
- [[NonFunctionalRequirements]]
- [[PerformanceTargets]]
- [[Deployment]]
