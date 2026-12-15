# A01 - System Architecture

**BMAD Layer**: Architecture (A)
**Document Version**: 1.0
**Last Updated**: 2026-03-19
**Status**: ✅ Ready
**Owner**: Technical Architecture Team

---

## Document Purpose

This document defines the high-level system architecture for the Uber Clone platform, including architectural patterns, technology stack, infrastructure design, and key architectural decisions.

---

## 1. Architecture Overview

### 1.1 Architecture Style

**Primary Pattern**: Microservices Architecture
**Supporting Patterns**:
- Event-Driven Architecture (EDA)
- Domain-Driven Design (DDD)
- Hexagonal Architecture (Ports & Adapters)
- CQRS (Command Query Responsibility Segregation) for specific services

### 1.2 Architecture Principles

1. **Service Autonomy**: Each service owns its data and business logic
2. **Loose Coupling**: Services communicate via well-defined APIs and events
3. **High Cohesion**: Related functionality grouped within service boundaries
4. **Scalability**: Horizontal scaling for all services
5. **Resilience**: Fault tolerance and graceful degradation
6. **Security**: Defense in depth, zero trust model
7. **Observability**: Comprehensive monitoring, logging, and tracing

---

## 2. System Context Diagram (C4 Level 1)

```
                                    ┌─────────────────┐
                                    │   Rider Mobile  │
                                    │   App (iOS/     │
                                    │   Android)      │
                                    └────────┬────────┘
                                             │
                                             │ HTTPS
                                             │
                    ┌────────────────────────┼────────────────────────┐
                    │                        │                        │
                    │                        ▼                        │
         ┌──────────┴────────┐    ┌─────────────────┐    ┌──────────┴────────┐
         │  Driver Mobile    │    │   API Gateway   │    │   Admin Web       │
         │  App (iOS/        │───▶│   (Kong)        │◀───│   Dashboard       │
         │  Android)         │    └─────────────────┘    │   (React)         │
         └───────────────────┘             │             └───────────────────┘
                                           │
                                           │ Internal Network
                                           │
                    ┌──────────────────────┼──────────────────────┐
                    │                      │                      │
                    ▼                      ▼                      ▼
         ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
         │  User Service   │    │  Trip Service   │    │ Payment Service │
         │  (Go)           │    │  (Go)           │    │  (Go)           │
         └─────────────────┘    └─────────────────┘    └─────────────────┘
                    │                      │                      │
                    └──────────────────────┼──────────────────────┘
                                           │
                                           ▼
                              ┌─────────────────────────┐
                              │   Message Bus (Kafka)   │
                              └─────────────────────────┘
                                           │
                    ┌──────────────────────┼──────────────────────┐
                    │                      │                      │
                    ▼                      ▼                      ▼
         ┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
         │ Driver Service  │    │  Map Service    │    │ Notification    │
         │  (Go)           │    │  (Go)           │    │  Service (Go)   │
         └─────────────────┘    └─────────────────┘    └─────────────────┘
                    │                      │                      │
                    └──────────────────────┼──────────────────────┘
                                           │
                                           ▼
                              ┌─────────────────────────┐
                              │   Data Stores           │
                              │   (PostgreSQL, Redis,   │
                              │    MongoDB)             │
                              └─────────────────────────┘

External Systems:
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│  Payment        │  │  SMS Gateway    │  │  Map Provider   │
│  Gateway        │  │  (Twilio)       │  │  (Google Maps)  │
│  (Stripe)       │  └─────────────────┘  └─────────────────┘
└─────────────────┘
```

---

## 3. Microservices Architecture

### 3.1 Service Catalog

