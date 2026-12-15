# Technical Specification: On-Premises Ride-Hailing Platform

**Document Version:** 1.0.0  
**Date:** April 04, 2026  
**Architecture Classification:** Fully Local / On-Premises Monolith-to-Microservice Ready  
**Target Platforms:** Native Android (Kotlin), Linux Host Server  
**Deployment Constraint:** Zero Cloud Dependencies  
**Status:** Approved for Implementation  

---

## 1. Executive Summary & Architectural Constraints
This document serves as the definitive technical blueprint for a production-grade, Uber-like ride-hailing platform engineered for exclusive on-premises operation. The system delivers core ride-hailing functionality including real-time driver tracking, spatial matching, dynamic routing, trip lifecycle management, and cash settlement, while strictly adhering to the following architectural constraints:

| Constraint | Implementation Specification |
| :--- | :--- |
| **Deployment** | 100% on-premises or local network. No external cloud services. |
| **Client Platform** | Native Android utilizing Kotlin, Jetpack Compose, and MapLibre. |
| **Backend Runtime** | Kotlin-based modular monolith (Ktor framework recommended). |
| **Data Persistence** | PostgreSQL 15+ with PostGIS 3.4+ extension. |
| **Authentication** | Stateless JWT with bcrypt/Argon2 hashing. No OAuth or MFA. |

---

## 2. System Architecture

### 2.1 Component Topology
The architecture follows a hub-and-spoke model where the Backend Orchestrator manages state transitions and persists spatial data, while specialized service containers handle routing and real-time messaging.

```text
[Passenger Android App] <---> [Nginx Reverse Proxy] <---> [Rider/Driver WS]
           ^                         |                          ^
           |                         v                          |
[Driver Android App] <----> [API Gateway / Auth] <-----> [Trip Orchestrator]
                                     |                          |
                                     v                          v
                            [Valhalla Routing Engine] <---> [PostgreSQL/PostGIS]
```

### 2.2 Communication Paradigms
-   **Command/Query (REST):** Used for authentication, trip requests, and administrative tasks.
-   **State Updates (WebSockets):** Used for high-frequency location streaming (Drivers) and trip state synchronization (Riders).

---

## 3. Client Specification (Kotlin Android)

### 3.1 Technology Stack
-   **UI:** Jetpack Compose for declarative UI.
-   **Maps:** MapLibre SDK for Android (Open-source alternative to Google Maps).
-   **Networking:** Retrofit (REST) & OkHttp (WebSockets).
-   **DI:** Hilt or Koin.

### 3.2 Location & Background Execution
Drivers must support consistent location reporting via a **Foreground Service** to prevent OS-level process termination.
-   **Service:** `DriverLocationService`
-   **Update Interval:** 2-5 seconds (active trip), 10 seconds (idle).
-   **Accuracy:** `PRIORITY_HIGH_ACCURACY`.

---

## 4. Backend Specification

### 4.1 REST Endpoint Contract
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| POST | `/api/v1/auth/login` | Returns JWT and user role. |
| POST | `/api/v1/trips/request` | Passenger initiates a trip request. |
| GET | `/api/v1/drivers/nearby` | Returns a list of drivers within X radius. |
| PATCH | `/api/v1/trips/{id}/state` | Transition trip state (e.g., PICKUP -> DROPOFF). |

### 4.2 Trip State Machine
The core business logic is governed by a strict state machine to prevent race conditions during cash transactions:
`REQUESTED` -> `ASSIGNED` -> `EN_ROUTE_TO_PICKUP` -> `ARRIVED` -> `IN_PROGRESS` -> `COMPLETED` / `CANCELLED`.

---

## 5. Data Persistence (PostgreSQL/PostGIS)

### 5.1 Schema Definition
```sql
CREATE TABLE drivers (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    current_location GEOGRAPHY(POINT, 4326),
    status TEXT DEFAULT 'IDLE',
    last_updated TIMESTAMP WITH TIME ZONE
);

CREATE TABLE trips (
    id UUID PRIMARY KEY,
    rider_id UUID REFERENCES riders(id),
    driver_id UUID REFERENCES drivers(id),
    pickup_location GEOGRAPHY(POINT, 4326) NOT NULL,
    destination_location GEOGRAPHY(POINT, 4326) NOT NULL,
    fare_estimate NUMERIC(10, 2),
    state TEXT DEFAULT 'REQUESTED'
);
```

### 5.2 Spatial Query (Driver Proximity)
```sql
SELECT id, name, ST_Distance(current_location, ST_MakePoint(?, ?)::geography) as distance
FROM drivers
WHERE status = 'IDLE' 
AND ST_DWithin(current_location, ST_MakePoint(?, ?)::geography, 5000)
ORDER BY distance ASC
LIMIT 10;
```

