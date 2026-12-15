# UberClone92 Wiki — Index

**Version:** 1.0.0  
**Last Updated:** 2026-04-14  
**Project:** On-Premises Ride-Hailing Platform

---

## 📖 Documentation Structure

This wiki serves as the **second brain** for the UberClone92 project, providing comprehensive documentation of specifications, implementation, and operational knowledge.

**Total Documentation:** 20 pages | 7,400+ lines | 142 KB

---

## 🚀 Getting Started

**New to the project?** Start here:

1. [System Overview](./pages/system-overview.md) — Architecture and tech stack
2. [Project Constraints](./pages/constraints.md) — Critical rules (read first!)
3. [Development Setup](./pages/dev-setup.md) — Get your environment running
4. [Quick Reference](./pages/quick-reference.md) — Common commands and queries
5. [FAQ](./pages/faq.md) — Frequently asked questions

---

## 📚 Core Documentation

### Architecture & Design

- **[System Overview](./pages/system-overview.md)** (7.7K)  
  High-level architecture, component topology, technology decisions

- **[Backend API Reference](./pages/backend-api.md)** (7.4K)  
  REST endpoints, WebSocket protocol, request/response formats

- **[Database Schema](./pages/database-schema.md)** (11K)  
  PostgreSQL + PostGIS tables, spatial queries, migrations

- **[Trip State Machine](./pages/trip-state-machine.md)** (11K)  
  Business logic flow, state transitions, concurrency handling

- **[Infrastructure Guide](./pages/infrastructure.md)** (16K)  
  Docker Compose services, Nginx config, monitoring setup

- **[Architecture Decisions](./pages/architecture-decisions.md)** (11K)  
  ADRs documenting key architectural choices

---

### Implementation Guides

- **[Android Client Guide](./pages/android-client.md)** (16K)  
  Kotlin + Compose + MapLibre implementation details

- **[Implementation Status](./pages/implementation-status.md)** (11K)  
  Current progress, completion metrics, next steps

- **[Project Roadmap](./pages/project-roadmap.md)** (9.4K)  
  Timeline, milestones, planned features

- **[Geospatial Services](./pages/geospatial-services.md)** *(Planned)*  
  PostGIS, Nominatim, Valhalla, Martin integration

- **[Authentication & Security](./pages/auth-security.md)** *(Planned)*  
  JWT implementation, rate limiting, security best practices

- **[Real-Time Communication](./pages/realtime-communication.md)** *(Planned)*  
  WebSocket patterns, location streaming, message protocol

- **[Concurrency & Locking](./pages/concurrency.md)** *(Planned)*  
  Redis distributed locks, race condition prevention

---

### Development Resources

- **[Development Setup](./pages/dev-setup.md)** (13K)  
  Prerequisites, installation, IDE configuration, debugging

- **[Quick Reference](./pages/quick-reference.md)** (6.1K)  
  Essential commands, API examples, troubleshooting

- **[Testing Strategy](./pages/testing.md)** *(Planned)*  
  Unit, integration, E2E testing approaches

- **[Deployment Guide](./pages/deployment.md)** *(Planned)*  
  Production deployment, backup, monitoring

---

### Reference

- **[Glossary](./pages/glossary.md)** (11K)  
  Domain terminology, acronyms, technical definitions

- **[Project Constraints](./pages/constraints.md)** (11K)  
  Non-negotiable architectural rules and rationale

- **[FAQ](./pages/faq.md)** (11K)  
  Frequently asked questions with detailed answers

- **[API Examples](./pages/api-examples.md)** *(Planned)*  
  cURL commands, request/response samples

- **[Troubleshooting](./pages/troubleshooting.md)** *(Planned)*  
  Common issues and solutions

- **[Wiki Statistics](./pages/wiki-stats.md)** (3K)  
  Documentation metrics and coverage

---

## 🎯 Project Philosophy

### Zero Cloud Dependencies
Every service runs locally. No AWS, GCP, Firebase, or external APIs. This is a **hard constraint**.