| Service | Responsibility | Technology | Database | Port |
|---------|---------------|------------|----------|------|
| **User Service** | User authentication, profiles, addresses | Go 1.21+ | PostgreSQL | 8001 |
| **Driver Service** | Driver management, vehicles, earnings | Go 1.21+ | PostgreSQL | 8002 |
| **Trip Service** | Trip lifecycle, matching, tracking | Go 1.21+ | PostgreSQL + PostGIS | 8003 |
| **Payment Service** | Payments, refunds, transactions | Go 1.21+ | PostgreSQL | 8004 |
| **Map Service** | Geocoding, routing, ETA | Go 1.21+ | PostgreSQL + PostGIS | 8005 |
| **Notification Service** | Multi-channel notifications | Go 1.21+ | MongoDB | 8006 |
| **Pricing Service** | Fare calculation, surge, promos | Go 1.21+ | PostgreSQL + Redis | 8007 |
| **Admin Service** | Backend operations dashboard | Node.js + React | PostgreSQL | 8008 |

### 3.2 Service Communication Patterns

**Synchronous Communication**:
- **gRPC**: Inter-service communication (internal)
- **REST/HTTP**: Client-to-service communication (external)
- **GraphQL**: Admin dashboard queries (optional)

**Asynchronous Communication**:
- **Kafka**: Event streaming and pub/sub
- **Redis Streams**: Real-time updates (location tracking)
- **WebSocket**: Real-time client updates

### 3.3 Service Dependencies

```
User Service
  ├─> Notification Service (async)
  └─> No direct dependencies

Driver Service
  ├─> User Service (sync - user validation)
  ├─> Notification Service (async)
  └─> Payment Service (async - earnings)

Trip Service
  ├─> User Service (sync - rider validation)
  ├─> Driver Service (sync - driver matching)
  ├─> Map Service (sync - routing)
  ├─> Pricing Service (sync - fare calculation)
  ├─> Payment Service (async - payment trigger)
  └─> Notification Service (async)

Payment Service
  ├─> User Service (sync - user validation)
  ├─> Trip Service (async - trip completion)
  └─> Notification Service (async)

Map Service
  └─> No direct dependencies (calls external APIs)

Notification Service
  └─> User Service (sync - user preferences)

Pricing Service
  ├─> Map Service (sync - distance/duration)
  └─> No other dependencies

Admin Service
  ├─> All services (sync - read operations)
  └─> Notification Service (async - bulk notifications)
```

---

## 4. Technology Stack

### 4.1 Backend Services

**Primary Language**: Go 1.21+
- **Rationale**: High performance, excellent concurrency, strong typing, fast compilation
- **Frameworks**: Gin (HTTP), gRPC-Go, GORM (ORM)
- **Libraries**:
  - `golang-jwt/jwt` - JWT authentication
  - `go-redis/redis` - Redis client
  - `segmentio/kafka-go` - Kafka client
  - `uber-go/zap` - Structured logging
  - `stretchr/testify` - Testing

**Secondary Language**: Node.js 20 LTS (Admin Service only)
- **Rationale**: Rich ecosystem for web dashboards, React integration
- **Frameworks**: NestJS (backend), React 18 (frontend)

### 4.2 Databases

**Primary Database**: PostgreSQL 16
- **Usage**: Transactional data, user profiles, trips, payments
- **Features**: ACID compliance, JSONB support, full-text search
- **Extensions**: PostGIS (geospatial queries), pg_stat_statements (monitoring)

**Cache Layer**: Redis 7
- **Usage**: Session storage, rate limiting, real-time data, pub/sub
- **Features**: In-memory speed, persistence options, clustering

**Document Store**: MongoDB 7
- **Usage**: Notification logs, analytics events, flexible schemas
- **Features**: Horizontal scaling, flexible schema, aggregation pipeline

**Time-Series**: TimescaleDB (PostgreSQL extension)
- **Usage**: Location history, metrics, analytics
- **Features**: Time-series optimization, automatic partitioning

### 4.3 Message Queue

**Primary**: Apache Kafka 3.6+
- **Usage**: Event streaming, service-to-service async communication
- **Topics**:
  - `user-events` - User registration, profile updates
  - `driver-events` - Driver status, location updates
  - `trip-events` - Trip lifecycle events
  - `payment-events` - Payment transactions
  - `notification-events` - Notification requests

**Secondary**: Redis Streams
- **Usage**: Real-time location updates, high-frequency events
- **Rationale**: Lower latency than Kafka for real-time use cases

### 4.4 API Gateway

