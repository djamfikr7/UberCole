# System Overview

**Last Updated:** 2026-04-14

---

## Executive Summary

UberClone92 is a production-grade, fully on-premises ride-hailing platform with **zero cloud dependencies**. All services run locally on Docker, providing core ride-hailing functionality including real-time driver tracking, spatial matching, dynamic routing, trip lifecycle management, and cash settlement.

---

## Architectural Principles

### 1. On-Premises First
- **No external cloud services** (AWS, GCP, Firebase, etc.)
- All data stays within local network boundaries
- Self-hosted alternatives for all geospatial services

### 2. Modular Monolith
- Single Ktor backend with plugin-based architecture
- Easy to split into microservices later if needed
- Shared database with clear domain boundaries

### 3. Real-Time by Default
- WebSocket connections for live updates
- High-frequency GPS streaming (2-5 second intervals)
- Optimistic UI updates with server reconciliation

### 4. Spatial-First Design
- PostGIS for all location data
- Geography type (not Geometry) for accurate distance calculations
- GIST indexes for proximity queries

---

## System Components

### Backend Layer (Ktor)
**Technology:** Kotlin + Ktor 2.3.7 + Netty  
**Port:** 8080  
**Responsibilities:**
- REST API for commands/queries
- WebSocket server for real-time updates
- JWT authentication
- Business logic orchestration
- Database transactions

**Key Plugins:**
- `Security.kt` — JWT validation
- `Routes.kt` — REST endpoints
- `Sockets.kt` — WebSocket configuration
- `HTTP.kt` — CORS + headers
- `Monitoring.kt` — Call logging
- `Serialization.kt` — JSON handling

### Database Layer (PostgreSQL + PostGIS)
**Technology:** PostgreSQL 15 + PostGIS 3.4  
**Port:** 5432  
**Responsibilities:**
- Persistent storage for users, trips, drivers
- Spatial queries (proximity, routing)
- ACID transactions for trip state changes

**Key Tables:**
- `drivers` — Driver profiles + current location (GEOGRAPHY)
- `riders` — Passenger profiles
- `trips` — Trip records with pickup/destination (GEOGRAPHY)

### Cache & Locking (Redis)
**Technology:** Redis 7 + Redisson 3.25.2  
**Port:** 6379  
**Responsibilities:**
- Distributed locks for driver assignment
- Geocoding cache (500m precision)
- Session storage (future)

### Geospatial Services

#### Valhalla (Routing Engine)
**Port:** 8002  
**Purpose:** Turn-by-turn navigation, ETA calculation  
**Data:** OSM map data in `/infra/valhalla_data`

#### Nominatim (Geocoding)
**Port:** 8081  
**Purpose:** Address ↔ Coordinates conversion  
**Data:** OSM data in `/infra/nominatim_data`

#### Martin (Vector Tiles)
**Port:** 3000  
**Purpose:** Serve PostGIS data as vector tiles for MapLibre  
**Source:** Connects directly to PostgreSQL

### Reverse Proxy (Nginx)
**Ports:** 80 (HTTP), 443 (HTTPS)  
**Responsibilities:**
- SSL termination
- WebSocket upgrade handling
- Request routing to backend
- Static file serving (future)

### Monitoring Stack

#### Prometheus
**Port:** 9090  
**Purpose:** Metrics collection from backend `/metrics` endpoint

#### Grafana
**Port:** 3001  
**Purpose:** Visualization dashboards for system health

---

## Client Architecture (Android)

### Technology Stack
- **Language:** Kotlin 1.9.22
- **UI:** Jetpack Compose + Material3
- **Maps:** MapLibre SDK 10.0.0
- **Networking:** Retrofit 2.9.0 + OkHttp
- **DI:** Hilt 2.50
- **Min SDK:** 26 (Android 8.0)
- **Target SDK:** 34 (Android 14)

### Key Components
- `MainActivity` — Compose UI entry point
- `DriverLocationService` — Foreground service for GPS streaming
- API Client (planned) — Retrofit interfaces
- WebSocket Manager (planned) — Real-time connection handling

---

## Communication Patterns

### REST API (Command/Query)
- **Protocol:** HTTPS
- **Format:** JSON
- **Auth:** Bearer JWT in `Authorization` header
- **Use Cases:** Login, trip requests, state transitions

