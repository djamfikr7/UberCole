# Architecture

**Generated:** 2026-03-25
**Focus:** Architecture

## Overview

RideX implements an event-driven microservices architecture with 16 independent services communicating via REST APIs, WebSockets, and Apache Kafka events.

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Mobile Apps                               │
│    Rider App    │    Driver App    │    Admin App               │
└────────┬────────┴────────┬─────────┴────────┬───────────────────┘
         │                 │                  │
         ▼                 ▼                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API Gateway (8000)                          │
│         Rate Limiting │ JWT Validation │ Request Routing         │
└────────┬────────────────────────────────────┬───────────────────┘
         │                                      │
         ▼                                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Microservices Layer                           │
├─────────────┬─────────────┬─────────────┬───────────────────────┤
│ Auth (8001) │ User (8002) │ Ride (8003) │ Driver (8004)         │
├─────────────┼─────────────┼─────────────┼───────────────────────┤
│ Location    │ Matching    │ Payment     │ Notification (8008)   │
│ (8005)      │ (8006)      │ (8007)      │                       │
├─────────────┼─────────────┼─────────────┼───────────────────────┤
│ Chat (8009) │ Map (8010)  │ Surge (8011)│ Analytics (8012)      │
├─────────────┼─────────────┼─────────────┼───────────────────────┤
│ Admin (8013)│ Scheduler   │ Safety      │                       │
│             │ (8014)      │ (8015)      │                       │
└─────────────┴─────────────┴─────────────┴───────────────────────┘
         │                 │                  │
         ▼                 ▼                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Event Bus (Apache Kafka)                      │
│                  25+ Topics for Async Communication              │
└─────────────────────────────────────────────────────────────────┘
         │                 │                  │
         ▼                 ▼                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Data Layer                                  │
├─────────────┬─────────────┬─────────────┬───────────────────────┤
│ PostgreSQL  │ MongoDB     │ Redis       │ InfluxDB              │
│ (Primary)   │ (Documents) │ (Cache)     │ (Time Series)         │
└─────────────┴─────────────┴─────────────┴───────────────────────┘
```

## Communication Patterns

### 1. REST API (Synchronous)
- Client-to-service communication via API Gateway
- Service-to-service for immediate queries
- Standard HTTP with JSON payloads

### 2. WebSocket (Real-time)
- Location service handles driver position updates
- Ride status streaming to rider/driver apps
- Chat messaging between rider and driver

### 3. Kafka Events (Asynchronous)
- Domain events for eventual consistency
- Cross-service communication without coupling
- Event sourcing for audit trails

## Core Event Flows

### Ride Request Flow
```
Rider App → API Gateway → Ride Service
    → Kafka: ride.trip.requested
    → Matching Service (consumes)
    → Kafka: driver.match.found
    → Driver App (notified)
    → Kafka: ride.trip.accepted
    → Ride Service (updates)
    → Location Service (tracks)
```

### Payment Flow
```
Ride Complete → Kafka: ride.trip.completed
    → Payment Service (creates payment)
    → Kafka: payment.processed
    → Notification Service (sends receipt)
    → Analytics Service (records metrics)
```

## Database Strategy

### PostgreSQL (Primary)
- Users, authentication, roles
- Rides, drivers, vehicles
- Payments, payouts
- Strong consistency required

### MongoDB (Documents)
- Chat messages
- Driver location history
- Analytics events
- Flexible schema, high volume

### Redis (Cache)
- Session tokens
- Driver online status
- Real-time location cache
- Rate limiting counters

### InfluxDB (Time Series)
- Performance metrics
- Demand analytics
- Surge calculation data

## Service Boundaries

| Service | Responsibility | Database |
|---------|---------------|----------|
| Auth | Authentication, JWT, OTP | PostgreSQL |
| User | Profile management | PostgreSQL |
| Ride | Ride lifecycle | PostgreSQL |
| Driver | Driver onboarding, status | PostgreSQL + MongoDB |
| Location | GPS tracking, proximity | Redis + MongoDB |
| Matching | Driver-rider matching | Redis |
| Payment | Stripe integration | PostgreSQL |
| Notification | Push, SMS, Email | MongoDB |
| Chat | In-trip messaging | MongoDB |
| Map | Routing, geocoding | External API |
| Surge | Dynamic pricing | PostgreSQL + InfluxDB |
| Analytics | Business metrics | InfluxDB |
| Admin | Platform management | PostgreSQL |
| Scheduler | Scheduled rides | PostgreSQL |
| Safety | SOS, emergency | MongoDB |

## Gaps & Recommendations

### Architecture Gaps
1. **API Gateway not implemented** - Only configuration exists
2. **No circuit breakers** - Services lack resilience patterns
3. **No service discovery** - Hardcoded service URLs

### Recommendations
1. Implement Kong API Gateway with proper plugins
2. Add circuit breaker pattern (Opossum or similar)
3. Consider Consul or Kubernetes service discovery
4. Implement sagas for distributed transactions
5. Add API versioning strategy
