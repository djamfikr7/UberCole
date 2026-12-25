# RideX Platform Architecture

**Version:** 1.0
**Last Updated:** 2026-03-29
**Status:** Production-Ready

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Architecture Patterns](#architecture-patterns)
3. [Service Catalog](#service-catalog)
4. [Data Flow](#data-flow)
5. [Technology Stack](#technology-stack)
6. [Security Architecture](#security-architecture)
7. [Scalability & Performance](#scalability--performance)

---

## System Overview

RideX is a distributed microservices platform for ride-hailing operations. The system handles:

- **Real-time matching** between riders and drivers
- **Payment processing** with Stripe integration
- **Live location tracking** with GPS and WebSocket
- **Dynamic pricing** based on demand (surge pricing)
- **In-app messaging** between riders and drivers
- **Safety features** including SOS alerts
- **Analytics and reporting** for business intelligence

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Mobile/Web Clients                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │  Rider App   │  │  Driver App  │  │  Admin Web   │      │
│  └──────────────┘  └──────────────┘  └──────────────┘      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                      API Gateway (Kong)                      │
│         JWT Auth • Rate Limiting • Request Routing           │
└─────────────────────────────────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ Auth Service │    │ Ride Service │    │ User Service │
└──────────────┘    └──────────────┘    └──────────────┘
        │                   │                   │
        └───────────────────┼───────────────────┘
                            ▼
                    ┌──────────────┐
                    │ Apache Kafka │
                    │ Event Stream │
                    └──────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Matching    │    │   Payment    │    │   Chat       │
│  Service     │    │   Service    │    │   Service    │
└──────────────┘    └──────────────┘    └──────────────┘
```

---

## Architecture Patterns

### 1. Microservices Architecture

Each service is:
- **Independently deployable** - Can be updated without affecting others
- **Single responsibility** - Focused on one business domain
- **Technology agnostic** - Can use different tech stacks if needed
- **Loosely coupled** - Communicates via events and APIs

### 2. Event-Driven Architecture

**Apache Kafka** serves as the central event bus:

```
Service A ──[event]──> Kafka Topic ──[consume]──> Service B
                                   └──[consume]──> Service C
```

**Key Topics:**
- `ride.requested` - New ride request created
- `ride.matched` - Driver matched to ride
- `ride.started` - Trip started
- `ride.completed` - Trip completed
- `payment.processed` - Payment successful
- `driver.location.updated` - Driver GPS update

### 3. CQRS (Command Query Responsibility Segregation)

**Write Operations** (Commands):
- Go through primary database (PostgreSQL)
- Emit events to Kafka
- Ensure consistency

**Read Operations** (Queries):
- Use Redis cache for hot data
- Use read replicas for heavy queries
- Optimize for performance

### 4. API Gateway Pattern

All client requests go through the API Gateway:
- **Authentication** - JWT validation
- **Rate Limiting** - Prevent abuse
- **Request Routing** - Forward to appropriate service
- **Load Balancing** - Distribute traffic
- **Circuit Breaking** - Handle service failures

---

## Service Catalog

### Core Services

#### 1. API Gateway (Port 9000)
**Purpose:** Single entry point for all client requests

**Responsibilities:**
- JWT token validation
- Rate limiting (100 req/min per user)
- Service routing and load balancing
- Request/response transformation
- CORS handling

**Tech Stack:** Express.js, http-proxy-middleware, express-rate-limit

**Key Routes:**
```
/api/auth/*      → auth-service:3001
/api/rides/*     → ride-service:3003
/api/drivers/*   → driver-service:3004
/api/payments/*  → payment-service:3007
```

#### 2. Auth Service (Port 3001)
**Purpose:** Authentication and authorization

**Responsibilities:**
- Phone number + OTP authentication
- JWT token generation and validation
- Refresh token rotation
- Apple OAuth integration
- Session management

**Database:** PostgreSQL (User table)

**Key Endpoints:**
- `POST /auth/send-otp` - Send OTP to phone
- `POST /auth/verify-otp` - Verify OTP and issue JWT
- `POST /auth/refresh` - Refresh access token
- `POST /oauth/apple` - Apple Sign In

#### 3. Ride Service (Port 3003)
**Purpose:** Ride lifecycle management

**Responsibilities:**
- Create ride requests
- Track ride state transitions
- Handle ride cancellations
- Calculate cancellation fees
- Generate ride receipts
- Manage ratings and reviews

**Database:** PostgreSQL (Ride, Rating tables)

**State Machine:**
```
REQUESTED → MATCHED → ARRIVED → STARTED → COMPLETED
    ↓          ↓         ↓         ↓
CANCELLED  CANCELLED CANCELLED CANCELLED
```

#### 4. Matching Service (Port 3006)
**Purpose:** Match riders with nearby drivers

**Responsibilities:**
- Find drivers within 5km radius using Redis GEO
- Rank drivers by distance (50%), rating (30%), acceptance rate (20%)
- Broadcast ride to top 3 drivers
- Handle driver acceptance/decline
- Timeout-driven rematching (15s → 30s → 60s exponential backoff)
- Handle no-driver-found scenario

**Database:** Redis (driver locations), PostgreSQL (driver stats)

**Algorithm:**
```javascript
score = (0.5 * distanceScore) + (0.3 * ratingScore) + (0.2 * acceptanceScore)
```

#### 5. Payment Service (Port 3007)
**Purpose:** Payment processing and wallet management

**Responsibilities:**
- Stripe payment intent creation
- Payment method management (add/remove cards)
- Wallet system with top-up
- Driver payout processing (Stripe Connect)
- Webhook handling for Stripe events
- Transaction history

**Database:** PostgreSQL (PaymentMethod, Transaction, Wallet tables)

**External:** Stripe API

#### 6. Chat Service (Port 3009)
**Purpose:** Real-time messaging between rider and driver

**Responsibilities:**
- Socket.IO real-time messaging
- Message persistence (90-day TTL)
- Typing indicators (5-second timeout)
- Read receipts (single and bulk)
- Ride-scoped chat rooms
- Message history API

**Database:** MongoDB (ChatMessage collection)

**Tech Stack:** Socket.IO, Redis adapter (for horizontal scaling)

### Operational Services

#### 7. Driver Service (Port 3004)
**Purpose:** Driver management and KYC

**Responsibilities:**
- Driver registration and profile
- Document upload (license, insurance, vehicle)
- KYC status tracking
- Driver statistics (acceptance rate, rating, trips)
- Earnings calculation
- Driver suspension/activation

**Database:** PostgreSQL (Driver, Document tables)

**Storage:** MinIO (document files)

#### 8. Location Service (Port 3005)
**Purpose:** GPS tracking and geospatial operations

**Responsibilities:**
- Real-time driver location updates (WebSocket)
- Distance matrix calculation
- ETA estimation
- Geofence checking (point-in-polygon)
- Surge zone detection
- Location history

**Database:** Redis (real-time locations), PostgreSQL (location history)

**Tech Stack:** Socket.IO, Redis GEO commands

#### 9. Surge Service (Port 3011)
**Purpose:** Dynamic pricing based on demand

**Responsibilities:**
- Fare calculation: `(base + perKm + perMin) * surge - discount`
- Surge zone management (GeoJSON polygons)
- Point-in-polygon detection for surge zones
- Promo code validation (PERCENT/FIXED types)
- Pricing configuration per vehicle type
- Redis cache for surge data (5-minute TTL)

**Database:** PostgreSQL (SurgeZone, PromoCode, PricingConfig tables)

**Cache:** Redis (surge multipliers)

#### 10. Notification Service (Port 3008)
**Purpose:** Multi-channel notifications

**Responsibilities:**
- Push notifications (Firebase Cloud Messaging)
- SMS notifications (Twilio)
- Email notifications (Nodemailer)
- Notification preferences management
- BullMQ job processing for async delivery

**Database:** PostgreSQL (NotificationPreference table)

**External:** Firebase, Twilio, SMTP

#### 11. Safety Service (Port 3015)
**Purpose:** Safety features and emergency response

**Responsibilities:**
- SOS alert triggering
- Emergency contact notification
- Trip sharing URL generation
- Safety check scheduler
- Incident logging

**Database:** PostgreSQL (EmergencyContact, SafetyIncident tables)

**External:** Twilio (emergency SMS/calls)

### Business Services

#### 12. Analytics Service (Port 3012)
**Purpose:** Business intelligence and metrics

**Responsibilities:**
- Kafka consumer for all service events
- Time-series metrics storage (InfluxDB)
- Revenue analytics (daily, by vehicle, by city)
- Driver/Rider analytics
- Dashboard summary API
- Scheduled aggregation jobs

**Database:** InfluxDB (metrics), PostgreSQL (aggregated data)

**Tech Stack:** InfluxDB, BullMQ

#### 13. Admin Service (Port 3013)
**Purpose:** Admin operations and management

**Responsibilities:**
- Driver KYC approval/rejection
- User management (suspend/activate)
- Dispute management
- Audit logging
- Pricing/surge admin controls
- Role-based access control (RBAC)

**Database:** PostgreSQL (Admin, AuditLog, Dispute tables)

#### 14. Scheduler Service (Port 3014)
**Purpose:** Background jobs and scheduled tasks

**Responsibilities:**
- Scheduled ride triggering
- Driver payout processing
- Report generation
- Cron jobs (minute, hourly, daily, weekly, monthly)
- BullMQ queue management

**Database:** PostgreSQL (ScheduledRide, Payout tables)

**Tech Stack:** BullMQ, node-cron

### Supporting Services

#### 15. User Service (Port 3002)
**Purpose:** User profile and preferences

**Responsibilities:**
- User profile management
- Trip history with pagination
- GDPR data export
- User settings (notifications, language)
- Saved places
- Emergency contacts

**Database:** PostgreSQL (User, SavedPlace tables)

#### 16. Map Service (Port 3010)
**Purpose:** Map and routing operations

**Responsibilities:**
- Geocoding (address → coordinates)
- Reverse geocoding (coordinates → address)
- Route calculation (OpenRouteService)
- Address autocomplete
- Snap to road
- Static map generation (Mapbox)

**External:** Nominatim, OpenRouteService, Mapbox

---

## Data Flow

### Ride Request Flow

```
1. Rider App
   └─> POST /api/rides/request
       └─> API Gateway (JWT validation)
           └─> Ride Service
               ├─> Create ride in PostgreSQL
               ├─> Emit "ride.requested" to Kafka
               └─> Return ride ID to client

2. Matching Service (Kafka consumer)
   └─> Consume "ride.requested"
       ├─> Query Redis GEO for nearby drivers (5km)
       ├─> Rank drivers by score
       ├─> Broadcast to top 3 drivers via Kafka
       └─> Start timeout queue (15s)

3. Driver App (WebSocket)
   └─> Receive ride request notification
       └─> Driver accepts/declines
           └─> POST /api/rides/{id}/accept
               └─> Ride Service
                   ├─> Update ride status to MATCHED
                   ├─> Emit "ride.matched" to Kafka
                   └─> Notify rider via WebSocket

4. Location Service
   └─> Track driver location in real-time
       └─> Update Redis GEO
           └─> Emit location updates to rider via WebSocket

5. Driver arrives at pickup
   └─> POST /api/rides/{id}/arrive
       └─> Ride Service
           ├─> Update status to ARRIVED
           └─> Emit "ride.arrived" to Kafka

6. Trip starts
   └─> POST /api/rides/{id}/start
       └─> Ride Service
           ├─> Update status to STARTED
           ├─> Start trip timer
           └─> Emit "ride.started" to Kafka

7. Trip completes
   └─> POST /api/rides/{id}/complete
       └─> Ride Service
           ├─> Calculate final fare
           ├─> Update status to COMPLETED
           └─> Emit "ride.completed" to Kafka

8. Payment Service (Kafka consumer)
   └─> Consume "ride.completed"
       ├─> Create Stripe payment intent
       ├─> Charge rider
       ├─> Update wallet balances
       ├─> Calculate driver payout
       └─> Emit "payment.processed" to Kafka

9. Notification Service (Kafka consumer)
   └─> Consume "payment.processed"
       └─> Send receipt via email/push
```

### Real-Time Location Updates

```
Driver App
   └─> WebSocket connection to Location Service
       └─> Emit location every 5 seconds
           └─> Location Service
               ├─> Update Redis GEO (driver location)
               ├─> Emit to Kafka "driver.location.updated"
               └─> Broadcast to rider via WebSocket
                   └─> Rider App (map updates)
```

---

## Technology Stack

### Backend
- **Runtime:** Node.js 18+
- **Framework:** Express.js
- **Language:** TypeScript
- **API Style:** RESTful + WebSocket

### Databases
- **PostgreSQL 16** - Primary relational database
- **MongoDB 7** - Document store (chat messages)
- **Redis 7** - Cache + real-time data (locations, sessions)
- **InfluxDB** - Time-series metrics

### Messaging
- **Apache Kafka** - Event streaming
- **BullMQ** - Job queues (backed by Redis)

### Real-Time
- **Socket.IO** - WebSocket connections
- **Redis Adapter** - Socket.IO horizontal scaling

### External Services
- **Stripe** - Payment processing
- **Twilio** - SMS notifications
- **Firebase Cloud Messaging** - Push notifications
- **OpenRouteService** - Map routing
- **Nominatim** - Geocoding
- **Mapbox** - Static maps

### Infrastructure
- **Docker** - Containerization
- **Kubernetes** - Orchestration
- **Prometheus** - Metrics collection
- **Grafana** - Monitoring dashboards
- **Jaeger** - Distributed tracing
- **MinIO** - Object storage (S3-compatible)

### Mobile
- **React Native** - Cross-platform mobile
- **TypeScript** - Type safety
- **Redux Toolkit** - State management
- **React Navigation** - Navigation
- **NativeWind** - Tailwind CSS for React Native

### Web
- **Next.js 14** - React framework
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling

---

## Security Architecture

### Authentication Flow

```
1. User enters phone number
   └─> POST /auth/send-otp
       └─> Generate 6-digit OTP
       └─> Send via Twilio SMS
       └─> Store in Redis (5-minute TTL)

2. User enters OTP
   └─> POST /auth/verify-otp
       └─> Validate OTP from Redis
       └─> Generate JWT access token (15-minute expiry)
       └─> Generate refresh token (7-day expiry)
       └─> Return both tokens

3. Subsequent requests
   └─> Include JWT in Authorization header
       └─> API Gateway validates JWT
           ├─> Valid → Forward to service
           └─> Invalid → 401 Unauthorized

4. Token refresh
   └─> POST /auth/refresh (with refresh token)
       └─> Validate refresh token
       └─> Issue new access token
       └─> Rotate refresh token
```

### Security Layers

1. **API Gateway**
   - JWT validation on all protected routes
   - Rate limiting (100 req/min per user)
   - CORS configuration
   - Request size limits

2. **Service Level**
   - Input validation (Joi schemas)
   - SQL injection prevention (Prisma ORM)
   - XSS prevention (input sanitization)
   - Security headers (Helmet.js)

3. **Data Level**
   - Encrypted passwords (bcrypt)
   - Encrypted sensitive data at rest
   - TLS for data in transit
   - Database access controls

4. **Network Level**
   - Private service network
   - Firewall rules
   - VPC isolation (production)

---

## Scalability & Performance

### Horizontal Scaling

All services are stateless and can scale horizontally:

```
Load Balancer
    ├─> Service Instance 1
    ├─> Service Instance 2
    ├─> Service Instance 3
    └─> Service Instance N
```

### Caching Strategy

**Redis Cache Layers:**
- **L1:** Hot data (driver locations, active rides) - 1-minute TTL
- **L2:** Warm data (user profiles, pricing config) - 5-minute TTL
- **L3:** Cold data (historical stats) - 1-hour TTL

### Database Optimization

**PostgreSQL:**
- Indexes on frequently queried fields
- Connection pooling (max 20 connections per service)
- Read replicas for heavy queries
- Partitioning for large tables (location history)

**MongoDB:**
- TTL indexes for auto-cleanup (chat messages: 90 days)
- Compound indexes for common queries
- Sharding for horizontal scaling

### Performance Targets

- **API Response Time:** p99 < 200ms
- **WebSocket Latency:** < 50ms
- **Database Query Time:** p95 < 50ms
- **Kafka Event Processing:** < 100ms
- **Concurrent Users:** 10,000+
- **Rides per Second:** 100+

### Load Balancing

**Strategy:** Round-robin with health checks

**Health Check:**
```
GET /health
Response: {"status": "ok", "timestamp": "..."}
```

Services failing health checks are removed from rotation.

---

## Deployment Architecture

### Development
```
Docker Compose
├─> Infrastructure (PostgreSQL, MongoDB, Redis, Kafka)
└─> Services (local with hot reload)
```

### Staging
```
Kubernetes Cluster
├─> Namespace: staging
├─> Services: 3 replicas each
├─> Databases: Managed services
└─> Monitoring: Prometheus + Grafana
```

### Production
```
Kubernetes Cluster (Multi-AZ)
├─> Namespace: production
├─> Services: 5+ replicas each
├─> Databases: Managed services with replication
├─> CDN: CloudFlare
├─> Monitoring: Prometheus + Grafana + PagerDuty
└─> Backup: Automated daily backups
```

---

## Monitoring & Observability

### Metrics (Prometheus)
- Request rate, latency, error rate per service
- Database connection pool usage
- Kafka consumer lag
- Redis cache hit rate
- Active WebSocket connections

### Logs (Winston)
- Structured JSON logs
- Log levels: error, warn, info, debug
- Correlation IDs for request tracing
- Centralized log aggregation

### Tracing (Jaeger)
- Distributed tracing across services
- Request flow visualization
- Performance bottleneck identification

### Dashboards (Grafana)
- Service health overview
- Business metrics (rides, revenue)
- Infrastructure metrics (CPU, memory, disk)
- Alert visualization

---

## Future Enhancements

1. **GraphQL API** - Alternative to REST for mobile apps
2. **gRPC** - Service-to-service communication
3. **Service Mesh** - Istio for advanced traffic management
4. **Machine Learning** - ETA prediction, demand forecasting
5. **Multi-Region** - Global deployment with data residency
6. **Blockchain** - Transparent pricing and dispute resolution

---

**Document Version:** 1.0
**Last Updated:** 2026-03-29
**Maintained By:** RideX Engineering Team