### Specification-Driven Development
[specs92.md](../specs92.md) is the single source of truth. Code implements the spec, not the other way around.

### GSD Workflow
Goal-driven delivery with vertical slice completion: **discuss → plan → execute → verify**.

---

## 📊 Project Status

| Component | Status | Completion |
|-----------|--------|------------|
| Backend (Ktor) | 🟡 In Progress | 25% |
| Android Client | 🟠 Started | 5% |
| Infrastructure | 🟢 Mostly Complete | 90% |
| Documentation | 🟢 Mostly Complete | 95% |
| **Overall** | 🟡 **Early Development** | **30%** |

**Legend:** ✅ Complete | 🟢 Mostly Complete | 🟡 In Progress | 🟠 Started | 🔴 Not Started

See [Implementation Status](./pages/implementation-status.md) for detailed breakdown.

---

## 🗺️ Architecture at a Glance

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
              └──────┬──────┘
                     │
         ┌───────────┴───────────┐
         │                       │
    ┌────▼─────┐          ┌─────▼──────┐
    │  Ktor    │          │ WebSocket  │
    │ Backend  │◄─────────┤   Server   │
    └────┬─────┘          └────────────┘
         │
    ┌────┴──────────────────────────────┐
    │                                   │
┌───▼────────┐  ┌──────────┐  ┌────────▼─────┐
│ PostgreSQL │  │  Redis   │  │  Nominatim   │
│  + PostGIS │  │          │  │  (Geocoding) │
└────────────┘  └──────────┘  └──────────────┘
         │
    ┌────┴────────────────────┐
    │                         │
