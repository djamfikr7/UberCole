# Epic 1: Foundation & Core Infrastructure

**From PRD**: docs/prd/prd.md
**Epic ID**: E1
**Stories**: 5
**Status**: Draft
**Dependencies**: None (Critical Path)

---

## Epic Goal

Establish the foundational infrastructure for the ride-hailing platform, including monorepo structure, CI/CD pipeline, database schema, event bus, and real-time communication layer. This is the **critical path** - all other epics depend on this epic.

---

## Epic Stories

### Story 1.1: Project Setup & Monorepo Structure

**User Story**: As a **development team**, I want to **initialize a monorepo with workspace configuration**, so that we can **develop multiple applications and services efficiently**.

**Acceptance Criteria**:
- AC1.1: Monorepo initialized with npm workspaces
- AC1.2: Root package.json with workspace configuration
- AC1.3: Directory structure created (apps/, services/, libs/, infrastructure/)
- AC1.4: TypeScript configuration with shared paths
- AC1.5: ESLint and Prettier configurations with shared configs
- AC1.6: .gitignore configured for monorepo

**Dev Notes**:
- Use npm workspaces for dependency management
- Configure root tsconfig.json for path aliases (@app/*, @service/*, @lib/*)
- Shared ESLint config extends from root
- Prettier config ensures consistent formatting across all packages

**Tasks**:
- [ ] Create directory structure
- [ ] Initialize package.json with workspaces
- [ ] Configure TypeScript (tsconfig.json, tsconfig.base.json, tsconfig.paths.json)
- [ ] Configure ESLint (.eslintrc.js)
- [ ] Configure Prettier (.prettierrc)
- [ ] Create .gitignore
- [ ] Install root dependencies

---

### Story 1.2: Database Schema & Prisma ORM Setup

**User Story**: As a **backend engineer**, I want to **define the complete database schema with Prisma ORM**, so that we can **manage all data types with type safety**.

**Acceptance Criteria**:
- AC2.1: Prisma schema defined (infrastructure/prisma/schema.prisma)
- AC2.2: All core models: User, UserProfile, DriverProfile, Ride, Payment, SupportTicket
- AC2.3: Enums: UserRole, RideStatus, VehicleType, PaymentStatus, TicketStatus
- AC2.4: Relations: One-to-many, many-to-many defined correctly
- AC2.5: Constraints: UNIQUE constraints enforced (email, phone, vehiclePlate)
- AC2.6: Prisma Client generated (@prisma/client)
- AC2.7: Migration script created
- AC2.8: Seed data script created

**Dev Notes**:
- Database: PostgreSQL 15
- Geo-spatial: PostGIS extension (not in Phase 1)
- Sharding: citus extension for city_id sharding (Phase 2)
- Key relations:
  - User 1:1 UserProfile
  - User 1:0..1 DriverProfile
  - User 1:N Ride (as Rider)
  - User 1:1 Ride (as Driver) - enforced by DB constraint
  - Ride 1:N Payment
- Schema invariants enforced:
  - One active driver per ride
  - One active ride per driver

**Tasks**:
- [ ] Create infrastructure/prisma/schema.prisma
- [ ] Define all enums
- [ ] Define User model + UserProfile
- [ ] Define DriverProfile + DriverAvailability + DriverEarnings
- [ ] Define Ride model with all fields
- [ ] Define Payment model with ledger fields
- [ ] Define SupportTicket model
- [ ] Configure Prisma Client
- [ ] Create migration files
- [ ] Create seed script

**References**:
- Architecture: docs/architecture/architecture.md (Section 6: Database Schema)
- PRD: FR1-FR15 (all models relate to requirements)

---

### Story 1.3: API Gateway & Microservices Structure

**User Story**: As a **backend architect**, I want to **set up the API Gateway and microservices structure**, so that we can **route requests securely and efficiently**.

**Acceptance Criteria**:
- AC3.1: API Gateway service created (services/api-gateway/)
- AC3.2: Express.js application with TypeScript
- AC3.3: Middleware configured: CORS, Helmet, request logging
- AC3.4: Route table for microservices (auth, user, ride, matching, payments)
- AC3.5: Rate limiting middleware (100 rpm default, 5 rpm for rides/create)
- AC3.6: Health check endpoint (/health)
- AC3.7: Error handling middleware
- AC3.8: Service structure template created for all 11 services

**Dev Notes**:
- API Gateway is single entry point for all client requests
- Route requests based on path prefix:
  - /api/v1/auth/* → auth-service
  - /api/v1/users/* → user-service
  - /api/v1/rides/* → ride-service
  - /api/v1/matching/* → matching-service
  - /api/v1/payments/* → payment-service
- Rate limiting using Redis (Sliding window algorithm)
- Error responses follow format: { success: false, error: { message, code } }
- CORS: Allow from frontend domains only (whitelist in env)

**Tasks**:
- [ ] Create API Gateway service structure
- [ ] Configure Express.js + TypeScript
- [ ] Setup middleware (CORS, Helmet, Morgan)
- [ ] Implement rate limiting (Redis-based)
- [ ] Create route table
- [ ] Implement health checks
- [ ] Create service template (can be copied for all services)

**References**:
- Architecture: docs/architecture/architecture.md (Section 4.1: API Gateway)
- PRD: NFR1, NFR6 (performance, security)

---

### Story 1.4: Real-Time Infrastructure (WebSocket + Redis Pub/Sub)

**User Story**: As a **backend engineer**, I want to **set up real-time communication infrastructure**, so that we can **deliver location updates and ride status instantly**.

**Acceptance Criteria**:
- AC4.1: WebSocket Gateway service created (services/websocket-gateway/)
- AC4.2: Socket.io server with TypeScript
- AC4.3: Redis Pub/Sub configured for location updates
- AC4.4: Topics defined: ride:{id}:location, driver:{id}:status, admin:live-rides
- AC4.5: Presence system implemented (online/offline tracking)
- AC4.6: Heartbeat mechanism (30s interval)
- AC4.7: Reconnection logic (exponential backoff: 1s → 16s)
- AC4.8: Protobuf frame serialization
- AC4.9: Connection limit: 10K concurrent connections
- AC4.10: Fallback to SSE (Server-Sent Events)

**Dev Notes**:
- WebSocket Gateway handles all real-time connections
- Redis Pub/Sub for publish/subscribe pattern
- Presence system using Redis sorted sets with TTL
- Latency target: <100ms for message delivery
- Protocol: Socket.io with binary frames (Protobuf)
- Load testing: Test with 10K concurrent connections

**Tasks**:
- [ ] Create WebSocket Gateway service structure
- [ ] Setup Socket.io server with TypeScript
- [ ] Configure Redis Pub/Sub
- [ ] Implement presence system
- [ ] Implement heartbeat/reconnection logic
- [ ] Define topic structure
- [ ] Implement Protobuf serialization
- [ ] Create fallback SSE endpoint
- [ ] Load test with k6

**References**:
- Architecture: docs/architecture/architecture.md (Section 8: Real-Time Communication)
- PRD: FR7 (Real-Time Location Sharing), NFR5 (Real-Time latency <100ms)

---

### Story 1.5: Kafka Event Bus Setup

**User Story**: As a **backend engineer**, I want to **set up Kafka event bus**, so that we can **enable asynchronous communication between microservices**.

**Acceptance Criteria**:
- AC5.1: Kafka cluster configured (AWS MSK or local for dev)
- AC5.2: Topics created for all events:
  - ride-events
  - driver-events
  - payment-events
  - fraud-events
  - notification-events
- AC5.3: Schema registry configured (Confluent Schema Registry)
- AC5.4: Event envelope structure defined
- AC5.5: Protobuf schemas for all event types
- AC5.6: Dead-letter queues (DLQ) per service
- AC5.7: Idempotency keys implemented
- AC5.8: At-least-once delivery configured
- AC5.9: Consumer groups configured
- AC5.10: Retry with exponential backoff

**Dev Notes**:
- Kafka is the backbone for all async communication
- Event envelope: { event_id, event_type, timestamp, producer, version, payload }
- Topic partitioning: 3 partitions per topic (for scale)
- Schema registry ensures backward compatibility
- DLQs for failed events (alert on growth)
- Idempotency: event_id + event_type as deduplication key

**Tasks**:
- [ ] Configure Kafka cluster (MSK or local docker-compose)
- [ ] Create topic definitions
- [ ] Define event Protobuf schemas
- [ ] Setup schema registry
- [ ] Configure DLQs
- [ ] Implement producer library (shared)
- [ ] Implement consumer template (shared)
- [ ] Create example producer/consumer for each service

**References**:
- Architecture: docs/architecture/architecture.md (Section 2: Event-Driven Backbone)
- PRD: All events flow through Kafka

---

## Epic Completion Criteria

- [ ] All 5 stories completed
- [ ] All acceptance criteria met
- [ ] CI/CD pipeline passes
- [ ] Load test passes (10K concurrent connections, 100K events/sec)
- [ ] Documentation updated

---

## Epic Dependencies

**Depends On**: None (Critical Path, must be first)
**Blocks**:
- Epic 2 (Auth & Users) - needs Infrastructure + API Gateway
- Epic 4 (Matching) - needs Infrastructure + Kafka + Redis

---

## Epic Effort Estimate

**Total Effort**: 2-3 weeks
**Team Size**: 2-3 developers (1 backend, 1 DevOps)

---

## Epic Risks

| Risk | Mitigation |
|-------|------------|
| Kafka setup complexity | Use MSK (managed) instead of self-hosted |
| Database migration issues | Test migrations thoroughly in staging before production |
| Redis scaling bottlenecks | Start with cluster mode from day 1 |

---

**Status**: Draft - Ready for Story Creation
