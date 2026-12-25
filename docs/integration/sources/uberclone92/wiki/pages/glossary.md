# Glossary

**Last Updated:** 2026-04-14

---

## Domain Terms

### Trip Lifecycle

**Trip**  
A single ride from pickup location to destination. Has a state machine governing its lifecycle.

**Pickup Location**  
The coordinates where the passenger will be picked up by the driver.

**Destination Location**  
The coordinates where the passenger wants to be dropped off.

**Fare Estimate**  
Calculated price for a trip based on distance and estimated duration. Shown before trip confirmation.

**Actual Fare**  
Final price after trip completion, may differ from estimate due to route changes or traffic.

**Trip State**  
Current status in the trip lifecycle: `REQUESTED`, `ASSIGNED`, `EN_ROUTE_TO_PICKUP`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.

---

### User Roles

**Passenger (Rider)**  
User requesting a ride. Can view nearby drivers, request trips, and track active trips.

**Driver**  
User providing rides. Can accept trip requests, navigate to pickup/destination, and complete trips.

**Admin**  
System administrator with access to dashboard, user management, and system monitoring.

---

### Geospatial

**PostGIS**  
PostgreSQL extension for spatial data types and queries. Enables geographic calculations.

**GEOGRAPHY Type**  
PostGIS data type for coordinates on a spherical earth model (accurate distance calculations).

**GEOMETRY Type**  
PostGIS data type for coordinates on a flat plane (less accurate, not used in this project).

**SRID 4326**  
Spatial Reference System Identifier for WGS84 (GPS coordinates). Standard for lat/lng.

**GIST Index**  
Generalized Search Tree index for spatial data. Enables fast proximity queries.

**ST_DWithin**  
PostGIS function to find points within a radius. Uses GIST index for performance.

**ST_Distance**  
PostGIS function to calculate distance between two points. Returns meters for GEOGRAPHY type.

**Vector Tiles**  
Map data format that sends geometric shapes (not raster images). Efficient and scalable.

---

### Geospatial Services

**Nominatim**  
Open-source geocoding service based on OpenStreetMap data. Converts addresses ↔ coordinates.

**Valhalla**  
Open-source routing engine. Calculates turn-by-turn directions and ETAs.

**Martin**  
PostGIS vector tile server. Serves database spatial data as map tiles for MapLibre.

**MapLibre**  
Open-source map rendering library (fork of Mapbox GL JS). Displays vector tiles.

**OSM (OpenStreetMap)**  
Collaborative open-source map data. Used by Nominatim, Valhalla, and Martin.

---

### Backend

**Ktor**  
Kotlin web framework for building asynchronous servers. Used for REST API and WebSocket server.

**Netty**  
High-performance network application framework. Ktor's default server engine.

**Exposed**  
Kotlin SQL library and ORM. Type-safe database access layer.

**Redisson**  
Redis client for Java/Kotlin with distributed lock support.

**JWT (JSON Web Token)**  
Stateless authentication token. Contains user claims, signed with HMAC256.

**Bearer Token**  
Authentication scheme where JWT is sent in `Authorization: Bearer <token>` header.

---

### Real-Time Communication

**WebSocket**  
Bidirectional communication protocol over TCP. Used for real-time location streaming.

**WSS (WebSocket Secure)**  
WebSocket over TLS/SSL. Encrypted WebSocket connection.

**Message Type Discriminator**  
JSON field (e.g., `"type": "LOCATION_UPDATE"`) that identifies message purpose.

**Heartbeat / Ping**  
Periodic message to keep WebSocket connection alive and detect disconnections.

**Exponential Backoff**  
Reconnection strategy where delay doubles after each failed attempt (1s, 2s, 4s, 8s...).

---

### Android

**Jetpack Compose**  
Modern declarative UI toolkit for Android. Replaces XML layouts.

**Foreground Service**  
Android service that runs with a persistent notification. Prevents OS from killing the process.

**FusedLocationProvider**  
Google Play Services API for location updates. Combines GPS, WiFi, and cell tower data.

**Hilt**  
Dependency injection library for Android (built on Dagger).

**Retrofit**  
Type-safe HTTP client for Android and Java. Converts API interfaces to HTTP requests.

**OkHttp**  
HTTP client library. Used by Retrofit and for WebSocket connections.

---

### Infrastructure

**Docker Compose**  
Tool for defining and running multi-container Docker applications via YAML config.

**Named Volume**  
Docker volume with a specific name (e.g., `pgdata`). Persists data across container restarts.

**Health Check**  
Docker feature to verify container is running correctly (e.g., `pg_isready` for PostgreSQL).

**Reverse Proxy**  
Server that forwards client requests to backend servers. Nginx acts as reverse proxy.

**SSL Termination**  
Decrypting HTTPS traffic at the proxy layer. Backend receives plain HTTP.

**Prometheus**  
Open-source monitoring system. Scrapes metrics from `/metrics` endpoint.

**Grafana**  
Visualization platform for metrics. Displays Prometheus data in dashboards.

---

### Concurrency

