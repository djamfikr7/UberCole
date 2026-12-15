# UberClone92 Wiki — Second Brain

**Last Updated:** 2026-04-14  
**Project Status:** Active Development  
**Architecture:** On-Premises Ride-Hailing Platform

---

## Quick Navigation

### 📚 Core Documentation
- [System Overview](./pages/system-overview.md) — Architecture, tech stack, deployment model
- [Backend API Reference](./pages/backend-api.md) — REST endpoints, WebSocket protocol
- [Database Schema](./pages/database-schema.md) — PostgreSQL + PostGIS tables, spatial queries
- [Android Client](./pages/android-client.md) — Kotlin + Compose + MapLibre implementation
- [Infrastructure](./pages/infrastructure.md) — Docker services, Nginx, monitoring

### 🔧 Implementation Guides
- [Trip State Machine](./pages/trip-state-machine.md) — Business logic flow
- [Geospatial Services](./pages/geospatial-services.md) — PostGIS, Nominatim, Valhalla, Martin
- [Authentication & Security](./pages/auth-security.md) — JWT implementation, rate limiting
- [Real-Time Communication](./pages/realtime-communication.md) — WebSocket patterns, location streaming
- [Concurrency & Locking](./pages/concurrency.md) — Redis distributed locks

### 📋 Development Resources
- [Project Constraints](./pages/constraints.md) — Critical architectural rules
- [Development Setup](./pages/dev-setup.md) — Local environment configuration
- [Testing Strategy](./pages/testing.md) — Unit, integration, E2E testing
- [Deployment Guide](./pages/deployment.md) — Docker Compose orchestration

### 🗂️ Reference
- [Glossary](./pages/glossary.md) — Domain terminology
- [Troubleshooting](./pages/troubleshooting.md) — Common issues and solutions
- [API Examples](./pages/api-examples.md) — cURL commands, request/response samples

---

## Project Philosophy

### Zero Cloud Dependencies
Every service runs locally. No AWS, GCP, Firebase, or external APIs. This is a **hard constraint**.

### Specification-Driven Development
The [specs92.md](../specs92.md) document is the single source of truth. Code implements the spec, not the other way around.

### GSD Workflow
Goal-driven delivery with vertical slice completion. Each phase is planned → executed → verified before moving forward.

---

## Key Metrics (Current Implementation)

| Component | Status | Files | Lines of Code |
|-----------|--------|-------|---------------|
| Backend (Ktor) | 🟡 Partial | 11 | ~500 |
| Android Client | 🟡 Skeleton | 2 | ~120 |
| Database Schema | ✅ Complete | 1 | 34 |
| Docker Services | ✅ Complete | 1 | 101 |
| Infrastructure | ✅ Complete | 2 | ~60 |

**Legend:** ✅ Complete | 🟡 In Progress | 🔴 Not Started

---

## Architecture at a Glance

```
┌─────────────────┐         ┌─────────────────┐
│  Passenger App  │         │   Driver App    │
│  (Kotlin/Compose)│         │ (Kotlin/Compose)│
└────────┬────────┘         └────────┬────────┘
         │                           │
         └───────────┬───────────────┘
                     │
              ┌──────▼──────┐
              │    Nginx    │ (SSL + WS Proxy)
              │   :80/:443  │
              └──────┬──────┘
                     │
         ┌───────────┴───────────┐
         │                       │
    ┌────▼─────┐          ┌─────▼──────┐
    │  Ktor    │          │ WebSocket  │
    │ Backend  │◄─────────┤   Server   │
    │  :8080   │          └────────────┘
    └────┬─────┘
         │
    ┌────┴──────────────────────────────┐
    │                                   │
┌───▼────────┐  ┌──────────┐  ┌────────▼─────┐
│ PostgreSQL │  │  Redis   │  │  Nominatim   │
│  + PostGIS │  │  :6379   │  │   :8081      │
│   :5432    │  └──────────┘  └──────────────┘
└────────────┘
         │
    ┌────┴────────────────────┐
    │                         │
┌───▼────────┐      ┌─────────▼──────┐
│  Valhalla  │      │     Martin     │
│   :8002    │      │ (Vector Tiles) │
└────────────┘      │     :3000      │
                    └────────────────┘
```

---

## Tech Stack Summary

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| **Backend** | Ktor (Kotlin) | 2.3.7 | REST API + WebSocket server |
| **Database** | PostgreSQL + PostGIS | 15 + 3.4 | Spatial data persistence |
| **Cache/Locks** | Redis (Redisson) | 7 + 3.25.2 | Distributed locking |
| **Routing** | Valhalla | latest | Turn-by-turn navigation |
| **Geocoding** | Nominatim | 4.2 | Address ↔ Coordinates |
| **Map Tiles** | Martin | latest | PostGIS vector tiles |
| **Reverse Proxy** | Nginx | alpine | SSL termination + WS proxy |
| **Monitoring** | Prometheus + Grafana | latest | Metrics + dashboards |
| **Android** | Kotlin + Compose | 1.9.22 | Native mobile client |
| **Maps SDK** | MapLibre | 10.0.0 | Open-source map rendering |

---

## Critical Files

### Backend
- [Application.kt](../backend/src/main/kotlin/com/uberclone92/Application.kt) — Ktor entry point
- [Routes.kt](../backend/src/main/kotlin/com/uberclone92/plugins/Routes.kt) — API endpoint definitions
- [Database.kt](../backend/src/main/kotlin/com/uberclone92/database/Database.kt) — Exposed ORM tables
- [TripService.kt](../backend/src/main/kotlin/com/uberclone92/service/TripService.kt) — Business logic
- [application.conf](../backend/src/main/resources/application.conf) — Ktor configuration

### Android
- [MainActivity.kt](../android/src/main/kotlin/com/uberclone92/MainActivity.kt) — App entry point
- [DriverLocationService.kt](../android/src/main/kotlin/com/uberclone92/service/DriverLocationService.kt) — GPS foreground service

### Infrastructure
- [docker-compose.yml](../docker-compose.yml) — Full stack orchestration
- [nginx.conf](../infra/nginx/nginx.conf) — Reverse proxy config
- [V1__Initial_Schema.sql](../backend/src/main/resources/migrations/V1__Initial_Schema.sql) — Database schema

---

## Next Steps

1. **Complete Backend Implementation**
   - Implement JWT generation in `/auth/login`
   - Add trip request body parsing
   - Implement state machine transitions
   - Add WebSocket route handlers

2. **Android Client Development**
   - MapLibre integration
   - Retrofit API client
   - WebSocket connection manager
   - Location permission handling

3. **Testing Infrastructure**
   - Unit tests for TripService
   - Integration tests for spatial queries
   - E2E tests for trip lifecycle

4. **Production Hardening**
   - Rate limiting implementation
   - Proper error handling
   - Logging standardization
   - Metrics instrumentation

---

## Contributing

This is a specification-driven project. Before implementing features:

1. Read [specs92.md](../specs92.md)
2. Check [CLAUDE.md](../CLAUDE.md) for project constraints
3. Follow the GSD workflow (plan → execute → verify)
4. Never introduce cloud dependencies

---

## Support & Resources

- **Specs Document:** [specs92.md](../specs92.md)
- **Project Instructions:** [CLAUDE.md](../CLAUDE.md)
- **Issue Tracking:** Use GSD workflow (`/gsd:*` commands)
- **Architecture Decisions:** Documented in this wiki
