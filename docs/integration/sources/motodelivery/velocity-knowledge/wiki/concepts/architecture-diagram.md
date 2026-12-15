---
tags: [architecture, infrastructure, diagram, system-design]
sources: [docker-compose.yml, IMPLEMENTATION_STATUS.md, MotoBike Delivery App Bis.md]
created: 2026-05-02
updated: 2026-05-02
---

# Architecture Diagram

Text-based architecture diagram for the [[Velocity Platform]] showing the current deployed state vs blueprint specification.

## Current Architecture (As Deployed)

```
                    ┌─────────────────────────────────────────────┐
                    │              Kong API Gateway                │
                    │           (NOT DEPLOYED — dead config)       │
                    │     Config exists at infrastructure/kong/    │
                    └──────────────┬──────────────────────────────┘
                                   │
          ┌────────────────────────┼────────────────────────────────┐
          │                        │                                │
   ┌──────▼──────┐         ┌──────▼──────┐                  ┌──────▼──────┐
   │   Backend   │         │  Matching   │                  │    ML       │
   │  Node.js    │         │   Engine    │                  │  Services   │
   │  Express    │         │    Go       │                  │  Python     │
   │  Port 3000  │         │  Port 3001  │                  │  FastAPI    │
   │  (running)  │         │  (stopped)  │                  │ (stopped)   │
   └──────┬──────┘         └──────┬──────┘                  └──────┬──────┘
          │                       │                                │
   ┌──────▼──────┐         ┌──────▼──────┐                  ┌──────▼──────┐
   │ PostgreSQL  │         │   Redis     │                  │  ML Demand  │
   │ 16 + PostGIS│         │  7 Alpine   │                  │  Port 8000  │
   │  Port 5432  │         │  Port 6379  │                  │             │
   │  (running)  │         │  (running)  │                  │  ML Fraud   │
   └─────────────┘         └─────────────┘                  │  Port 8001  │
          │                                                 │             │
          │                                                 │  ML Recs    │
          │                                                 │  (no port)  │
          │                                                 └─────────────┘
          │
   ┌──────▼────────────────────────────────────────────────────────────────┐
   │                    Flutter Web Apps                                    │
   │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐             │
   │  │ Customer │  │  Driver  │  │ Merchant │  │  Admin   │             │
   │  │  :8082   │  │  :8083   │  │  :8084   │  │  :5173   │             │
   │  │ (Flutter)│  │ (Flutter)│  │ (Flutter)│  │ (React)  │             │
   │  └──────────┘  └──────────┘  └──────────┘  └──────────┘             │
   └──────────────────────────────────────────────────────────────────────┘
```

## Monitoring Stack (Partially Deployed)

```
   ┌──────────────────────────────────────────────────────────────┐
   │                    Monitoring Stack                            │
   │                                                                │
   │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐        │
   │  │  Prometheus   │  │   Grafana    │  │   Jaeger     │        │
   │  │  Port 9090    │  │  Port 3005   │  │  Port 16686  │        │
   │  │  (stopped)    │  │  (stopped)   │  │  (stopped)   │        │
   │  └──────────────┘  └──────────────┘  └──────────────┘        │
   │                                                                │
   │  Targets: postgres-exporter (❌), redis-exporter (❌),         │
   │           node-exporter (❌), backend (no /metrics)            │
   │                                                                │
   │  Loki: NOT DEPLOYED (Grafana datasource configured)            │
   └──────────────────────────────────────────────────────────────┘
```

## Blueprint Architecture (Reference)