**Kong 3.5+**
- **Features**:
  - Request routing and load balancing
  - Authentication (JWT, OAuth 2.0)
  - Rate limiting and throttling
  - Request/response transformation
  - Logging and monitoring
  - Plugin ecosystem

**Configuration**: Declarative (YAML)
**Deployment**: Kubernetes-native (Kong Ingress Controller)

### 4.5 Service Mesh

**Istio 1.19+**
- **Features**:
  - Mutual TLS (mTLS) for service-to-service encryption
  - Traffic management (routing, load balancing, retries)
  - Observability (metrics, logs, traces)
  - Security policies (authorization, authentication)
  - Circuit breaking and fault injection

**Components**:
- **Envoy Proxy**: Sidecar proxy for each service
- **Istiod**: Control plane for configuration
- **Kiali**: Service mesh visualization

### 4.6 Container Orchestration

**Kubernetes 1.29+**
- **Distribution**: Cloud-managed (EKS, GKE, AKS) or self-hosted
- **Features**:
  - Pod scheduling and auto-scaling
  - Service discovery and load balancing
  - Rolling updates and rollbacks
  - ConfigMaps and Secrets management
  - Persistent volume management

**Helm 3.14+**
- **Usage**: Package management, templating, versioning
- **Charts**: One chart per microservice

### 4.7 CI/CD

**GitHub Actions**
- **Workflows**:
  - `ci.yml` - Lint, test, security scan
  - `build.yml` - Build Docker images
  - `deploy-staging.yml` - Deploy to staging
  - `deploy-production.yml` - Deploy to production

**Container Registry**: GitHub Container Registry (GHCR)
**Artifact Storage**: GitHub Packages

### 4.8 Monitoring & Observability

**Metrics**: Prometheus + Grafana
- **Prometheus**: Metrics collection and storage
- **Grafana**: Visualization and dashboards
- **Exporters**: Node exporter, PostgreSQL exporter, Redis exporter

**Logging**: Loki + Promtail
- **Loki**: Log aggregation (Prometheus for logs)
- **Promtail**: Log collection agent
- **Grafana**: Log visualization

**Tracing**: Jaeger
- **OpenTelemetry**: Instrumentation SDK
- **Jaeger**: Distributed tracing backend
- **Grafana**: Trace visualization

**APM**: Optional - New Relic or Datadog for production

### 4.9 Mobile Applications

**iOS**:
- **Language**: Swift 5.9+
- **UI Framework**: SwiftUI + UIKit
- **Architecture**: MVVM + Clean Architecture
- **Networking**: Alamofire
- **Real-time**: Starscream (WebSocket)
- **Maps**: MapKit or Google Maps SDK

**Android**:
- **Language**: Kotlin 1.9+
- **UI Framework**: Jetpack Compose
- **Architecture**: MVVM + Clean Architecture
- **Networking**: Retrofit + OkHttp
- **Real-time**: OkHttp WebSocket
- **Maps**: Google Maps SDK or Mapbox

**Cross-Platform Alternative**: React Native 0.73+ (if needed)

### 4.10 Web Dashboard

**Frontend**:
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite 5
- **UI Library**: Ant Design or Material-UI
- **State Management**: Zustand or Redux Toolkit
- **Data Fetching**: React Query (TanStack Query)
- **Routing**: React Router v6

**Backend**: NestJS 10 (BFF pattern)

---

## 5. Data Architecture

### 5.1 Database per Service Pattern

Each microservice owns its database:
- **Isolation**: No direct database access between services
- **Autonomy**: Services can choose optimal database technology
- **Scalability**: Independent scaling per service

### 5.2 Data Consistency Strategies

**Strong Consistency** (within service):
- ACID transactions within single database
- Used for: payments, user authentication

**Eventual Consistency** (across services):
- Event-driven synchronization via Kafka
- Saga pattern for distributed transactions
- Used for: trip completion → payment → notification

### 5.3 Data Replication

**Read Replicas**:
- PostgreSQL streaming replication
- Read-heavy services use replicas
- Automatic failover with Patroni

