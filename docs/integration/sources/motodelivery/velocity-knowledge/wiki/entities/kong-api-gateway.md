---
tags: [gateway, api, routing, kong]
sources: [MotoBike Delivery App Bis.md, docker-compose.yml, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Kong API Gateway

API gateway routing all traffic to backend services. Declarative config at `infrastructure/kong/kong.yml`.

## Configuration
- **Proxy port:** 8006 (8000 internal)
- **Admin API:** 8001
- **Database:** PostgreSQL (separate kong-db container)
- **Config:** Declarative YAML (12 services, 16 routes)

## Route Mapping
All REST API routes proxy to single `backend:3000` (monolith). Separate services for:
- [[Matching Engine]] (port 3001)
- [[ML Demand Forecast]] (port 8000)
- [[ML Fraud Detection]] (port 8001)
- [[ML Recommendations]] (port 8002)
- Admin Dashboard (port 5173)

## Critical Finding: Port Conflict (2026-04-30)

Kong Gateway internal port 8000 conflicts with [[ML Demand Forecast]] port 8000 in docker-compose. Both services cannot bind to the same host port simultaneously — one will fail to start. See [[Takeover Audit 2026-04-30]] finding #12.

## Plugins
- Rate limiting: 100 req/min on backend-api
- CORS: open origins for all methods
- Key-auth: available for admin-service (not enforced yet)
