# UberCole — Project Memory

> Enterprise-grade Uber Clone platform. Local-first, no paid cloud services.
> Spec-first, documentation-driven development.

## Overview

UberCole is a full-stack ride-hailing platform inspired by Uber, built entirely
on local-first infrastructure and open-source components. The project follows a
spec-first, documentation-driven approach — all components are defined by
specifications and wiki documentation before implementation.

## Architecture Summary

### Apps
| App | Platform | Description |
|-----|----------|-------------|
| `apps/rider-mobile` | React Native (Expo) | Rider-facing mobile app |
| `apps/driver-mobile` | React Native (Expo) | Driver-facing mobile app |
| `apps/admin-web` | Next.js | Admin dashboard (internal operations) |
| `apps/dispatcher-web` | Next.js | Dispatcher console (ride dispatch) |
| `apps/backend` | Node.js + Fastify | API server, Socket.IO, job queues |

### Packages
| Package | Description |
|---------|-------------|
| `packages/ui` | Shared React / React Native UI components |
| `packages/shared` | Shared utilities, constants, helpers |
| `packages/types` | Shared TypeScript types and interfaces |
| `packages/api` | Typed HTTP + WebSocket API client |
| `packages/utils` | General-purpose utility functions |

### Infrastructure
| Service | Purpose |
|---------|---------|
| PostgreSQL | Primary database (via Prisma ORM) |
| Redis | Cache + BullMQ job queues |
| MinIO | S3-compatible object storage |
| OSRM | Routing engine |
| Valhalla | Routing / ETA engine |
| Photon | Geocoding / search |

## Tech Stack

- **Frontend Mobile:** React Native (Expo)
- **Frontend Web:** Next.js (Admin + Dispatcher)
- **Backend:** Node.js, Fastify, TypeScript
- **ORM:** Prisma
- **Database:** PostgreSQL
- **Cache / Queues:** Redis, BullMQ
- **Realtime:** Socket.IO
- **Maps:** OpenStreetMap, MapLibre
- **Routing:** Valhalla, OSRM
- **Geocoding:** Photon
- **Storage:** MinIO
- **Auth:** JWT + email/password (MVP — no OAuth)
- **Monorepo:** npm workspaces
- **Infra:** Docker Compose (local-first)

## Monorepo Structure

```
/UberCole 03
  /apps
    /rider-mobile
    /driver-mobile
    /admin-web
    /dispatcher-web
    /backend
  /packages
    /ui
    /shared
    /types
    /api
    /utils
  /config
  /scripts
  /infrastructure
  /wiki
    /modules
  /tests
  /design
    /wireframes
    /mockups
    /components
    /flows
    /assets
```

## Key Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev (per-app workspace commands) — placeholder |
| `npm run build` | Build all workspaces — placeholder |
| `npm run lint` | Lint all TypeScript files |
| `npm run typecheck` | Type-check all TypeScript files |
| `npm run test` | Run unit tests (per-workspace) — placeholder |
| `npm run test:e2e` | E2E tests — not yet configured |
| `npm run db:migrate` | Run Prisma migrations (from apps/backend) — placeholder |
| `npm run db:seed` | Seed the database (from apps/backend) — placeholder |
| `npm run docker:up` | Start all infrastructure via Docker Compose |
| `npm run docker:down` | Stop all Docker Compose services |

## Environment

Copy `.env.example` to `.env` and fill in values. See `.env.example` for all
required variables (DATABASE_URL, REDIS_URL, MINIO_*, JWT_*, routing service URLs).

## Path Aliases

TypeScript path aliases map `@ubercole/*` to package sources:

- `@ubercole/shared` → `packages/shared/src`
- `@ubercole/types` → `packages/types/src`
- `@ubercole/api` → `packages/api/src`
- `@ubercole/ui` → `packages/ui/src`
- `@ubercole/utils` → `packages/utils/src`

## Development Principles

1. **Spec-first:** Define behavior in wiki specs before coding.
2. **Local-first:** Everything runs locally via Docker Compose — no paid cloud.
3. **Strict TypeScript:** All `strict` flags enabled, `noUncheckedIndexedAccess`, etc.
4. **No circular deps:** Workspace deps flow in one direction (apps → packages).
5. **Documentation-driven:** Every module has wiki documentation before implementation.