**Caching Strategy**:
- **Cache-Aside**: Application manages cache
- **Write-Through**: Update cache on write
- **TTL**: Time-based expiration (5-60 minutes)

### 5.4 Data Partitioning

**Horizontal Partitioning (Sharding)**:
- User data: Shard by user_id
- Trip data: Shard by city_code + date
- Driver data: Shard by city_code

**Vertical Partitioning**:
- Separate hot and cold data
- Archive old trips to separate tables/databases

---

## 6. Security Architecture

### 6.1 Authentication & Authorization

**User Authentication**:
- JWT tokens (RS256 algorithm)
- Access token: 15-minute expiry
- Refresh token: 30-day expiry
- Token rotation on refresh

**Service-to-Service Authentication**:
- Mutual TLS (mTLS) via Istio
- Service accounts with limited permissions
- API keys for external integrations

**Authorization**:
- Role-Based Access Control (RBAC)
- Attribute-Based Access Control (ABAC) for complex rules
- Policy enforcement at API Gateway and service level

### 6.2 Data Security

**Encryption at Rest**:
- Database encryption (PostgreSQL TDE)
- Encrypted volumes for Kubernetes
- Secrets encrypted in etcd

**Encryption in Transit**:
- TLS 1.3 for all external communication
- mTLS for internal service communication
- Certificate management via cert-manager

**Sensitive Data**:
- PII encrypted at application level
- Payment card data tokenized (PCI DSS compliance)
- Passwords hashed with bcrypt (cost factor 12)

### 6.3 Network Security

**Network Segmentation**:
- Public subnet: Load balancers, API Gateway
- Private subnet: Application services
- Data subnet: Databases (no internet access)

**Firewall Rules**:
- Kubernetes Network Policies
- Cloud provider security groups
- Istio authorization policies

**DDoS Protection**:
- Cloud provider DDoS protection (AWS Shield, GCP Cloud Armor)
- Rate limiting at API Gateway
- Geographic restrictions if needed

### 6.4 Security Monitoring

**SIEM**: Centralized security event logging
**IDS/IPS**: Intrusion detection and prevention
**Vulnerability Scanning**: Regular automated scans
**Penetration Testing**: Quarterly external audits

---

## 7. Scalability Architecture

### 7.1 Horizontal Scaling

**Auto-Scaling**:
- Kubernetes Horizontal Pod Autoscaler (HPA)
- Metrics: CPU, memory, custom metrics (requests/sec)
- Scale up: 70% threshold
- Scale down: 30% threshold (5-minute cooldown)

**Load Balancing**:
- Layer 7 (Application): Kong API Gateway
- Layer 4 (Transport): Kubernetes Service
- Client-side: gRPC load balancing

### 7.2 Vertical Scaling

**Resource Limits**:
- CPU: 100m (request) - 2000m (limit)
- Memory: 256Mi (request) - 2Gi (limit)
- Adjust based on service requirements

### 7.3 Database Scaling

**Read Scaling**:
- PostgreSQL read replicas (up to 5)
- Connection pooling (PgBouncer)
- Query optimization and indexing

**Write Scaling**:
- Sharding for high-volume tables
- Write-ahead logging (WAL) optimization
- Batch writes where possible

**Cache Scaling**:
- Redis Cluster (6 nodes minimum)
- Consistent hashing for key distribution
- Cache warming strategies

### 7.4 Geographic Distribution

**Multi-Region Deployment** (Phase 2+):
- Active-active in multiple regions
- Data replication across regions
- Geo-routing based on user location
- Regional failover

---

## 8. Resilience & Fault Tolerance

### 8.1 Circuit Breaker Pattern

**Implementation**: Istio + Application-level (go-resilience)
**Configuration**:
- Failure threshold: 5 consecutive failures
- Timeout: 30 seconds
- Half-open state: 60 seconds
- Success threshold to close: 2 consecutive successes

### 8.2 Retry Strategy

**Exponential Backoff**:
- Initial delay: 100ms
- Max delay: 10 seconds
- Max retries: 3
- Jitter: ±25%

**Idempotency**:
- Idempotency keys for critical operations
- Deduplication at service level

### 8.3 Timeout Strategy

