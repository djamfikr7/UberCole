---
tags: [routing, osm, geocoding, backend-service]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# osmRouting Service

Integrates with self-hosted [[OSM Stack]] for routing and geocoding. Falls back to haversine when OSRM/Nominatim unavailable.

## Features
- `getRoute()` — OSRM driving route with full geometry, legs, and steps
- `getMotorbikeRoute()` — optimized for 0.7x car duration, 0.9x detour factor
- `geocode()` — Nominatim forward geocoding with ar/fr language preference
- `reverseGeocode()` — Nominatim reverse geocoding with address details
- `getMatrix()` — distance/duration matrix for multiple coordinates
- `getOSRMStatus()` — health check on OSRM availability
- `fallbackRoute()` — haversine-based when OSRM unavailable
- `calculateDeliveryFee()` — DZD 250 base + 50/km, surge-adjusted

## Error Handling
All external API calls have 3-second timeouts, try/catch with fallbacks, and console warnings.

## Critical Finding: Backend Env Vars May Not Resolve (2026-04-30)

Backend env vars `OSRM_BASE_URL=http://osrm:5000` and `NOMINATIM_BASE_URL=http://nominatim:8080` may not resolve correctly in Docker network. The haversine fallback will always be used instead of real OSRM routing. See [[Takeover Audit 2026-04-30]] finding #11.

## Route
Used by `GET /api/v1/maps/route`, `GET /api/v1/maps/geocode`, `GET /api/v1/maps/reverse`