```
                    ┌─────────────────────────────────────────────┐
                    │              Load Balancer (Nginx)           │
                    └──────────────┬──────────────────────────────┘
                                   │
          ┌────────────────────────┼────────────────────────────────┐
          │                        │                                │
   ┌──────▼──────┐         ┌──────▼──────┐                  ┌──────▼──────┐
   │   Backend   │         │  Matching   │                  │    ML       │
   │  Node.js    │◄───────►│   Engine    │                  │  Pipeline   │
   │  + Fastify  │         │    Go       │                  │  Kafka +    │
   │  Port 3000  │         │  Port 3001  │                  │  Flink +    │
   │             │         │             │                  │  Feast      │
   └──────┬──────┘         └──────┬──────┘                  └──────┬──────┘
          │                       │                                │
   ┌──────▼──────┐         ┌──────▼──────┐                        │
   │ PostgreSQL  │         │   Redis     │                        │
   │ 16 + PostGIS│         │  7 Cluster  │                        │
   │  (Primary)  │         │ (Pub/Sub +  │                        │
   │             │         │  BullMQ)    │                        │
   └─────────────┘         └─────────────┘                        │
          │                                                       │
   ┌──────▼──────────────────────────────────────────────────────▼──────┐
   │                    Flutter Apps (Offline-First)                     │
   │  ┌──────────┐  ┌──────────┐  ┌──────────┐                        │
   │  │ Customer │  │  Driver  │  │ Merchant │                        │
   │  │ (Flutter)│  │ (Flutter)│  │ (Flutter)│                        │
   │  │ SQLCipher│  │ SQLCipher│  │          │                        │
   │  └──────────┘  └──────────┘  └──────────┘                        │
   └────────────────────────────────────────────────────────────────────┘
          │
   ┌──────▼──────────────────────────────────────────────────────────┐
   │                    Self-Hosted OSM Stack                          │
   │  ┌──────────┐  ┌──────────┐  ┌──────────┐                      │
   │  │  OSRM    │  │Nominatim │  │TileServer│                      │
   │  │ Routing  │  │ Geocoding│  │   Tiles  │                      │
   │  └──────────┘  └──────────┘  └──────────┘                      │
   └──────────────────────────────────────────────────────────────────┘
```

## Data Flow: Order Lifecycle

```
Customer App                    Backend (3000)                  Matching Engine (3001)
    │                                │                                │
    │──── POST /orders ─────────────►│                                │
    │                                │──── calculateFees() ──────────►│
    │                                │──── INSERT order ─────────────►│
    │                                │──── UPDATE status=confirmed ──►│
    │                                │                                │
    │                                │──── POST /dispatch ───────────►│
    │                                │                                │──── find nearby drivers
    │                                │                                │──── score candidates
    │                                │◄─── dispatch result ──────────│
    │                                │                                │
    │◄─── 201 order created ────────│                                │
    │                                │                                │
Driver App                         Backend                          Redis
    │                                │                                │
    │◄─── WebSocket order:update ───│                                │
    │──── order:accept ─────────────►│                                │
    │                                │──── UPDATE deliverer_id ──────►│
    │                                │──── optimistic lock check ────►│
    │                                │                                │
    │──── location:update ──────────►│──── UPDATE location ──────────►│
    │                                │──── INSERT location_tracking ─►│
    │                                │──── GEOADD deliverers:online ─►│
    │                                │                                │
    │──── order:status=delivered ───►│                                │
    │                                │──── UPDATE payment_status ────►│
    │                                │──── logStateChange() ─────────►│
```

## Port Map

| Service | Port | Protocol | Status |
|---------|------|----------|--------|
| Backend API | 3000 | HTTP/WS | ✅ Running |
| Matching Engine | 3001 (exposed 3002) | HTTP | ⚠️ Stopped |
| ML Demand | 8000 | HTTP | ⚠️ Stopped |
| ML Fraud | 8001 | HTTP | ⚠️ Stopped |
| ML Recommendations | 8002 | HTTP | ❌ Not in compose |
| PostgreSQL | 5432 | TCP | ✅ Running |
| Redis | 6379 | TCP | ✅ Running |
| TileServer | 8080 | HTTP | ⚠️ Stopped |
| OSRM | 5000 | HTTP | ⚠️ Stopped |
| Nominatim | 8081 (internal 443) | HTTP | ⚠️ Stopped |
| Admin Dashboard | 5173 | HTTP | ✅ Running |
| Prometheus | 9090 | HTTP | ⚠️ Stopped |
| Grafana | 3005 | HTTP | ⚠️ Stopped |
| Jaeger UI | 16686 | HTTP | ⚠️ Stopped |
| Kong Gateway | 8000 | HTTP | ❌ Not deployed |
| Customer App | 8082 | HTTP | ⚠️ Not in compose |
| Driver App | 8083 | HTTP | ⚠️ Not in compose |
| Merchant App | 8084 | HTTP | ⚠️ Not in compose |
