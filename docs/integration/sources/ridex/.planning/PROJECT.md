# RideX Platform

## Project Overview

**Type:** Ride-hailing Platform (Uber Clone)
**Status:** In Development
**Started:** 2024

RideX is a full-featured ride-hailing platform with three mobile apps (Rider, Driver, Admin) built with React Native and a microservices backend with event-driven architecture.

## Core Requirements

### Technical Requirements
- **UI Theme**: Neomorphic gradient modern black theme with 3D animated shadowed buttons
- **Maps**: OpenStreetMap with OpenRouteService for routing, Nominatim for geocoding
- **Development**: Local PostgreSQL, MongoDB, Redis, MinIO, Kafka
- **Production**: Cloud-based services (migration path defined)

### Architecture
- Microservices with Event-Driven Architecture (Apache Kafka)
- React Native mobile apps (iOS + Android)
- Node.js/Express backend services
- Kong API Gateway

### Services (16 microservices)
1. API Gateway (8000)
2. Auth Service (8001)
3. User Service (8002)
4. Ride Service (8003)
5. Driver Service (8004)
6. Location Service (8005)
7. Matching Service (8006)
8. Payment Service (8007)
9. Notification Service (8008)
10. Chat Service (8009)
11. Map/Routing Service (8010)
12. Surge/Pricing Service (8011)
13. Analytics Service (8012)
14. Admin Service (8013)
15. Scheduler Service (8014)
16. Safety Service (8015)

## Design System

- Primary Background: #0A0A0A (Deep Black)
- Secondary Background: #1A1A1A (Soft Black)
- Primary Accent (Rider): #2563EB (Blue)
- Primary Accent (Driver): #059669 (Green)
- Primary Accent (Admin): #DC2626 (Red)
- Button Style: 3D neomorphic with animated shadows

## Goals

### MVP Goals
- [ ] Complete all backend services
- [ ] Complete Rider mobile app
- [ ] Complete Driver mobile app
- [ ] Implement payment processing
- [ ] Deploy to staging environment

### Long-term Goals
- [ ] Admin mobile app and web panel
- [ ] Advanced analytics dashboard
- [ ] Multi-city support
- [ ] Cloud migration
- [ ] Production deployment

## Constraints

- Open-source mapping (no Google Maps)
- Mobile-first design
- Offline-capable apps
- GDPR compliance required

## Success Metrics

- Ride booking completion rate > 95%
- Driver matching time < 30 seconds
- App crash rate < 0.1%
- Payment success rate > 99%

## Reference

- PRD: RideX-Platform-PRD-v1.0.docx
- Cloud Migration: docs/CLOUD_MIGRATION.md
