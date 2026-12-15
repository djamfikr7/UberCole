# 🏗️ Architecture Document

**Project**: Enterprise Ride-Hailing Platform
**Version**: 1.0
**Agent**: Architect
**Status**: Draft
**Date**: 2026-01-09
**BMAD Version**: v4.44.1

---

## Meta Information
- **Created By**: Architect Agent
- **Based On**: PRD (docs/prd/prd.md), UX Spec (docs/ux-spec/ux-spec.md), specs01.md, specs02.md
- **Dependencies**: PRD, UX Spec
- **Next Artifact**: Master Checklist (PO Agent)

---

## 1. Technical Summary (4-6 sentences)

Hybrid event-driven microservices architecture deployed on AWS EKS with PostgreSQL for relational data, Redis for caching and real-time Pub/Sub, and Kafka for the event backbone. Frontend applications use Next.js 14 for the web admin dashboard with neomorphic dark mode design, and React Native for passenger and driver mobile apps. The API Gateway provides authentication, rate limiting, and request routing, while a service mesh ensures mTLS security and zero-trust networking. Designed to support 10K+ concurrent rides with 100K+ events/second throughput, achieving 99.99% availability through multi-region deployment and automated failover. Real-time communication uses WebSockets with Redis Pub/Sub for <100ms location update latency, while the platform remains AI/ML-ready with extensible microservices and schema-registered events.

---

## 2. Platform & Infrastructure Choice

### 2.1 Evaluated Options

| Option | Pros | Cons |
|--------|-------|-------|
| **AWS Full Stack** (EKS, RDS, ElastiCache) | Native integration, excellent K8s support, managed services, proven ride-hailing adoption | AWS-specific, learning curve for non-AWS teams |
| **Google Cloud** | BigQuery integration, excellent ML/AI tools | Less ride-hailing case studies, different tooling |
| **Azure** | Enterprise features, strong compliance tools | Higher cost, less ride-hailing adoption |
| **Multi-Cloud** | Avoids vendor lock-in | High complexity, latency issues |

### 2.2 Recommendation: AWS Full Stack

**Rationale**:
- **Market fit**: Uber, Lyft, and major competitors use AWS
- **Kubernetes maturity**: EKS is most mature K8s offering
- **Service ecosystem**: Direct integrations (S3, SNS, Cognito, Lambda)
- **Cost-effectiveness**: Reserved instances + auto-scaling = predictable costs
- **Ride-hailing optimized**: Location Service, Pinpoint, Global Accelerator

### 2.3 Key AWS Services

| Service | Purpose | Configuration |
|----------|---------|----------------|
| **EKS** (Elastic Kubernetes Service) | Container orchestration | Managed control plane, 3-node minimum per AZ |
| **RDS PostgreSQL 15** | Primary database | Multi-AZ, Read replicas, Automated backups |
| **ElastiCache Redis** | Caching + Pub/Sub | Cluster mode, 6 nodes, 128GB RAM |
| **MSK** (Managed Streaming for Kafka) | Event backbone | 3 brokers, 3 partitions per topic |
| **S3** | Static assets + document storage | Encryption at rest, Lifecycle policies |
| **CloudFront** | CDN + DDoS protection | Edge locations, WAF integration |
| **API Gateway** | REST API entry point | Rate limiting, Cognito integration |
| **Cognito** | User authentication | OAuth2, MFA, Device tracking |
| **SNS** | Push notifications | FCM/APNs integration |
| **Lambda** | Serverless functions | Notifications, edge computing |
| **Secrets Manager** | Secret storage | Rotation policies, audit logging |
| **CloudWatch** | Metrics + Logs | Dashboards, Alarms, PagerDuty integration |

---

## 3. Repository Structure

### 3.1 Decision: Monorepo with npm workspaces

**Rationale**:
- **Shared code**: UI components, types, utilities across all apps
- **Consistent tooling**: Single TypeScript config, ESLint, Prettier
- **Atomic commits**: Changes across services in single PR
- **CI/CD efficiency**: Single pipeline for all workspaces

### 3.2 Structure