**Service Timeouts**:
- API Gateway → Service: 30 seconds
- Service → Service (sync): 5 seconds
- Service → Database: 3 seconds
- Service → External API: 10 seconds

### 8.4 Graceful Degradation

**Feature Flags**:
- Disable non-critical features under load
- Fallback to cached data
- Simplified responses

**Service Degradation**:
- Trip matching: Expand search radius if no drivers
- Pricing: Use cached rates if pricing service down
- Notifications: Queue for later if delivery fails

### 8.5 Health Checks

**Liveness Probe**:
- Endpoint: `/health/live`
- Checks: Service is running
- Failure action: Restart pod

**Readiness Probe**:
- Endpoint: `/health/ready`
- Checks: Service can handle requests (DB connected, etc.)
- Failure action: Remove from load balancer

**Startup Probe**:
- Endpoint: `/health/startup`
- Checks: Service initialization complete
- Timeout: 60 seconds

---

## 9. Performance Architecture

### 9.1 Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| API Response Time (P50) | < 200ms | 50th percentile |
| API Response Time (P95) | < 500ms | 95th percentile |
| API Response Time (P99) | < 1000ms | 99th percentile |
| Trip Matching Time | < 3 seconds | Average |
| Location Update Latency | < 500ms | End-to-end |
| Database Query Time | < 50ms | Average |
| Cache Hit Rate | > 80% | Percentage |

### 9.2 Caching Strategy

**Multi-Level Caching**:
1. **Client-side**: Mobile app caches (user profile, recent locations)
2. **CDN**: Static assets (images, JS, CSS)
3. **API Gateway**: Response caching (rate limits, auth checks)
4. **Application**: Redis cache (user sessions, driver locations)
5. **Database**: Query result cache, prepared statements

**Cache Invalidation**:
- Time-based (TTL)
- Event-based (on data change)
- Manual (admin action)

### 9.3 Database Optimization

**Indexing Strategy**:
- Primary keys: UUID with B-tree index
- Foreign keys: Indexed
- Frequently queried columns: Composite indexes
- Geospatial queries: GiST index (PostGIS)

**Query Optimization**:
- Prepared statements
- Connection pooling (max 100 connections per service)
- Query result pagination
- Avoid N+1 queries (use joins or batch loading)

**Partitioning**:
- Range partitioning by date (trips, transactions)
- List partitioning by city (drivers, trips)
- Automatic partition management

### 9.4 Asynchronous Processing

**Background Jobs**:
- Earnings calculation (daily)
- Report generation (on-demand)
- Data archival (weekly)
- Notification batching (every 5 minutes)

**Message Queue**:
- Kafka for high-throughput events
- Redis Streams for real-time updates
- Dead letter queues for failed messages

---

## 10. Deployment Architecture

### 10.1 Environment Strategy

**Environments**:
1. **Development**: Local Docker Compose
2. **Staging**: Kubernetes cluster (smaller scale)
3. **Production**: Kubernetes cluster (full scale)

**Environment Parity**:
- Same technology stack across all environments
- Configuration differences via environment variables
- Staging mirrors production architecture

### 10.2 Deployment Strategy

**Rolling Update**:
- Default strategy for most services
- Max unavailable: 25%
- Max surge: 25%
- Zero-downtime deployments

**Blue-Green Deployment**:
- For critical services (payment, trip)
- Instant rollback capability
- Traffic switch via Istio VirtualService

**Canary Deployment**:
- For high-risk changes
- Progressive traffic shift: 10% → 50% → 100%
- Automated rollback on error rate increase

### 10.3 Infrastructure as Code

**Terraform**:
- Cloud infrastructure provisioning
- Kubernetes cluster setup
- Networking and security groups
- Database instances

**Helm Charts**:
- Application deployment
- Service configuration
- Resource management

**GitOps**:
- ArgoCD for continuous deployment
- Git as single source of truth
- Automated sync from repository

---

## 11. Disaster Recovery

### 11.1 Backup Strategy