### WebSocket (Real-Time)
- **Protocol:** WSS (WebSocket Secure)
- **Format:** JSON with type discriminator
- **Auth:** JWT in connection URL or initial message
- **Use Cases:** Driver location streaming, trip status updates

---

## Data Flow Examples

### Trip Request Flow
```
1. Passenger opens app → GET /api/v1/drivers/nearby?lat=X&lng=Y
2. Backend queries PostGIS → ST_DWithin(location, point, 5000m)
3. Returns list of nearby drivers
4. Passenger selects pickup/destination → POST /api/v1/trips/request
5. Backend creates trip (state=REQUESTED)
6. Backend finds closest available driver
7. Redis lock acquired on driver_id
8. Trip assigned (state=ASSIGNED)
9. WebSocket message sent to driver
10. Driver accepts → PATCH /api/v1/trips/{id}/state (state=EN_ROUTE_TO_PICKUP)
```

### Location Streaming Flow
```
1. Driver app starts DriverLocationService (Foreground Service)
2. FusedLocationProvider requests high-accuracy GPS (2-5s interval)
3. Each location update → WebSocket message to backend
4. Backend updates drivers.current_location (PostGIS GEOGRAPHY)
5. Backend broadcasts to nearby passengers via WebSocket
6. Passenger app updates driver marker on MapLibre map
```

---

## Deployment Model

### Development
```bash
docker-compose up -d
# All services start locally
# Backend: http://localhost:8080
# Nginx: https://localhost:443
# Grafana: http://localhost:3001
```

### Production (On-Premises)
- Same Docker Compose stack
- Nginx with real SSL certificates
- PostgreSQL with persistent volumes
- Redis with AOF persistence
- Prometheus with long-term storage

---

## Security Model

### Authentication
- **Method:** JWT (HMAC256)
- **Access Token:** 15 minutes
- **Refresh Token:** 7 days (planned)
- **Storage:** Android EncryptedSharedPreferences

### Authorization
- **Roles:** `passenger`, `driver`, `admin`
- **Enforcement:** JWT claims validated in Ktor middleware

### Network Security
- **TLS:** All external traffic via Nginx HTTPS
- **CORS:** Restricted to local network in production
- **Rate Limiting:** Token bucket per user/IP (planned)

---

## Scalability Considerations

### Current Bottlenecks
1. **Single Ktor instance** — No horizontal scaling yet
2. **Single PostgreSQL** — No read replicas
3. **In-memory WebSocket sessions** — Lost on restart

### Future Improvements
1. **Backend:** Multiple Ktor instances behind Nginx load balancer
2. **Database:** PostgreSQL streaming replication (read replicas)
3. **WebSocket:** Redis Pub/Sub for cross-instance messaging
4. **Caching:** Redis cluster for high availability

---

## Observability

### Logging
- **Framework:** Logback with JSON layout
- **Level:** INFO for production, DEBUG for development
- **Retention:** 7-day rotating logs
- **Location:** `/var/log/uberclone92/`

### Metrics
- **Endpoint:** `/metrics` (Prometheus format)
- **Key Metrics:**
  - HTTP request rate/latency
  - WebSocket connection count
  - Trip state transition counts
  - Database query duration
  - Redis lock acquisition time

### Tracing
- **Status:** Not implemented
- **Future:** OpenTelemetry for distributed tracing

---

## Technology Decisions

### Why Ktor?
- Kotlin-native (type-safe, coroutines)
- Lightweight (Netty-based)
- Plugin architecture (modular)
- Excellent WebSocket support

### Why PostGIS?
- Industry-standard spatial database
- Accurate geography calculations (spherical earth)
- GIST indexes for fast proximity queries
- Native support in PostgreSQL

### Why MapLibre?
- Open-source (no Google Maps API key)
- Vector tile support (efficient)
- Active community
- Works with self-hosted tile servers (Martin)

### Why Redis?
- Fast distributed locking (Redisson)
- Simple key-value cache
- Pub/Sub for future WebSocket scaling
- Widely supported

---

## Related Documentation

- [Backend API Reference](./backend-api.md)
- [Database Schema](./database-schema.md)
- [Infrastructure Setup](./infrastructure.md)
- [Android Client Guide](./android-client.md)
