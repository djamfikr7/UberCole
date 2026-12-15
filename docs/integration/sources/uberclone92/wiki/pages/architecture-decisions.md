# Architecture Decision Records (ADR)

**Last Updated:** 2026-04-14

---

## Overview

This document records significant architectural decisions made during the UberClone92 project development.

---

## ADR-001: On-Premises Only Architecture

**Date:** 2026-04-04  
**Status:** Accepted  
**Decision Makers:** Project Stakeholders

### Context
Need to decide between cloud-hosted vs on-premises deployment for ride-hailing platform.

### Decision
Deploy 100% on-premises with zero cloud dependencies.

### Rationale
- **Data Sovereignty:** All user data stays within local network boundaries
- **Cost Predictability:** No usage-based cloud billing
- **Vendor Independence:** No lock-in to AWS/GCP/Azure
- **Air-Gap Capability:** Works in isolated networks
- **Compliance:** Easier to meet local data protection regulations

### Consequences
- **Positive:**
  - Complete control over infrastructure
  - Predictable operational costs
  - No external API dependencies
  - Works offline
  
- **Negative:**
  - Manual scaling required
  - Self-managed backups and disaster recovery
  - No managed services (must self-host everything)
  - Higher initial infrastructure investment

### Alternatives Considered
- **Cloud-Native (AWS/GCP):** Rejected due to vendor lock-in and data sovereignty concerns
- **Hybrid (Cloud + On-Prem):** Rejected to maintain simplicity and avoid split-brain scenarios

---

## ADR-002: Kotlin + Ktor for Backend

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need to choose backend framework and language.

### Decision
Use Kotlin with Ktor framework on Netty server.

### Rationale
- **Type Safety:** Kotlin's strong type system prevents runtime errors
- **Coroutines:** Native async/await for high concurrency
- **Lightweight:** Ktor is minimal compared to Spring Boot
- **Plugin Architecture:** Modular design, easy to extend
- **WebSocket Support:** First-class WebSocket support
- **Shared Language:** Same language as Android client

### Consequences
- **Positive:**
  - Type-safe API development
  - Excellent IDE support (IntelliJ)
  - Fast startup time
  - Low memory footprint
  - Easy to test
  
- **Negative:**
  - Smaller ecosystem than Spring Boot
  - Fewer third-party plugins
  - Team needs Kotlin expertise

### Alternatives Considered
- **Spring Boot:** Rejected as too heavyweight for this use case
- **Node.js/Express:** Rejected due to lack of type safety
- **Go:** Rejected to maintain language consistency with Android

---

## ADR-003: PostgreSQL + PostGIS for Spatial Data

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need database for storing user data and spatial coordinates.

### Decision
Use PostgreSQL 15 with PostGIS 3.4 extension.

### Rationale
- **Industry Standard:** Used by Uber, Lyft for spatial queries
- **ACID Compliance:** Critical for trip state transitions
- **Spatial Functions:** ST_Distance, ST_DWithin for proximity queries
- **GIST Indexes:** Fast spatial lookups
- **Geography Type:** Accurate spherical distance calculations
- **Mature Ecosystem:** Well-documented, stable

### Consequences
- **Positive:**
  - Accurate distance calculations
  - Fast proximity queries (< 10ms)
  - ACID transactions prevent race conditions
  - Rich spatial function library
  
- **Negative:**
  - Vertical scaling only (no built-in sharding)
  - Requires PostGIS expertise
  - Spatial indexes need maintenance

### Alternatives Considered
- **MongoDB:** Rejected due to lack of ACID transactions
- **MySQL:** Rejected due to inferior spatial support
- **Cassandra:** Rejected as overkill for this scale

---

## ADR-004: MapLibre Instead of Google Maps

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need map rendering solution for Android client.

### Decision
Use MapLibre SDK with self-hosted vector tiles (Martin).

### Rationale
- **Open Source:** No vendor lock-in
- **Self-Hosted:** No external API calls
- **No API Key:** No billing or rate limits
- **Customizable:** Full control over styling
- **Offline Support:** Tiles can be cached locally
- **Active Community:** Fork of Mapbox GL with strong support

### Consequences
- **Positive:**
  - Zero external dependencies
  - No usage costs
  - Works offline
  - Full customization
  
- **Negative:**
  - Must host own tile server (Martin)
  - Need to download OSM data
  - More setup complexity
  - No built-in traffic data

### Alternatives Considered
- **Google Maps SDK:** Rejected due to cloud dependency and API costs
- **Mapbox SDK:** Rejected due to cloud account requirement
- **OpenStreetMap Web Tiles:** Rejected due to external dependency

---

## ADR-005: JWT for Authentication (No OAuth)

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need authentication mechanism for API access.

### Decision
Use stateless JWT tokens with HMAC256 signing.

### Rationale
- **Stateless:** No session storage required
- **Scalable:** Works across multiple backend instances
- **Simple:** No external auth provider needed
- **Offline:** Token cached locally on device
- **Standard:** Industry-standard format

### Consequences
- **Positive:**
  - Easy to implement
  - Scales horizontally
  - No external dependencies
  - Works offline
  
- **Negative:**
  - Cannot revoke tokens before expiry
  - Larger payload than session ID
  - No built-in MFA support

