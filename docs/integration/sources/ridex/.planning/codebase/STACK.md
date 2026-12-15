# Stack

**Generated:** 2026-03-25
**Focus:** Tech Stack

## Overview

RideX is a full-featured ride-hailing platform built with a modern microservices architecture. The stack emphasizes local development with a clear migration path to cloud services.

## Runtime & Languages

| Component | Technology | Version |
|-----------|------------|---------|
| Runtime | Node.js | 20.x |
| Language | TypeScript | 5.3.x |
| Package Manager | npm | 10.2.0 |
| Build System | Turborepo | 2.0.0 |

## Backend Stack

### Framework & Libraries
- **Express.js** 4.18.x - REST API framework
- **Socket.IO** 4.7.x - Real-time bidirectional communication
- **Prisma** - ORM for PostgreSQL
- **KafkaJS** - Apache Kafka client

### Databases
| Database | Purpose | Port |
|----------|---------|------|
| PostgreSQL 16 | Primary SQL database (users, rides, payments) | 5432 |
| MongoDB 7 | Document store (chat, analytics, locations) | 27017 |
| Redis 7 | Cache, sessions, real-time data | 6379 |
| InfluxDB 2.7 | Time-series metrics | 8086 |

### Message Queue
- **Apache Kafka** 7.5.0 - Event-driven architecture
- **Zookeeper** - Kafka coordination

### Object Storage
- **MinIO** - S3-compatible local storage for documents, photos

## Mobile Stack

### Framework
- **React Native** 0.73.2 with **Expo** 50.x
- **Redux Toolkit** 2.0.x - State management
- **React Navigation** 6.x - Navigation

### UI Components
- **React Native Paper** 5.x - Material Design
- **React Native Maps** 1.10.x - Map integration
- **react-native-reanimated** 3.6.x - Animations
- Custom neomorphic design system

### Device Integration
- **expo-location** - GPS positioning
- **expo-camera** - Photo capture
- **expo-image-picker** - Document upload

## Maps & Location

| Service | Purpose |
|---------|---------|
| OpenStreetMap | Map tiles |
| OpenRouteService | Routing, distance, ETA |
| Nominatim | Geocoding, reverse geocoding |

## Monitoring & Observability

| Tool | Purpose | Port |
|------|---------|------|
| Prometheus | Metrics collection | 9090 |
| Grafana | Visualization dashboards | 3000 |
| Jaeger | Distributed tracing | 16686 |
| Kafka UI | Kafka management | 9000 |
| Redis Insight | Redis GUI | 5540 |

## External Integrations (Mocked for Dev)

| Service | Purpose |
|---------|---------|
| Twilio | SMS, voice calls |
| Firebase Cloud Messaging | Push notifications |
| Stripe | Payment processing |
| SendGrid | Email delivery |
| Google OAuth | Social login |

## Gaps & Recommendations

### Critical Gaps
1. **No production API keys** - All external services use mock keys
2. **No PostGIS extension** - Required for geospatial queries
3. **Missing production database migrations** - Only schema defined

### Recommendations
1. Add PostGIS to PostgreSQL for native geo queries
2. Set up proper secrets management (Vault, AWS Secrets Manager)
3. Configure rate limiting at infrastructure level
4. Add OpenTelemetry for unified observability
