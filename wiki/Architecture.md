---
status: implemented
last_updated: 2026-08-25
title: System Architecture
---

# System Architecture

## High-Level Architecture

UberCole follows a **hexagonal (ports & adapters) architecture** within each service, organized using **Domain-Driven Design (DDD)** bounded contexts. Services communicate via REST (synchronous) and BullMQ/Socket.IO (asynchronous/realtime).

```mermaid
graph TB
    subgraph "Client Layer"
        RiderApp[Rider App<br/>RN/Expo]
        DriverApp[Driver App<br/>RN/Expo]
        AdminConsole[Admin Console<br/>Next.js]
    end

    subgraph "Edge"
        Gateway[API Gateway<br/>Fastify]
    end

    subgraph "Core Services (Node.js + Fastify)"
        AuthService[Auth Service]
        TripService[Trip Service]
        PricingService[Pricing Service]
        MatchingService[Matching Service]
        PaymentService[Payment Service]
        NotificationService[Notification Service]
        MapsService[Maps Service]
    end

    subgraph "Data Layer"
        Postgres[(PostgreSQL)]
        Redis[(Redis)]
        MinIO[(MinIO)]
    end

    subgraph "Realtime"
        SocketIO[Socket.IO + Redis Adapter]
    end

    subgraph "Maps Infra"
        Valhalla[Valhalla Routing]
        OSRM[OSRM Routing]
        PhotonDB[Photon Geocoder]
        OSM[OpenStreetMap Tiles]
    end

    RiderApp --> Gateway
    DriverApp --> Gateway
    AdminConsole --> Gateway
    Gateway --> AuthService
    Gateway --> TripService
    Gateway --> PricingService
    Gateway --> MatchingService
    Gateway --> PaymentService
    Gateway --> NotificationService
    Gateway --> MapsService

    AuthService --> Postgres
    TripService --> Postgres
    TripService --> Redis
    PricingService --> Redis
    MatchingService --> Redis
    PaymentService --> Postgres

    TripService --> SocketIO
    MatchingService --> SocketIO
    DriverApp --> SocketIO
    RiderApp --> SocketIO

    MapsService --> Valhalla
    MapsService --> OSRM
    MapsService --> PhotonDB
```

## Hexagonal Architecture Per Service

Each service internally follows hexagonal architecture:

```mermaid
graph LR
    subgraph "Hexagonal Service"
        A[API Adapter<br/>Fastify Routes] --> P[Ports/Use Cases]
        W[Webhook Adapter] --> P
        E[Event Adapter<br/>BullMQ Worker] --> P
        P --> D[Domain Models<br/>Entities, Value Objects]
        P --> Infra[Infrastructure Adapters<br/>Prisma, Redis, HTTP Clients]
    end
```

| Layer | Responsibility | Location |
|---|---|---|
| Primary Adapter (Driving) | HTTP routes, WebSocket handlers, job workers | `adapters/inbound/` |
| Application Core | Use cases, domain logic, ports | `core/` |
| Secondary Adapter (Driven) | Database, external APIs, messaging | `adapters/outbound/` |
| Domain | Entities, value objects, domain events | `core/domain/` |

## Monorepo Layout

```
ubercole/
├── apps/
│   ├── rider-app/          # React Native (Expo) — Rider
│   ├── driver-app/         # React Native (Expo) — Driver
│   └── admin-console/      # Next.js admin dashboard
├── services/
│   ├── auth-service/
│   ├── trip-service/
│   ├── pricing-service/
│   ├── matching-service/
│   ├── payment-service/
│   ├── notification-service/
│   ├── maps-service/
│   ├── wallet-service/
│   ├── promotion-service/
│   ├── rating-service/
│   ├── review-service/
│   ├── support-service/
│   └── dispatcher-service/
├── packages/
│   ├── shared/             # Shared domain types, Zod schemas
│   ├── config/            # ESLint, Prettier, TS config
│   ├── ui/                 # Shared React components
│   ├── database/           # Prisma schema, migrations, seed
│   └── maps/               # Map utilities, geocoding helpers
├── docker/
│   ├── docker-compose.yml
│   ├── docker-compose.dev.yml
│   └── infra/              # Valhalla, OSRM, Photon configs
├── wiki/
│   ├── index.md
│   ├── Overview.md
│   ├── ...
│   └── modules/
├── .github/
│   ├── workflows/
│   └── CODEOWNERS
├── turbo.json
├── package.json
└── pnpm-workspace.yaml
```

## Service Boundaries

| Service | Owns | Does NOT Own |
|---|---|---|
| Auth Service | JWT issuance, token refresh, password verification | User profile data |
| Trip Service | Trip lifecycle, state transitions, trip events | Pricing calculation |
| Pricing Service | Fare calculation, surge multipliers, promotions overlays | Trip state |
| Matching Service | Driver-rider pairing, dispatch, auto-assign retry | Trip creation |
| Payment Service | Cash confirmation, wallet charges, refunds, settlement (75/25 split) | External payment gateways (removed — cash-only model) |
| Notification Service | Push, SMS, email dispatch | Message content authoring |
| Maps Service | Geocoding, routing, ETA, tile proxy | Geospatial storage (uses PostgreSQL PostGIS) |
| Wallet Service | Rider/driver wallet balance, transaction history, driver earnings accumulation | External payment processing |
| Dispatcher Service | Manual dispatch override, fleet ops automation | Auto-matching (delegates to Matching Service) |