---

## 6. Real-Time Communication Protocol

### 6.1 WebSocket Message Schema
Messages are exchanged as JSON with a type-discriminator.
```json
{
  "type": "LOCATION_UPDATE",
  "payload": {
    "lat": -1.2833,
    "lng": 36.8167,
    "bearing": 180.5,
    "speed": 12.5
  }
}
```

---

## 7. Infrastructure & Deployment

### 7.1 Docker Compose Specification
```yaml
services:
  database:
    image: postgis/postgis:15-3.4
    environment:
      POSTGRES_DB: ride_hailing
    volumes:
      - pgdata:/var/lib/postgresql/data

  backend:
    build: ./backend
    depends_on:
      - database
    environment:
      JWT_SECRET: ${JWT_SECRET}
      DB_URL: jdbc:postgresql://database:5432/ride_hailing

  valhalla:
    image: ghcr.io/gis-ops/docker-valhalla:latest
    volumes:
      - ./map_data:/custom_files
```

---

## 8. GSD, Voltagent & Specification-Driven Infrastructure

### 8.1 GSD (Goal-Driven Delivery Framework)
A pragmatic execution methodology prioritizing vertical slice delivery:
- Specification defined before code generation.
- End-to-end feature completion precedes horizontal scaling.
- Automated policy enforcement replaces manual code review overhead.

### 8.2 Voltagent (Autonomous Validation & Orchestration)
A local, AI-assisted agent layer that enforces engineering standards:
- Parses specs to generate server routes and client interfaces.
- Executes autonomous red-green-refactor cycles.
- Operates entirely offline using locally hosted LLMs.

### 8.3 Superpower Specs Infrastructure
A declarative infrastructure model where specifications (`api.yaml`, `ws.yaml`, `spatial.spec`) serve as the single source of truth of the system's state and security policies.

---

## 10. Geospatial Service Deep-Dive

### 10.1 Reverse Geocoding (Nominatim)
- **Service**: Self-hosted Nominatim (OSM-based).
- **Endpoint**: `GET /api/v1/geocoding/reverse?lat={lat}&lng={lng}`.
- **Cache Strategy**: Redis-based caching for frequent coordinate lookups (500m precision).

### 10.2 Vector Tiles (Martin)
- **Service**: Martin PostGIS Tile Server.
- **Consumption**: MapLibre vector layers for optimized local map rendering.

---

## 11. Security & Data Privacy

### 11.1 JWT Refresh Logic
- **Access Token**: Short-lived (15 mins).
- **Refresh Token**: Long-lived (7 days), stored securely in HttpOnly cookies (Web) or encrypted storage (Android).

### 11.2 API Rate Limiting
- **Mechanism**: Token Bucket algorithm (Ktor-specific) per User ID or IP.
- **Threshold**: 5 requests/sec for non-GPS updates, 1 request/sec for GPS updates.

---

## 12. Distributed Reliability

### 12.1 WebSocket Resilience
- **Retry Policy**: Exponential back-off with jitter for client reconnections.
- **Offline Sync**: Android local SQL caching for GPS payloads when network is unavailable.

### 12.2 Android WorkManager
- Synchronizing critical trip state updates and GPS logs if the app is in the background or killed.

---

## 13. Observability & Monitoring

### 13.1 Logging
- **Framework**: Logback with JSON layout.
- **Retention**: 7 days rotating local logs.

### 13.2 Metrics
- **Prometheus Endpoint**: `/metrics` available for backend throughput and trip success rates.

---

## 14. Business Logic Refinement

### 14.1 Matching Algorithm (Driver Picker)
- **Primary Criteria**: Spatial proximity (ST_DWithin).
- **Secondary Criteria**: Driver "availability score" (last seen, rating).
- **Concurrency**: Exclusive lock on `driver_id` during the 30-second assignment window.

### 14.2 Cancellation Flow
- **Rider Cancellation**: Allowed until `ARRIVED` state without penalty.
- **Driver Cancellation**: Penalty-based re-assignment logic.

---

## 15. Reference Appendix

### 15.1 Android Dependencies (build.gradle.kts)
```kotlin
dependencies {
    implementation("org.maplibre.gl:android-sdk:10.0.0")
    implementation("io.ktor:ktor-client-okhttp:$ktor_version")
    implementation("com.google.dagger:hilt-android:2.48")
    implementation("androidx.compose.ui:ui:$compose_version")
}
```

### 15.2 Nginx Configuration
```nginx
server {
    listen 80;
    location /api/ {
        proxy_pass http://backend:8080/;
    }
    location /ws/ {
        proxy_pass http://backend:8080/ws/;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
    }
}
```

---
**[DOCUMENT END]**