**Database Backups**:
- Full backup: Daily at 2 AM UTC
- Incremental backup: Every 6 hours
- Point-in-time recovery: 7-day window
- Backup retention: 30 days
- Offsite backup: Different region

**Configuration Backups**:
- Git repository (version controlled)
- Kubernetes manifests
- Secrets (encrypted backup)

### 11.2 Recovery Objectives

**RTO (Recovery Time Objective)**: 4 hours
**RPO (Recovery Point Objective)**: 1 hour

### 11.3 Disaster Recovery Plan

**Scenarios**:
1. Single service failure → Auto-restart, circuit breaker
2. Database failure → Failover to replica
3. Availability zone failure → Multi-AZ deployment
4. Region failure → Cross-region failover (Phase 2+)

**Runbooks**:
- Documented procedures for each scenario
- Regular DR drills (quarterly)
- Automated failover where possible

---

## 12. Architectural Decision Records (ADRs)

### ADR-001: Microservices Architecture

**Status**: Accepted
**Context**: Need scalable, maintainable system for ride-hailing platform
**Decision**: Adopt microservices architecture with 8 core services
**Consequences**:
- ✅ Independent scaling and deployment
- ✅ Technology flexibility per service
- ❌ Increased operational complexity
- ❌ Distributed system challenges

### ADR-002: Go as Primary Backend Language

**Status**: Accepted
**Context**: Need high-performance, concurrent backend services
**Decision**: Use Go 1.21+ for all backend services except admin
**Consequences**:
- ✅ Excellent performance and concurrency
- ✅ Fast compilation and deployment
- ✅ Strong typing and tooling
- ❌ Smaller talent pool than Node.js/Python

### ADR-003: PostgreSQL as Primary Database

**Status**: Accepted
**Context**: Need reliable, ACID-compliant database with geospatial support
**Decision**: Use PostgreSQL 16 with PostGIS extension
**Consequences**:
- ✅ ACID compliance for transactions
- ✅ Excellent geospatial support
- ✅ Mature ecosystem and tooling
- ❌ Vertical scaling limitations (mitigated by sharding)

### ADR-004: Kafka for Event Streaming

**Status**: Accepted
**Context**: Need reliable, high-throughput event streaming
**Decision**: Use Apache Kafka 3.6+ for async communication
**Consequences**:
- ✅ High throughput and durability
- ✅ Event replay capability
- ✅ Horizontal scalability
- ❌ Operational complexity
- ❌ Higher latency than Redis

### ADR-005: Istio Service Mesh

**Status**: Accepted
**Context**: Need secure, observable service-to-service communication
**Decision**: Use Istio 1.19+ for service mesh
**Consequences**:
- ✅ Automatic mTLS encryption
- ✅ Advanced traffic management
- ✅ Built-in observability
- ❌ Resource overhead (sidecar proxies)
- ❌ Learning curve

---

## 13. Non-Functional Requirements

### 13.1 Performance

- API response time P99 < 1 second
- Trip matching < 3 seconds
- Location update latency < 500ms
- Support 100,000 concurrent users
- Handle 10,000 trips per hour

### 13.2 Availability

- 99.9% uptime (8.76 hours downtime per year)
- No single point of failure
- Automated failover
- Graceful degradation

### 13.3 Scalability

- Horizontal scaling for all services
- Support 10x traffic growth without architecture changes
- Geographic expansion capability
- Multi-region deployment (Phase 2+)

### 13.4 Security

- PCI DSS Level 1 compliance
- GDPR compliance
- SOC 2 Type II certification
- Regular security audits
- Penetration testing quarterly

### 13.5 Maintainability

- Comprehensive documentation
- Automated testing (80%+ coverage)
- Standardized code structure
- Monitoring and alerting
- Runbooks for common operations

---

## Related Documents

- [M01-Domain-Model.md](M01-Domain-Model.md) - Domain model
- [A02-Microservices-Design.md](A02-Microservices-Design.md) - Detailed service design
- [A03-Infrastructure.md](A03-Infrastructure.md) - Infrastructure setup
- [A04-Security-Architecture.md](A04-Security-Architecture.md) - Security details

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-03-19 | Architecture Team | Initial system architecture |
