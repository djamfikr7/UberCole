---
status: draft
last_updated: 2026-07-11
title: UberCole — Project Overview
---

# UberCole — Project Overview

> UberCole is an enterprise-grade ride-hailing platform — a spec-first, documentation-driven Uber clone built entirely on open-source infrastructure.

## What Is UberCole?

UberCole is a multi-sided mobility platform connecting **riders** (passengers) with **drivers** (independent vehicle operators). The platform manages the full lifecycle of a trip: discovery, matching, dispatch, navigation, trip execution, payment, and post-trip feedback.

The project is **specification-first**: no implementation is written before the corresponding wiki specification is reviewed and approved. This wiki is the canonical source of truth.

## Platform Components

| Component | Role | Technology |
|---|---|---|
| Rider App | Passenger-facing mobile app | React Native (Expo) |
| Driver App | Driver-facing mobile app | React Native (Expo) |
| Admin Console | Operations dashboard | Next.js + Shadcn UI |
| API Gateway | Request routing, auth, rate limiting | Fastify + custom middleware |
| Core Services | Domain microservices (Trips, Pricing, Matching…) | Node.js + Fastify + TypeScript |
| Realtime Layer | Live position streaming, trip events | Socket.IO + Redis adapter |
| Maps & Geospatial | Geocoding, routing, ETA, tiles | OpenStreetMap + MapLibre + Valhalla + OSRM |
| Payments | Card processing, wallet, cash handling | Stripe (V1) + internal ledger |
| Persistent Storage | Transactional data, audit logs | PostgreSQL |
| Cache & Queue | Sessions, job queues, pub/sub | Redis + BullMQ |
| Object Storage | Documents, profile photos, media | MinIO |

## Key Principles

1. **Specification-first** — Every feature begins as a wiki page with requirements, business rules, and architecture.
2. **Open-source only** — No proprietary infrastructure in MVP. All services run locally via Docker Compose.
3. **Strict typing** — TypeScript `strict: true` across the monorepo. Runtime validation via Zod schemas.
4. **Observable by default** — Every service emits structured logs, metrics, and distributed traces from day one.
5. **Design for failure** — Idempotent APIs, retryable jobs, graceful degradation, offline-first mobile.

## Target Users

- **Riders**: Individuals requesting on-demand transportation via a mobile app.
- **Drivers**: Vehicle owners earning income by accepting trip requests.
- **Operations/Support**: Internal staff managing disputes, refunds, driver approval, surge zones.

## Document Navigator

- [[Architecture]] — System design deep dive
- [[Vision]] — Product vision and competitive positioning
- [[Roadmap]] — Phased delivery plan
- [[Business Rules]] — Core domain logic
- [[Functional Requirements]] — Detailed functional spec
- [[Non Functional Requirements]] — Performance, scale, security targets
- [[Tech Stack]] — Complete technology inventory

## Version History

| Date | Version | Change |
|---|---|---|
| 2026-07-11 | 0.1.0 | Initial wiki creation |

---
*See [[index]] for the complete wiki index.*
