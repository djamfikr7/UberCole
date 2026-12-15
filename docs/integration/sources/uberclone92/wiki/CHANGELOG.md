# Changelog

All notable changes to the UberClone92 project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Planned
- WebSocket real-time communication
- Android UI screens (Login, Home, Trip Tracking)
- Trip state machine validation
- JWT token generation
- Rate limiting
- Automated testing

---

## [0.1.0] - 2026-04-14

### Added - Initial Implementation

#### Backend
- Ktor application setup with Netty server
- JWT authentication middleware (validation only)
- REST API endpoints (partial implementation):
  - `POST /api/v1/auth/login` (mock)
  - `GET /api/v1/geocoding/reverse` (complete)
  - `GET /api/v1/drivers/nearby` (complete)
  - `POST /api/v1/trips/request` (mock)
  - `GET /api/v1/trips/{id}` (mock)
  - `PATCH /api/v1/trips/{id}/state` (mock)
- PostgreSQL + PostGIS database schema
- Exposed ORM integration
- Redis distributed locks (Redisson)
- Nominatim geocoding integration
- CORS and security headers
- Basic call logging

#### Android
- Project structure with Gradle configuration
- MainActivity with Jetpack Compose skeleton
- DriverLocationService (GPS foreground service)
- Hilt dependency injection setup
- MapLibre SDK dependency

#### Infrastructure
- Docker Compose orchestration (9 services)
- PostgreSQL 15 + PostGIS 3.4
- Redis 7
- Valhalla routing engine
- Nominatim geocoding service
- Martin vector tile server
- Nginx reverse proxy with SSL
- Prometheus metrics collection
- Grafana dashboards
- Health checks for PostgreSQL

#### Documentation
- Complete wiki with 10+ pages
- System architecture overview
- Backend API reference
- Database schema documentation
- Trip state machine specification
- Android client guide
- Infrastructure guide
- Development setup guide
- Quick reference guide
- Glossary
- Project constraints
- Implementation status tracker

#### Configuration
- `application.conf` for Ktor
- `nginx.conf` for reverse proxy
- `prometheus.yml` for metrics
- `.env` template for environment variables
- Self-signed SSL certificates for development

### Known Issues
- JWT generation not implemented (returns mock token)
- WebSocket handlers not implemented
- Trip state machine validation missing
- No Android UI screens
- No automated tests
- No rate limiting
- Limited error handling

---

## Project Milestones

### Milestone 1: MVP Backend (Target: 2026-05-01)
- [ ] Complete JWT authentication
- [ ] Implement WebSocket handlers
- [ ] Add trip state machine validation
- [ ] Complete trip request flow
- [ ] Add driver assignment logic
- [ ] Implement location streaming

### Milestone 2: MVP Android (Target: 2026-05-15)
- [ ] Login screen
- [ ] Passenger home screen
- [ ] Trip request UI
- [ ] Trip tracking with map
- [ ] Driver home screen
- [ ] Active trip navigation

### Milestone 3: Production Ready (Target: 2026-06-01)
- [ ] Automated test suite (80%+ coverage)
- [ ] Rate limiting
- [ ] Error handling and logging
- [ ] Performance optimization
- [ ] Production SSL certificates
- [ ] Backup and recovery procedures
- [ ] Admin dashboard

---

## Version History

| Version | Date | Description |
|---------|------|-------------|
| 0.1.0 | 2026-04-14 | Initial implementation with basic backend, Android skeleton, and infrastructure |

---

## Contributing

See [Development Setup](pages/dev-setup.md) for contribution guidelines.

---

## Links

- [Project Repository](https://github.com/yourusername/UberClone92)
- [Technical Specification](../specs92.md)
- [Wiki Home](README.md)
