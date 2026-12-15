---
tags: [backend, nodejs, express, api]
sources: [MotoBike Delivery App Bis.md, API_SPEC.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# Backend API

Node.js REST API server on port 3000, currently using Express (migrating to Fastify per blueprint).

## Stack
- **Runtime:** Node.js 20
- **Framework:** Express (→ Fastify per blueprint §3.2)
- **Auth:** JWT RS256 (RSA 2048-bit key pair) — already implemented, contrary to IMPLEMENTATION_STATUS.md
- **Validation:** Joi schemas
- **Real-time:** Socket.IO on same HTTP server (no Redis adapter — see below)
- **DB:** pg driver for PostgreSQL, ioredis for Redis

## Critical Finding: Socket.io No Redis Adapter (2026-04-30)

Socket.IO in `backend/src/realtime/socket.js` uses plain in-memory adapter with no Redis adapter. WebSocket events won't propagate across multiple backend instances. Horizontal scaling impossible for real-time. See [[Takeover Audit 2026-04-30]] finding #3.

## Routes (11 groups, 54 endpoints)

| Group | Path | Key Endpoints |
|---|---|---|
| [[Auth Service]] | `/api/v1/auth` | register, login, OTP, refresh, me |
| Users | `/api/v1/users` | get/update profile, KYC |
| [[Order Service]] | `/api/v1/orders` | create, list, get, status, assign, cancel, rate |
| Deliverers | `/api/v1/deliverers` | nearby, location, status, earnings, settlements |
| Merchants | `/api/v1/merchants` | list, details, analytics |
| Admin | `/api/v1/admin` | dashboard, settlements, audit-log, deliverers, suspend |
| Maps | `/api/v1/maps` | route (OSRM), geocode (Nominatim), reverse |
| [[Payment Service]] | `/api/v1/payments` | process, wallet, transactions, settlement-payout |
| [[Subscription Service]] | `/api/v1/subscriptions` | subscribe, current, cancel, plans, renew |
| [[Incentive Service]] | `/api/v1/incentives` | challenges, history, apply-voucher, referral, create |
| [[Fraud Service]] | `/api/v1/fraud` | score, my-score, security-event, communication-log |

## Services Implemented

- [[osmRouting Service]] — OSRM routing + Nominatim geocoding with haversine fallback
- [[Rating Service]] — multi-source ratings, penalty points, auto-suspension at 10 points
- [[Settlement Service]] — daily settlement engine with COD reconciliation
- [[Notification Service]] — push notifications stored in PostgreSQL
- [[Dispatch Service]] — deliverer scoring algorithm