```
ride-hailing-platform/
├── apps/                           # Deployable applications
│   ├── web-admin/                   # Next.js 14 dashboard
│   ├── passenger-mobile/             # React Native (iOS/Android)
│   └── driver-mobile/               # React Native (iOS/Android)
├── services/                       # Backend microservices
│   ├── api-gateway/                # Express + Kong/Custom
│   ├── auth-service/                # User authentication
│   ├── user-service/                # Profile management
│   ├── ride-service/                # Ride FSM
│   ├── matching-service/             # Driver-rider matching
│   ├── pricing-service/              # Fare + surge
│   ├── payment-service/              # Stripe + Ledger
│   ├── notification-service/          # SNS + Email
│   ├── fraud-service/               # Real-time detection
│   └── analytics-service/           # BI + ML
├── libs/                           # Shared libraries
│   ├── shared-types/                # TypeScript types
│   ├── ui-components/               # Neomorphic React components
│   └── utils/                      # Common utilities
├── infrastructure/                  # IaC + DevOps
│   ├── terraform/                   # AWS EKS infrastructure
│   ├── kubernetes/                  # K8s manifests
│   ├── docker/                      # Dockerfiles
│   └── prisma/                     # Database schema
├── docs/                           # BMAD artifacts
│   ├── ideation.md
│   ├── prd/prd.md
│   ├── ux-spec/ux-spec.md
│   ├── architecture/architecture.md
│   └── stories/                     # Story files (dev phase)
├── scripts/                        # Automation scripts
├── .github/
│   └── workflows/                  # CI/CD pipelines
├── package.json                     # Root workspace config
├── tsconfig.json                    # Root TypeScript config
├── .eslintrc.js                    # Root ESLint config
├── .prettierrc                     # Root Prettier config
└── README.md                       # Project documentation
```

---

## 4. Backend Architecture

### 4.1 Service Architecture: Microservices

**Rationale for microservices**:
- **Independent scaling**: Auth, Matching, Payments have different load patterns
- **Fault isolation**: Payment failure doesn't crash Matching
- **Team autonomy**: Different teams own different services
- **Technology flexibility**: Services can use different languages/frameworks

**Trade-offs acknowledged**:
- Increased complexity (service discovery, inter-service communication)
- Latency from network calls (mitigated by service mesh)
- Operational overhead (more deployments, monitoring)

### 4.2 Service Definitions

#### Service 1: API Gateway
**Tech**: Express.js + TypeScript
**Responsibilities**:
- Request routing to microservices
- Authentication (JWT validation via Cognito)
- Rate limiting (100 rpm default, 5 rpm for rides/create)
- Request/response logging
- API versioning
- CORS configuration

**APIs**:
- REST: `/api/v1/auth/*`, `/api/v1/rides/*`, etc.
- GraphQL (future): Single endpoint for all services

**Security**:
- WAF integration (AWS WAF)
- Bot protection (AWS Shield)
- mTLS termination

---

#### Service 2: Auth Service
**Tech**: Express.js + TypeScript + Prisma + Redis
**Responsibilities**:
- User registration (email + password, OAuth2)
- Login (JWT access token + refresh token)
- Password reset
- Device fingerprinting
- Session management
- Logout

**Database**:
- PostgreSQL (User, UserProfile tables)
- Redis (Session cache, rate limiting)