## Realtime Infrastructure

### Real-Time Driver Location Flow (2026-08-25)

Rider apps now receive driver location updates via Socket.IO in addition to 3-second HTTP polling. This provides sub-second location updates during active trips.

```mermaid
sequenceDiagram
    participant Driver as Driver App
    participant SocketIO as Socket.IO Server
    participant Redis as Redis GEO
    participant Rider as Rider App
    
    Driver->>SocketIO: driver:location {lat, lng, heading}
    SocketIO->>Redis: GEOADD drivers:locations
    SocketIO->>Rider: driver:location (via trip room)
    Note over Rider: Updates map marker in real-time
```

**Implementation:** `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx` connects to Socket.IO server and listens for `driver:location` and `trip:status` events, supplementing the polling mechanism.

### Trip Event Broadcasting

```mermaid
sequenceDiagram
    participant Rider as Rider App
    participant GW as API Gateway
    participant RT as Socket.IO Server
    participant Redis as Redis Adapter
    participant Driver as Driver App
    participant Trip as Trip Service

    Rider->>GW: Request trip (HTTP)
    GW->>Trip: Create trip
    Trip->>RT: Emit trip:requested
    RT->>Redis: Broadcast to driver room
    Redis->>Driver: trip:requested event
    Driver->>GW: Accept trip (HTTP)
    GW->>Trip: Update trip status
    Trip->>RT: Emit trip:accepted
    RT->>Rider: trip:accepted notification
    Driver->>RT: Emit driver:location (position)
    RT->>Rider: driver:location update (live)
```

### Socket.IO Disconnect Grace Period (2026-08-25)

Drivers are not immediately marked OFFLINE on socket disconnect. A 10-second grace period allows for transient network issues without affecting driver availability.

```mermaid
graph LR
    A[Driver Disconnects] --> B{Has Active Trip?}
    B -->|Yes| C[Keep ONLINE]
    B -->|No| D[Start 10s Grace Timer]
    D --> E{Reconnects within 10s?}
    E -->|Yes| F[Cancel Timer]
    E -->|No| G[Mark OFFLINE + Remove from Redis GEO]
```

**Implementation:** `apps/backend/src/realtime/socket.handlers.ts` — `GRACE_MS = 10_000`. Active trip statuses protected: `MATCHED`, `DRIVER_ARRIVING`, `ARRIVED`, `IN_PROGRESS`.

### Route Polyline Storage (2026-08-25)

Trip creation now fetches OSRM route geometry and stores it in the `routeEncoded` field. This is a best-effort operation — trip creation succeeds even if OSRM is unavailable.

```
POST /trips → getRoute(pickup, destination) → routeResult.geometry → routeEncoded field
```

**Implementation:** `apps/backend/src/routes/trip.routes.ts` lines 147-160. Geometry is fetched before trip creation and persisted atomically with the trip record.

### Socket.IO Redis Adapter

- **Single Redis pub/sub channel** for multi-node deployment.
- **Sticky sessions** not required — adapter handles cross-node delivery.
- **Room-based** scoping: `rider:{id}`, `driver:{id}`, `trip:{id}`, `zone:{id}`.

## Key Design Decisions

- **PostgreSQL as primary datastore** with PostGIS extension for geospatial queries (instead of a separate GeoDB).
- **Redis dual role**: pub/sub for Socket.IO adapter + BullMQ queue backend.
- **No GraphQL**: REST with OpenAPI spec generation. Trade-off: simplicity over client-side flexibility.
- **No microservices in MVP**: Services are logical boundaries deployed as a monolith initially. Split into containers at V1.
- **Cash-on-delivery payment model**: No external payment gateway (Stripe removed). Riders pay drivers in cash; driver confirms receipt in-app. Wallet payments deduct rider balance instantly.
- **Automated driver suspension**: Performance-based suspension system with escalation (temporary → permanent after 3 occurrences). Triggered by low ratings, unconfirmed payments, complaints, or high cancellation rates.
- **75/25 settlement split**: Driver earns 75% of fare; platform retains 25%. Settlement occurs on cash confirmation or instant wallet charge.
- See [[Decision Log]] for full ADR list.

## Related

- [[modules/Trips]] — Trip lifecycle
- [[modules/Realtime]] — Realtime infrastructure deep dive
- [[modules/Matching]] — Matching engine architecture
- [[modules/Communications]] — In-trip chat, voice calls, AI assist, SOS (P02)
- [[modules/LoyaltyTiers]] — Tiered privileges for riders & drivers (P04)
- [[modules/ServiceVerticals]] — Courier/food/grocery/roadside/fleet verticals
- [[MapsServiceProposal]] — Free maps replacement (ADR-0020)
- [[Scalability]] — Scaling strategy
- [[Deployment]] — Docker Compose and deployment