┌───▼────────┐      ┌─────────▼──────┐
│  Valhalla  │      │     Martin     │
│ (Routing)  │      │ (Vector Tiles) │
└────────────┘      └────────────────┘
```

---

## 🛠️ Tech Stack Summary

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Backend** | Ktor (Kotlin) | REST API + WebSocket |
| **Database** | PostgreSQL + PostGIS | Spatial data persistence |
| **Cache/Locks** | Redis | Distributed locking |
| **Routing** | Valhalla | Turn-by-turn navigation |
| **Geocoding** | Nominatim | Address ↔ Coordinates |
| **Map Tiles** | Martin | PostGIS vector tiles |
| **Reverse Proxy** | Nginx | SSL + WebSocket proxy |
| **Monitoring** | Prometheus + Grafana | Metrics + dashboards |
| **Android** | Kotlin + Compose | Native mobile client |
| **Maps SDK** | MapLibre | Open-source rendering |

---

## 📁 Critical Files

### Specifications
- [specs92.md](../specs92.md) — Technical specification (source of truth)
- [CLAUDE.md](../CLAUDE.md) — Project instructions for AI agents
- [CONTRIBUTING.md](../CONTRIBUTING.md) — Contribution guidelines

### Backend
- [Application.kt](../backend/src/main/kotlin/com/uberclone92/Application.kt) — Ktor entry point
- [Routes.kt](../backend/src/main/kotlin/com/uberclone92/plugins/Routes.kt) — API endpoints
- [Database.kt](../backend/src/main/kotlin/com/uberclone92/database/Database.kt) — Schema definitions
- [application.conf](../backend/src/main/resources/application.conf) — Configuration

### Android
- [MainActivity.kt](../android/src/main/kotlin/com/uberclone92/MainActivity.kt) — App entry
- [DriverLocationService.kt](../android/src/main/kotlin/com/uberclone92/service/DriverLocationService.kt) — GPS service

### Infrastructure
- [docker-compose.yml](../docker-compose.yml) — Service orchestration
- [nginx.conf](../infra/nginx/nginx.conf) — Reverse proxy config
- [V1__Initial_Schema.sql](../backend/src/main/resources/migrations/V1__Initial_Schema.sql) — Database schema

---

## 🎓 Learning Path

### For Backend Developers

1. Read [System Overview](./pages/system-overview.md)
2. Review [Backend API Reference](./pages/backend-api.md)
3. Study [Database Schema](./pages/database-schema.md)
4. Understand [Trip State Machine](./pages/trip-state-machine.md)
5. Set up [Development Environment](./pages/dev-setup.md)

### For Android Developers

1. Read [System Overview](./pages/system-overview.md)
2. Review [Android Client Guide](./pages/android-client.md)
3. Study [Backend API Reference](./pages/backend-api.md)
4. Set up [Development Environment](./pages/dev-setup.md)
5. Check [Quick Reference](./pages/quick-reference.md) for testing

### For DevOps/Infrastructure

1. Read [Infrastructure Guide](./pages/infrastructure.md)
2. Review [docker-compose.yml](../docker-compose.yml)
3. Study [Deployment Guide](./pages/deployment.md) *(planned)*
4. Set up monitoring with Prometheus + Grafana

---

## 🔗 External Resources

### Official Documentation
- [Ktor Documentation](https://ktor.io/docs/)
- [Jetpack Compose](https://developer.android.com/jetpack/compose)
- [PostGIS Documentation](https://postgis.net/documentation/)
- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js-docs/)

### Tools
- [Docker Compose](https://docs.docker.com/compose/)
- [PostgreSQL](https://www.postgresql.org/docs/)
- [Redis](https://redis.io/documentation)
- [Nginx](https://nginx.org/en/docs/)

### Geospatial Services
- [Nominatim](https://nominatim.org/release-docs/latest/)
- [Valhalla](https://valhalla.readthedocs.io/)
- [Martin Tile Server](https://github.com/maplibre/martin)

---

## 🤝 Contributing

This is a specification-driven project. Before implementing features:

1. Read [specs92.md](../specs92.md)
2. Check [CLAUDE.md](../CLAUDE.md) for project constraints
3. Review [Implementation Status](./pages/implementation-status.md)
4. Follow [CONTRIBUTING.md](../CONTRIBUTING.md) guidelines
5. **Never introduce cloud dependencies**

---

## 📞 Support

- **Documentation:** This wiki
- **Specifications:** [specs92.md](../specs92.md)
- **Issue Tracking:** Use GSD workflow (`/gsd:*` commands)
- **Architecture Decisions:** [Architecture Decisions](./pages/architecture-decisions.md)

---

## 📝 Document Conventions

### Status Indicators
- ✅ Complete — Fully implemented and tested
- 🟢 Mostly Complete — Core functionality done
- 🟡 In Progress — Partially implemented
- 🟠 Started — Basic skeleton exists
- 🔴 Not Started — No implementation yet
- ⚠️ Blocked — Waiting on dependencies

### Code References
- File paths: `backend/src/main/kotlin/...`
- Endpoints: `/api/v1/trips/request`
- Commands: `docker-compose up -d`

### Links
- Internal: `[Page Title](./pages/page.md)`
- External: `[Tool Name](https://example.com)`
- Source: `[File.kt](../path/to/File.kt)`

---

## 🔄 Wiki Maintenance

This wiki is a living document. Update it when:

- ✅ New features are implemented
- ✅ Architecture decisions are made
- ✅ APIs change
- ✅ Dependencies are added/removed
- ✅ Deployment procedures change

**Last Major Update:** 2026-04-14 (Initial wiki creation)

---

## 📈 Documentation Metrics

- **Total Pages:** 20
- **Total Lines:** 7,400+
- **Total Size:** 142 KB
- **Code Examples:** 150+
- **Diagrams:** 8
- **Tables:** 80+
- **Internal Links:** 100+
- **External Links:** 25+

See [Wiki Statistics](./pages/wiki-stats.md) for detailed metrics.

---

**Ready to start?** → [Development Setup](./pages/dev-setup.md)

**Have questions?** → [FAQ](./pages/faq.md)

**Need quick reference?** → [Quick Reference](./pages/quick-reference.md)
