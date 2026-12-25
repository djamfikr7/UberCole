---
tags: [velocity, platform, delivery]
sources: [MotoBike Delivery App Bis.md, README.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Velocity Platform

Three-sided marketplace for motorbike-based last-mile delivery in emerging markets. Primary focus: Algeria (Darja/French localization, DZD currency).

## Architecture

- **3 Flutter apps:** [[Customer App]], [[Deliverer App]], [[Merchant App]]
- **Backend:** [[Backend API]] (Node.js/Express, migrating to Fastify)
- **Matching:** [[Matching Engine]] (Go 1.22)
- **ML:** [[ML Pipeline]] (Python FastAPI)
- **DB:** [[PostgreSQL with PostGIS]] + [[Redis 7 Cluster]]
- **Infrastructure:** Docker Compose, [[Kong API Gateway]], [[OSM Stack]], monitoring

## Current State (April 2026)

Per [[Blueprint Velocity Platform]], the platform has 54 API endpoints across 11 route groups. All 11 backend services are wired to routes. JWT uses RS256 (already implemented in code — contrary to IMPLEMENTATION_STATUS.md which lists it as a gap; see [[Takeover Audit 2026-04-30]] finding #1). Order updates use optimistic locking on REST endpoints but WebSocket handlers bypass it (see [[Takeover Audit 2026-04-30]] findings #8, #9). Docker includes OSRM, Nominatim, Kong, Kafka, and all ML services (but with port conflicts and service resolution issues — see [[Takeover Audit 2026-04-30]] findings #11, #12).

## Revenue Model

See [[Business Model and Revenue Streams]] for full breakdown of 16 revenue streams.
