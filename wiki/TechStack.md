---
title: Tech Stack
status: draft
last_updated: 2026-08-25
---

# Tech Stack

Decisions below are sourced from [[DecisionLog]]. All choices aim for MVP delivery + local-first development with no paid cloud services.

---

## Frontend (Mobile)

| Layer | Choice | Reasoning |
|-------|--------|-----------|
| Framework | **React Native + Expo SDK 51+** | Code reuse rider + driver apps; OTA updates |
| Language | TypeScript (strict) | Type safety across stack |
| Navigation | Expo Router (file-based) | First-party Expo routing |
| State | Zustand | Simple, fast, no boilerplate vs Redux |
| Server state | TanStack Query | Caching, optimistic updates |
| Form | React Hook Form + Zod | Shared validation with backend |
| Maps | `react-native-maps` (iOS) / MapLibre Native (Android) | Native render performance |
| Realtime | `socket.io-client` | Same protocol as backend |
| Image picker | `expo-image-picker` | Built-in, camera + gallery |
| Secure storage | `expo-secure-store` | Encrypted native keychain |
| Notifications | `expo-notifications` + FCM | Push delivery |
| i18n | `i18next` + `react-i18next` | Standard, RTL-aware |
| Testing | Jest + RNTL + Detox | Unit + E2E |

## Frontend (Web — Admin + Dispatcher)

| Layer | Choice | Reasoning |
|-------|--------|-----------|
| Framework | **Next.js 15 (App Router)** | SSR, API routes, RSC |
| UI | **Shadcn UI + Tailwind CSS** | Headless + customizable |
| State | Zustand + TanStack Query | Same as mobile |
| Maps | MapLibre GL JS | Open-source, no Mapbox dependency |
| Charts | Recharts | Open, composable |
| Forms | React Hook Form + Zod | Same as backend domain validation |
| Datagrid | TanStack Table | Headless, flexible |
| Realtime | `socket.io-client` | |
| Auth | NextAuth.js (custom provider) | Session + JWT bridge |

## Backend

| Layer | Choice | Reasoning |
|-------|--------|-----------|
| Runtime | **Node.js 22 LTS** | Modern features |
| Web framework | **Fastify 5** | Fast, schema-validated, plugin-based |
| Language | TypeScript (strict) | One language stack |
| ORM | **Prisma 6** | Type-safe queries, migrations |
| Validation | Zod | Shared schemas |
| Auth | **JWT (HS256) + Refresh Token** | Stateless, standard |
| Password hashing | **Argon2id** | OWASP-recommended |
| Realtime | **Socket.IO 4** | Auto-reconnect, rooms |
| Queue | **BullMQ** | Backed by Redis, retries, scheduling |
| Cache | Redis (also sub-pubsub) | |
| Logging | Pino + Pino-pretty | |
| Testing | Vitest + Supertest | |

## Databases & Storage

| Service | Choice | Purpose |
|---------|--------|---------|
| Primary DB | **PostgreSQL 16 + PostGIS** | Relational + geo queries |
| Cache / Sessions / Geo | Redis 7 | Hot data, RT location, queues |
| Object storage | **MinIO** (S3-compatible) | Driver docs, avatars, receipts |
| Search | Postgres FTS + Photon | Geo search |

## Maps & Geo

| Layer | Choice | Reasoning |
|-------|--------|-----------|
| Map tiles | OpenStreetMap raster / MapTiler (free tier) | Free, no Mapbox |
| Map renderer | **MapLibre GL** | Open-source fork of Mapbox GL |
| Routing | **OSRM** (primary, fast) | Self-hosted |
| Alt routing | Valhalla (fallback) | Different algorithms available |
| Geocoding | **Photon** (OSM-based) | Reverse + forward geocoding |
| Distance matrix | OSRM Table or custom | ETA calculations |

## Payments

| Phase | Provider | Notes |
|-------|----------|-------|
| MVP | **Cash + Wallet only** | No external provider needed |
| V1 | Stripe (cards) | Driver tips + wallet top-up |
| V2 | Regional providers (Mada, KNET, OXXO, etc.) | Per-market |

## Push Notifications

| Provider | Notes |
|----------|-------|
| **Firebase Cloud Messaging (FCM)** | Cross-platform push — free tier sufficient |
| (future) APNs direct | For regions where FCM blocked |

## CI/CD & DevOps

| Layer | Choice | Notes |
|-------|--------|-------|
| Version control | Git + GitHub | |
| Branching | Trunk-based with feature branches | |
| Conventional commits | `commitlint` | |
| CI | GitHub Actions | Free for public, reasonable for private |
| Container registry | GitHub Container Registry | Free |
| Container runtime | Docker + Docker Compose (dev) | |
| Production orchestrate | Self-hosted k3s or simple Docker swarm | |
| Logs | Loki + Grafana (self-hosted) | |
| Metrics | Prometheus + Grafana | |
| Tracing | OpenTelemetry | |
| APM | Grafana Tempo | |

## Authentication & Security

| Tool | Purpose |
|------|---------|
| `@fastify/jwt` | JWT sign/verify |
| `@fastify/cors` | Origin allowlist |
| `@fastify/helmet` | HTTP security headers |
| `@fastify/rate-limit` | Brute-force protection |
| `argon2` | Password hashing |
| Zod | Input validation |
| HTTPS (production) | Nginx reverse proxy / Caddy |

## Testing Tools

| Layer | Tool |
|-------|------|
| Unit | Vitest |
| API | Supertest |
| E2E (web) | Playwright |
| E2E (mobile) | Detox |
| Load | k6 |
| Contract | Pact |
| Lint | ESLint + Prettier |

## Email/SMS

| Provider | Notes |
|----------|-------|
| (Future) | Twilio / SendGrid — not needed in MVP |

## Why NOT We Chose Certain Alternatives

See [[DecisionLog]] for full context.

| Rejected | Reason |
|----------|--------|
| MongoDB | Relational data + transactions critical |
| Firebase Auth | Want local-first, no third-party auth |
| Mapbox | Costs at scale, OSM equivalent free |
| AWS/GCP/Azure | Vendor lock-in + cost; self-host |
| Hyperledger | Overkill for MVP ride-hailing |
| GraphQL | REST + Socket.IO simpler for this domain |

## Related

- [[Architecture]]
- [[DecisionLog]]
- [[CodingStandards]]
- [[Security]]
