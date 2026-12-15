---
tags: [maps, osm, routing, geocoding]
sources: [MotoBike Delivery App Bis.md, docker-compose.yml, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# OSM Stack

Self-hosted OpenStreetMap stack for zero-cost mapping, routing, and geocoding.

## Components

| Service | Port | Purpose | Status |
|---|---|---|---|
| OSRM | 5000 | Route calculation (MLD algorithm) | Container added, requires .osrm data file |
| Nominatim | 8081 | Forward/reverse geocoding | Container added, requires .osm.pbf import |
| TileServer GL | 8080 | Raster/vector map tiles | Active in docker-compose |

## Integration
- [[osmRouting Service]] calls OSRM for route with haversine fallback on failure
- [[osmRouting Service]] calls Nominatim for geocoding with hardcoded Algiers fallback
- Flutter map widgets consume TileServer GL tiles

## Critical Finding: Backend Env Vars Reference Non-Existent Services (2026-04-30)

Backend environment variables `OSRM_BASE_URL=http://osrm:5000` and `NOMINATIM_BASE_URL=http://nominatim:8080` reference Docker service names that don't match the actual container names/ports in docker-compose. The haversine fallback in [[osmRouting Service]] will always be used instead of real routing. See [[Takeover Audit 2026-04-30]] finding #11.

## Motorbike Optimization
OSRM routes adjusted: 0.7x car duration for motorbike speed advantage, 0.9x distance for detour capability.