**APIs**:
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`

**Events Produced**:
- `USER_REGISTERED`
- `USER_LOGGED_IN`
- `PASSWORD_RESET`

**Events Consumed**:
- `USER_DELETED` (cleanup)

---

#### Service 3: User Service
**Tech**: Express.js + TypeScript + Prisma
**Responsibilities**:
- Profile management (CRUD)
- Notification preferences
- Driver profile management
- Driver availability
- Driver earnings

**Database**:
- PostgreSQL (User, UserProfile, DriverProfile tables)

**APIs**:
- `GET /users/profile`
- `PUT /users/profile`
- `PUT /users/notifications`
- `GET /drivers/profile`
- `PUT /drivers/availability`
- `GET /drivers/earnings`

**Events Produced**:
- `PROFILE_UPDATED`
- `DRIVER_AVAILABILITY_CHANGED`

**Events Consumed**:
- `RIDE_COMPLETED` (update earnings)
- `DRIVER_RATED` (update rating)

---

#### Service 4: Ride Service
**Tech**: Express.js + TypeScript + Prisma + XState
**Responsibilities**:
- Ride lifecycle FSM
- Ride CRUD operations
- Fare locking at pickup
- State transition logging (audit)
- Cancellation handling
- Emergency termination

**Database**:
- PostgreSQL (Ride, RideHistory, RideAudit tables)

**APIs**:
- `POST /rides/create`
- `GET /rides/{id}`
- `PUT /rides/{id}/cancel`
- `PUT /rides/{id}/complete`
- `GET /rides/active` (for passenger)
- `GET /drivers/rides/active` (for driver)

**Events Produced**:
- `RIDE_CREATED`
- `RIDE_STATUS_CHANGED` (all transitions)
- `RIDE_CANCELLED`
- `RIDE_COMPLETED`

**Events Consumed**:
- `DRIVER_ASSIGNED` (from Matching)

---

#### Service 5: Matching Service
**Tech**: Express.js + TypeScript + Redis GEORADIUS
**Responsibilities**:
- Multi-objective driver scoring
- Geo-radius candidate filtering
- Fairness rotation (prevent driver starvation)
- Sequential dispatch with timeout
- Decision trace recording
- Anti-gaming logic

**Database**:
- Redis (Driver availability: GEORADIUS, GEOADD)
- PostgreSQL (Decision traces)

**APIs**:
- `POST /matching/find-drivers`
- `POST /matching/assign-driver`
- `GET /matching/decision-trace/{rideId}`

**Events Produced**:
- `DRIVER_ASSIGNED`
- `MATCHING_FAILED`

**Events Consumed**:
- `RIDE_CREATED` (trigger matching)
- `DRIVER_ACCEPTED`
- `DRIVER_REJECTED`

---

#### Service 6: Pricing Service
**Tech**: Express.js + TypeScript + Redis
**Responsibilities**:
- Fare calculation (base + distance + time)
- Surge multiplier calculation
- Context adjustments (weather, traffic, peak hours)
- Surge cap enforcement (3.0×)
- Surge audits (weekly)

**Database**:
- Redis (Surge multipliers per city)
- PostgreSQL (Fare history, surge audits)

**APIs**:
- `GET /pricing/estimate`
- `GET /pricing/surge/{city}`
- `GET /pricing/fare-breakdown/{rideId}`

**Events Produced**:
- `FARE_ESTIMATED`
- `SURGE_ACTIVATED`
- `SURGE_DEACTIVATED`

**Events Consumed**:
- None (independent)

---

#### Service 7: Payment Service
**Tech**: Express.js + TypeScript + Prisma + Stripe
**Responsibilities**:
- Payment FSM (INITIATED → AUTHORIZED → CAPTURED → SETTLED)
- Stripe integration (charge, refund, payout)
- Double-entry ledger
- Driver payouts (70% of fare)
- Refund handling
- Dispute management

**Database**:
- PostgreSQL (Payment, Ledger, Transaction tables)
- Stripe (via API, not stored locally)

**APIs**:
- `POST /payments/charge`
- `POST /payments/refund`
- `POST /payments/payout`
- `GET /payments/ledger`

**Events Produced**:
- `PAYMENT_INITIATED`
- `PAYMENT_AUTHORIZED`
- `PAYMENT_CAPTURED`
- `PAYMENT_FAILED`
- `PAYMENT_SETTLED`

**Events Consumed**:
- `RIDE_COMPLETED` (trigger payment)

---

#### Service 8: Notification Service
**Tech**: Express.js + TypeScript + AWS SNS + SES
**Responsibilities**:
- Push notifications (FCM for Android, APNs for iOS)
- SMS notifications (Twilio)
- Email notifications (SES)
- Delivery tracking
- Fallback mechanisms (SMS if push fails)

**Database**:
- PostgreSQL (NotificationHistory, DeliveryStatus tables)
- AWS S3 (Notification templates)

**APIs**:
- `POST /notifications/send`
- `GET /notifications/history/{userId}`
- `POST /notifications/preferences`

**Events Produced**:
- `NOTIFICATION_SENT`
- `NOTIFICATION_DELIVERED`
- `NOTIFICATION_FAILED`

**Events Consumed**:
- `RIDE_STATUS_CHANGED` (notify user)
- `PAYMENT_SETTLED` (receipt)
- `SOS_TRIGGERED` (emergency alerts)

---

#### Service 9: Fraud Service
**Tech**: Express.js + TypeScript + Apache Flink + Redis + S3
**Responsibilities**:
- Device layer detection (root, emulator)
- Location layer detection (GPS spoofing)
- Behavior layer detection (rapid cancellations, unusual patterns)
- Financial layer detection (card declines)
- Network layer detection (sybil attacks)
- Risk scoring (Low/Medium/High/Critical)
- Analyst dashboard

**Database**:
- Redis (Real-time risk scores)
- S3 (Historical features, ML models)
- PostgreSQL (FraudAlert, FraudLog tables)

**APIs**:
- `POST /fraud/assess-user`
- `POST /fraud/assess-ride`
- `GET /fraud/alerts`
- `POST /fraud/block`
- `POST /fraud/unblock`

**Events Produced**:
- `FRAUD_DETECTED`
- `USER_BLOCKED`
- `USER_FLAGGED`

**Events Consumed**:
- All events (streaming analysis)

---

#### Service 10: Analytics Service
**Tech**: Express.js + TypeScript + BigQuery + Redshift
**Responsibilities**:
- BI dashboards
- Revenue analytics
- Ride volume tracking
- Surge pattern analysis
- Driver distribution heatmaps
- ML training data preparation

**Database**:
- BigQuery (Historical ride data, pricing data)
- Redshift (Operational analytics)
- S3 (Raw event logs)

**APIs**:
- `GET /analytics/revenue`
- `GET /analytics/ride-volume`
- `GET /analytics/surge-patterns`
- `GET /analytics/driver-distribution`

**Events Consumed**:
- All events (aggregated)

---

#### Service 11: WebSocket Gateway
**Tech**: Socket.io + TypeScript + Redis Pub/Sub
**Responsibilities**:
- WebSocket connection management
- Real-time location updates
- Presence system (online/offline)
- Heartbeat (30s)
- Reconnection logic (exponential backoff)
- Protobuf frame serialization

**Database**:
- Redis Pub/Sub (Topics: ride:{id}:location, driver:{id}:status)

**APIs**:
- `WS /socket` (WebSocket connection)

**Messages Published**:
- `location_update` (driver → passengers/admin)
- `ride_status` (ride service → passengers/drivers)
- `driver_status` (driver service → admin)

---

### 4.3 Service Mesh

**Tool**: Istio
**Responsibilities**:
- mTLS service-to-service encryption
- Service discovery
- Traffic management (circuit breaking, retries)
- Observability (distributed tracing)
- Zero-trust networking

**Configuration**:
- Automatic mTLS for all services
- Retry with exponential backoff (max 3 attempts)
- Timeouts (5s connection, 30s request)

---

## 5. Frontend Architecture

### 5.1 Web Admin Dashboard

**Tech**: Next.js 14 (App Router) + TypeScript
**State Management**: Zustand + TanStack Query
**UI Framework**: Custom neomorphic components (shadcn/ui inspired)
**Styling**: Tailwind CSS 4
**Animations**: Framer Motion

**Core Features**:
- Sidebar navigation (responsive)
- Dashboard with real-time metrics
- Live ride map (Mapbox)
- Driver management (CRUD)
- Analytics charts (Recharts)
- System health monitoring

**Real-time Updates**:
- Socket.io client for live data
- TanStack Query for data fetching + caching
- Zustand for UI state (sidebar, modals)

**Build & Deploy**:
- Static site generation (SSG) where possible
- Incremental Static Regeneration (ISR)
- Edge deployment (Vercel/Netlify) for global CDN
- AWS S3 + CloudFront fallback

---

### 5.2 Mobile Apps

**Tech Stack**:
- React Native 0.73+
- TypeScript
- Expo (EAS for CI/CD)
- Navigation: React Navigation v6
- Maps: Mapbox GL RN
- State: Redux Toolkit + RTK Query
- Real-time: Socket.io client

**Shared Code**:
- libs/shared-types: Common types
- libs/ui-components: Neomorphic components (web + mobile compatible)
- libs/utils: Common utilities (distance, surge calculation)

**Performance Optimizations**:
- Hermes JavaScript engine
- FlashList for long lists (rides, drivers)
- Offline support: SQLite/Room/CoreData
- Vector maps: Offline tiles
- Request batching: Reduce API calls
- Background sync: WorkManager (Android) + Background Tasks (iOS)

---

## 6. Database Schema

**ORM**: Prisma
**Primary DB**: PostgreSQL 15 + PostGIS (geospatial)
**Sharding**: Citus (horizontal sharding by city_id)
**Replication**: Streaming replication to read replicas
**Backups**: Automated daily + PITR enabled
**Retention**: 30 days for full data, 7 years for rides, 5 years for payments

**Core Tables** (see infrastructure/prisma/schema.prisma for complete schema):
- User, UserProfile, DriverProfile
- Ride, RideHistory, RideAudit
- Payment, Ledger, Transaction
- SupportTicket
- FraudAlert

---

## 7. API Design

### 7.1 OpenAPI Specification

**Tool**: Swagger/OpenAPI 3.0
**Generated From**: TypeScript decorators (tsoa or similar)
**Hosting**: API Gateway exposes `/api/v1/docs`
**Versioning**: URL path versioning (`/api/v1/`)

**API Standards**:
- REST: Resource-based URLs (`/rides/{id}`)
- Pagination: `?page=1&limit=20`
- Sorting: `?sort=createdAt:desc`
- Filtering: `?status=IN_PROGRESS`
- Error responses: JSON with `success: false, error: { message, code }`

**Authentication**:
- Header: `Authorization: Bearer {jwt}`
- mTLS: Service-to-service

---

### 7.2 AsyncAPI Specification

**Tool**: AsyncAPI 2.0
**Channels**: Kafka topics
**Protocols**: Kafka
**Events**:
- `ride-events`: RIDE_CREATED, RIDE_STATUS_CHANGED, RIDE_COMPLETED
- `driver-events`: DRIVER_ASSIGNED, DRIVER_RATED
- `payment-events`: PAYMENT_INITIATED, PAYMENT_SETTLED
- `fraud-events`: FRAUD_DETECTED, USER_BLOCKED
- `notification-events`: NOTIFICATION_SENT, NOTIFICATION_DELIVERED

**Schema Registry**: Confluent Schema Registry
**Compatibility**: Backward, enforced
**Idempotency**: Required for all consumers

---

## 8. Real-Time Communication

### 8.1 WebSocket Architecture

**Protocol**: Socket.io
**Transport**: WebSocket + HTTP long-polling (fallback)
**Heartbeat**: 30s (ping/pong)
**Reconnection**: Exponential backoff (1s → 2s → 4s → 8s → 16s, max 60s)
**Fallback**: SSE (Server-Sent Events)

### 8.2 Redis Pub/Sub

**Topics**:
- `ride:{rideId}:location` (Driver GPS updates)
- `driver:{driverId}:status` (Driver status changes)
- `passenger:{passengerId}:rides` (Passenger ride updates)
- `admin:live-rides` (All active rides)

**Subscriptions**:
- Presence system (online/offline)
- Geo-location updates (<100ms latency)
- Ride status changes

---

## 9. Security Architecture

### 9.1 Authentication & Authorization

**Auth Method**: OAuth2 + JWT
**Provider**: AWS Cognito
**JWT Structure**:
```json
{
  "userId": "uuid",
  "userRole": "PASSENGER|DRIVER|ADMIN",
  "iat": 1234567890,
  "exp": 12346542900
}
```
**Token Lifetimes**:
- Access token: 24 hours
- Refresh token: 7 days

**Authorization**:
- Role-based access control (RBAC)
- API Gateway validates JWT on all requests
- Service-to-service: mTLS + internal JWT

### 9.2 Security Controls

| Control | Implementation |
|---------|----------------|
| WAF | AWS WAF + CloudFront |
| DDoS | AWS Shield Standard |
| Bot Protection | Rate limiting + CAPTCHA on login |
| Input Validation | Zod schemas on all endpoints |
| XSS | DOMPurify (web), React Native secure defaults |
| CSRF | SameSite cookies + CSRF tokens |
| Secrets | AWS Secrets Manager (rotation policies) |
| Encryption | TLS 1.3 (transport), AES-256 (at rest) |
| Audit Logs | CloudWatch + separate audit DB |

---

## 10. Testing Strategy

### 10.1 Unit Testing

**Framework**: Jest
**Target Coverage**: 70%+
**Scope**:
- Business logic (matching score, surge calculation)
- Utilities (distance, fare formulas)
- Controllers (error handling, validation)

### 10.2 Integration Testing

**Framework**: Supertest (Node.js)
**Scope**:
- API endpoints (happy path + error cases)
- Database operations (migrations, CRUD)
- External APIs (Stripe, Mapbox mocks)

### 10.3 E2E Testing

**Web**: Playwright
**Mobile**: Detox
**Scope**:
- Critical user journeys (register → book → complete)
- Admin workflows (approve driver, view analytics)
- Real-time updates (location sharing)

### 10.4 Load Testing

**Tool**: k6
**Scenarios**:
- 1K concurrent users
- 10K concurrent rides
- 100K events/second
- Sustained load (1 hour)

---

## 11. Deployment Strategy

### 11.1 Environments

| Environment | Purpose | Region |
|-----------|---------|--------|
| Dev | Development | us-east-1 (single AZ) |
| Staging | Pre-production testing | us-east-1 (multi-AZ) |
| Production | Live | us-east-1 (multi-AZ) + eu-west-1 (DR) |

### 11.2 Deployment Pipeline

**CI/CD**: GitHub Actions
**Stages**:
1. **Lint**: ESLint + Prettier
2. **Test**: Unit + Integration (Jest)
3. **Build**: Docker images
4. **Security Scan**: Trivy + Snyk
5. **Push**: Docker registry (ECR)
6. **Deploy**: kubectl apply to EKS
7. **Smoke Test**: Health check + E2E test
8. **Rollback**: If smoke test fails

**Deployment Types**:
- Blue-green: Full traffic cutover
- Canary: 10% → 50% → 100% over 1 hour
- Rollback: Revert to previous version (30s RTO)

---

## 12. Monitoring & Observability

### 12.1 Metrics

**Tool**: Prometheus
**Key Metrics**:
- `http_requests_total`
- `http_request_duration_seconds`
- `ride_creation_duration_seconds`
- `matching_latency_seconds`
- `payment_success_rate`
- `websocket_connections_active`

### 12.2 Logging

**Tool**: Loki (structured logs)
**Log Levels**: ERROR, WARN, INFO, DEBUG
**Structured Logs**: JSON with correlation IDs
**Retention**: 30 days in S3

### 12.3 Tracing

**Tool**: OpenTelemetry
**Spans**: API Gateway → Service → Database
**Correlation IDs**: Trace entire request lifecycle
**Visualization**: Grafana + Tempo

### 12.4 Alerting

**Tool**: PagerDuty
**Critical Alerts**:
- Service down (5 failed health checks)
- Error rate > 1%
- Latency p95 > 1s
- Payment failure rate > 5%
- DLQ growth > 100 messages

---

## 13. Disaster Recovery

### 13.1 Backup & Recovery

**RTO**: 15 minutes
**RPO**: 5 minutes
**Backups**:
- Database: Continuous + daily snapshot
- S3: Cross-region replication
- Configuration: Git versioned

### 13.2 Failover

**Trigger**: 5 consecutive health check failures
**Process**:
1. Automated DNS failover to eu-west-1
2. Traffic routing via Route53 health checks
3. Read-only mode if writes unavailable
4. Manual override for security incidents

---

## 14. Open Decisions & Future Considerations

| Decision | Options | Recommendation | Due Date |
|----------|---------|-----------------|------------|
| Map Provider | Google Maps, Mapbox, HERE | Mapbox (Ride-hailing APIs) | Epic 3 |
| Fraud ML | Build, Vendor | Hybrid (Rules Phase 1, ML Phase 2) | Epic 8 |
| Kafka vs Pulsar | Kafka, Pulsar | Kafka (Spec requirement) | Epic 1 |

---

**Status**: Draft - Ready for Master Checklist
**Next**: PO Agent validates document alignment and runs Master Checklist
