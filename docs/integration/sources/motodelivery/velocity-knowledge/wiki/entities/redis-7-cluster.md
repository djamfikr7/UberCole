---
tags: [redis, cache, pubsub, geo]
sources: [MotoBike Delivery App Bis.md, docker-compose.yml, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Redis 7 Cluster

Cache and message broker on port 6379, used by backend and matching engine.

## Current State
- Single-node Redis 7 Alpine (not cluster — blueprint requires cluster)
- AOF persistence enabled
- No Redis adapter for Socket.IO (horizontal scaling not configured)
- No BullMQ queues configured

## Usage
- **GEOADD:** deliverer GPS locations (`deliverers:online` key)
- **Pub/Sub:** not actively used (Socket.IO handles real-time)
- **OTP storage:** `otp:{phone}` with 5-min TTL
- **Backend API:** connected via ioredis in config/redis.js
- **Matching Engine:** connected but dispatch uses PostGIS instead

## Critical Finding: No Socket.io Redis Adapter (2026-04-30)

Socket.io in `backend/src/realtime/socket.js` uses plain in-memory adapter. No Redis adapter is configured. This means WebSocket connections will NOT work across multiple backend instances. Horizontal scaling is impossible for real-time features. See [[Takeover Audit 2026-04-30]] finding #3.

## Blueprint Gap
Blueprint §3.2 specifies Redis 7 Cluster with BullMQ queues. Current implementation is single-node Redis 7 without queuing.