### Alternatives Considered
- **OAuth 2.0:** Rejected due to complexity and external provider requirement
- **Session Cookies:** Rejected due to stateful nature
- **API Keys:** Rejected due to lack of expiration

---

## ADR-006: Redis for Distributed Locks

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need to prevent race conditions during driver assignment.

### Decision
Use Redis with Redisson client for distributed locks.

### Rationale
- **Fast:** In-memory operations (< 1ms)
- **Simple:** Key-value store, easy to understand
- **TTL Support:** Automatic lock expiration prevents deadlocks
- **Proven:** Industry-standard for distributed locking
- **Lightweight:** Minimal resource usage

### Consequences
- **Positive:**
  - Prevents double-assignment of drivers
  - Fast lock acquisition
  - Automatic cleanup via TTL
  
- **Negative:**
  - Single point of failure (need Redis Sentinel for HA)
  - In-memory only (data lost on restart)
  - Network partition can cause issues

### Alternatives Considered
- **Database Locks:** Rejected due to performance concerns
- **ZooKeeper:** Rejected as overkill for this use case
- **etcd:** Rejected to minimize dependencies

---

## ADR-007: Modular Monolith (Not Microservices)

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need to decide on service architecture.

### Decision
Build as modular monolith with plugin-based architecture.

### Rationale
- **Simplicity:** Single deployment unit
- **Performance:** No network overhead between modules
- **Easier Debugging:** Single codebase, single log stream
- **Lower Ops Overhead:** One service to monitor
- **Future-Proof:** Can extract to microservices later if needed

### Consequences
- **Positive:**
  - Faster development
  - Easier to test
  - Lower operational complexity
  - Better performance
  
- **Negative:**
  - Vertical scaling only
  - All modules share same runtime
  - Harder to scale individual features

### Alternatives Considered
- **Microservices:** Rejected as premature optimization
- **Serverless:** Rejected due to cloud dependency

---

## ADR-008: Native Android (Not Cross-Platform)

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need to choose mobile development approach.

### Decision
Build native Android app with Kotlin and Jetpack Compose.

### Rationale
- **Performance:** No JavaScript bridge overhead
- **Full API Access:** Native foreground service for GPS
- **Better UX:** Native UI components and animations
- **Battery Optimization:** Native location APIs
- **Shared Language:** Same as backend (Kotlin)

### Consequences
- **Positive:**
  - Best performance
  - Full Android API access
  - Better battery life
  - Native look and feel
  
- **Negative:**
  - iOS requires separate implementation
  - Longer development time for multi-platform
  - Team needs Android expertise

### Alternatives Considered
- **React Native:** Rejected due to performance concerns
- **Flutter:** Rejected to maintain language consistency
- **PWA:** Rejected due to limited background GPS access

---

## ADR-009: WebSocket for Real-Time Updates

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need real-time communication for location streaming.

### Decision
Use WebSocket (WSS) for bidirectional real-time communication.

### Rationale
- **Bidirectional:** Client and server can both initiate messages
- **Low Latency:** < 100ms for location updates
- **Efficient:** Single persistent connection
- **Standard:** Native browser and Android support
- **Simple Protocol:** JSON messages with type discriminator

### Consequences
- **Positive:**
  - Real-time location updates
  - Low latency
  - Efficient bandwidth usage
  
- **Negative:**
  - Connection management complexity
  - Requires reconnection logic
  - Harder to scale than REST

### Alternatives Considered
- **Server-Sent Events (SSE):** Rejected due to one-way communication
- **Long Polling:** Rejected due to inefficiency
- **Firebase Realtime Database:** Rejected due to cloud dependency

---

## ADR-010: Docker Compose for Orchestration

**Date:** 2026-04-04  
**Status:** Accepted

### Context
Need container orchestration for on-premises deployment.

### Decision
Use Docker Compose for multi-container orchestration.

### Rationale
- **Simple:** Single YAML file defines entire stack
- **Lightweight:** No Kubernetes complexity
- **Suitable for On-Prem:** Works on single server
- **Easy Debugging:** Simple logs and restart commands
- **Version Control:** Infrastructure as code

### Consequences
- **Positive:**
  - Easy to set up and maintain
  - Low learning curve
  - Fast startup time
  
- **Negative:**
  - Single-host only (no clustering)
  - Manual scaling
  - No built-in service mesh

### Alternatives Considered
- **Kubernetes:** Rejected as overkill for single-server deployment
- **Docker Swarm:** Rejected due to declining community support
- **Nomad:** Rejected to minimize dependencies

---

## Future ADRs (Pending)

### Under Consideration
- **ADR-011:** Rate Limiting Strategy (Token Bucket vs Leaky Bucket)
- **ADR-012:** Logging Format (JSON vs Plain Text)
- **ADR-013:** Backup Strategy (pg_dump vs WAL archiving)
- **ADR-014:** Monitoring Approach (Prometheus vs ELK Stack)
- **ADR-015:** Testing Framework (JUnit vs Kotest)

---

## Related Documentation

- [System Overview](./system-overview.md)
- [Project Constraints](./constraints.md)
- [specs92.md](../../specs92.md)