**Distributed Lock**  
Synchronization mechanism across multiple processes/servers. Prevents race conditions.

**Redis Lock**  
Lock stored in Redis with TTL (time-to-live). Used for driver assignment.

**Lock Acquisition**  
Attempting to obtain a lock. May fail if another process holds it.

**Lock TTL (Time-To-Live)**  
Duration before lock automatically expires. Prevents deadlocks if process crashes.

**Race Condition**  
Bug where outcome depends on timing of events. Example: two passengers assigned same driver.

---

### State Machine

**State**  
Current status of a trip in its lifecycle.

**Transition**  
Moving from one state to another (e.g., `ASSIGNED` → `EN_ROUTE_TO_PICKUP`).

**Valid Transition**  
State change allowed by business rules.

**Invalid Transition**  
State change rejected by backend (e.g., `REQUESTED` → `COMPLETED`).

**Terminal State**  
Final state with no outgoing transitions (`COMPLETED`, `CANCELLED`).

---

### Development Workflow

**GSD (Goal-Driven Delivery)**  
Workflow methodology: discuss → plan → execute → verify per phase.

**Vertical Slice**  
Complete feature implementation across all layers (UI → API → Database).

**Horizontal Slice**  
Implementing one layer across multiple features (e.g., all backend routes first).

**Atomic Commit**  
Git commit containing a single logical change. Enables easy rollback.

**Phase**  
Unit of work in GSD workflow. Corresponds to a feature or milestone.

---

### Architecture Patterns

**Modular Monolith**  
Single application with clear module boundaries. Can be split into microservices later.

**Plugin Architecture**  
System where features are added via plugins (e.g., Ktor plugins for routes, auth, etc.).

**MVVM (Model-View-ViewModel)**  
Android architecture pattern. ViewModel holds UI state, View observes state changes.

**Repository Pattern**  
Abstraction layer between data sources and business logic. Hides implementation details.

---

### Security

**OWASP Top 10**  
List of most critical web application security risks (SQL injection, XSS, etc.).

**SQL Injection**  
Attack where malicious SQL is inserted into queries. Prevented by parameterized queries.

**XSS (Cross-Site Scripting)**  
Attack where malicious scripts are injected into web pages. Prevented by input sanitization.

**CORS (Cross-Origin Resource Sharing)**  
Browser security feature. Restricts which domains can access API.

**Rate Limiting**  
Restricting number of requests per time period. Prevents abuse and DDoS attacks.

**Token Bucket Algorithm**  
Rate limiting strategy where tokens are consumed per request and refilled over time.

---

### Performance

**Connection Pooling**  
Reusing database connections instead of creating new ones. Improves performance.

**Cache Hit Rate**  
Percentage of requests served from cache (vs. database). Higher is better.

**Hot Path**  
Code executed frequently. Prime target for optimization.

**Profiling**  
Measuring code performance to identify bottlenecks.

**Latency**  
Time between request and response. Lower is better (target: < 100ms for API).

---

### Deployment

**On-Premises**  
Running software on local infrastructure (not cloud).

**Air-Gapped**  
Network isolated from internet. System must work without external connectivity.

**Blue-Green Deployment**  
Strategy where new version runs alongside old, then traffic is switched.

**Rolling Update**  
Gradually replacing old containers with new ones (zero downtime).

**Health Check Endpoint**  
API route that returns service status (e.g., `/health`).

---

## Acronyms

| Acronym | Full Form | Description |
|---------|-----------|-------------|
| **API** | Application Programming Interface | Contract for software communication |
| **CRUD** | Create, Read, Update, Delete | Basic database operations |
| **DI** | Dependency Injection | Design pattern for loose coupling |
| **DTO** | Data Transfer Object | Object for transferring data between layers |
| **E2E** | End-to-End | Testing entire system flow |
| **ETA** | Estimated Time of Arrival | Predicted arrival time |
| **GPS** | Global Positioning System | Satellite-based location system |
| **HTTP** | Hypertext Transfer Protocol | Web communication protocol |
| **HTTPS** | HTTP Secure | Encrypted HTTP |
| **JWT** | JSON Web Token | Stateless authentication token |
| **ORM** | Object-Relational Mapping | Database abstraction layer |
| **OSM** | OpenStreetMap | Open-source map data |
| **REST** | Representational State Transfer | API architectural style |
| **SDK** | Software Development Kit | Tools for building applications |
| **SQL** | Structured Query Language | Database query language |
| **SSL/TLS** | Secure Sockets Layer / Transport Layer Security | Encryption protocols |
| **TTL** | Time To Live | Expiration duration |
| **UI** | User Interface | Visual layer of application |
| **UUID** | Universally Unique Identifier | 128-bit unique ID |
| **WS** | WebSocket | Bidirectional communication protocol |
| **WSS** | WebSocket Secure | Encrypted WebSocket |

---

## Related Documentation

- [System Overview](./system-overview.md)
- [Backend API Reference](./backend-api.md)
- [Database Schema](./database-schema.md)
- [Trip State Machine](./trip-state-machine.md)
