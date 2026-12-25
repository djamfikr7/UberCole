---
tags: [docker, infrastructure, containers, deployment]
sources: [docker-compose.yml, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Docker Compose Configuration

**Source:** docker-compose.yml
**Date ingested:** 2026-04-29 (updated 2026-04-30)
**Type:** container orchestration config

## Services (18 containers)

| Service | Image | Port | Purpose |
|---|---|---|---|
| postgres | postgis/postgis:16-3.4 | 5432 | Primary database |
| redis | redis:7-alpine | 6379 | Cache/pubsub/geo |
| backend | custom Node.js | 3000 | Main API server |
| matching-engine | custom Go | 3001 | Order dispatch |
| ml-demand | custom Python | 8000 | Demand forecasting |
| ml-fraud | custom Python | 8001 | Fraud detection |
| ml-recommendations | custom Python | 8002 | Recommendations |
| tileserver | maptiler/tileserver-gl | 8080 | Map tiles |
| admin | custom React/Vite | 5173 | Admin dashboard |
| osrm | ghcr.io/project-osrm | 5000 | Routing engine |
| nominatim | mediagis/nominatim:4.3 | 8081 | Geocoding |
| kong-db | postgres:16-alpine | — | Kong database |
| kong-migration | kong:3.6 | — | Kong DB setup |
| kong | kong:3.6 | 8006 | API gateway |
| zookeeper | confluentinc/cp-zookeeper | 2181 | Kafka coordinator |
| kafka | confluentinc/cp-kafka | 9092 | Event streaming |
| prometheus | prom/prometheus | 9090 | Metrics |
| grafana | grafana/grafana | 3005 | Dashboards |
| jaeger | jaegertracing/all-in-one | 16686 | Tracing |

## Critical Findings (2026-04-30 audit)

### Port Conflict: Kong 8000 vs ML Demand 8000
[[Kong API Gateway]] internal port 8000 conflicts with [[ML Demand Forecast]] port 8000. Both services cannot bind simultaneously — one will fail to start. See [[Takeover Audit 2026-04-30]] finding #12.

### Missing Service References
Backend env vars `OSRM_BASE_URL=http://osrm:5000` and `NOMINATIM_BASE_URL=http://nominatim:8080` reference service names/ports that may not resolve correctly in the compose network. See [[Takeover Audit 2026-04-30]] finding #11.

### ml-fraud Missing DB Env Vars
The ml-fraud container has no `DB_NAME` or `DB_USER` env vars, preventing database access. See [[Takeover Audit 2026-04-30]] finding #5.

## Volumes
postgres_data, redis_data, prometheus_data, grafana_data, nominatim_data, kong_db_data, zookeeper_data, kafka_data
