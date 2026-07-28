---
status: draft
last_updated: 2026-07-28
title: Phased Roadmap
---

# Phased Roadmap

UberCole is delivered in three phases: **MVP → V1 → V2**. Each phase has clear exit criteria.

## Phase Overview

```mermaid
gantt
    title UberCole Roadmap
    dateFormat YYYY-MM-DD
    section MVP
    Auth & User onboarding          :m1, 2026-07-01, 30d
    Trip request & matching         :m2, after m1, 30d
    Pricing & cash payments         :m3, after m1, 30d
    Realtime location               :m4, after m2, 20d
    Ratings & basic admin          :m5, after m3, 20d
    section V1
    Cash reconciliation & fleet ops :v1a, after m5, 30d
    Wallet & promotions             :v1b, after v1a, 30d
    Surge pricing                   :v1c, after v1a, 20d
    Multi-city & fleet ops          :v1d, after v1c, 30d
    section V2
    In-app messaging               :v2a, after v1d, 30d
    Support ticketing               :v2b, after v2a, 30d
    Analytics suite                 :v2c, after v2d, 30d
    Offline mode                    :v2d, after v1d, 30d
```

## MVP (Q3 2026)

**Goal:** Demonstrate end-to-end happy-path trip flow in a single city with cash-on-delivery payments (no online/card gateway — Algeria market).

- [x] [[Architecture]] spec approved
- [x] [[Business Rules]] spec approved
- [x] [[Functional Requirements]] approved
- [x] Monorepo scaffolding (npm workspaces, TypeScript strict)
- [x] [[modules/Authentication]]: register, login, JWT refresh tokens
- [x] [[modules/Users]]: rider & driver profiles
- [x] [[modules/Vehicles]]: vehicle registration, document upload
- [x] [[modules/Maps]]: geocoding (Photon), routing (OSRM) — service layer + API endpoints
- [x] [[modules/Trips]]: request → match → drive → complete (full lifecycle)
- [x] [[modules/Matching]]: nearest-driver greedy matching (BullMQ worker)
- [x] [[modules/Pricing]]: time + distance fare, base fare, surge, night surcharge, booking fee
- [x] [[modules/Realtime]]: driver location streaming via Socket.IO
- [x] [[modules/Payments]]: cash-on-delivery + wallet (driver-collected cash, driver confirms receipt, 75/25 settlement)
- [x] [[modules/Ratings]]: 1-5 star post-trip rating
- [x] [[modules/Admin]]: admin dashboard (user lookup, trip lookup, live KPIs)
- [x] Docker Compose dev environment complete
- [x] CI pipeline with lint, test, build
- [x] [[modules/Promotions]]: promo codes, validation, locking (pulled forward from V1)
- [x] Frontend wiring: all 4 apps (admin-web, dispatcher-web, rider-mobile, driver-mobile) call real API

**Exit Criteria:** A rider can register, request a trip, be matched, complete their trip, pay cash-on-delivery (driver confirms receipt), and rate the driver — all locally via Docker Compose.

## V1 (Q4 2026)

**Goal:** Production-ready in a single real city with multi-payment methods.

- [x] [[modules/CashPayments]]: cash-on-delivery, driver confirmation, 75/25 settlement, ledger reconciliation (delivered with the MVP cash pivot — see ADR-0013)
- [x] [[modules/Wallet]]: prepaid wallet, cash top-up reconciliation (admin-confirmed), balance ledger, driver withdrawal
- [x] [[modules/Promotions]]: referral discounts, first-ride-free (base promo codes/validation/locking already delivered in MVP)
- [x] [[modules/Pricing]]: dynamic supply/demand surge multiplier (Redis GEO-based) + zone-based surge (admin polygons)
- [x] [[modules/Matching]]: multi-zone dispatch (5→10→20 km fallback), auto-assign retry (5-driver cascade) — batched matching deferred to V2
- [x] [[modules/Notifications]]: in-app + Socket.IO realtime + FCM/SMS/SES channel stubs (actual SDK delivery V2)
- [x] [[modules/Dispatcher]]: manual assign/reassign override, available-drivers search, fleet ops dashboard
- [x] [[modules/Admin]]: surge zone CRUD, user ban/unban, analytics KPI dashboard
- [x] [[modules/Analytics]]: comprehensive KPI dashboard (trips, revenue, ratings, payment/vehicle/status breakdowns, 24h/7d/30d ranges)
- [ ] Production deployment runbook documented

**Exit Criteria:** Live in 1 city with 1000+ trips/day, dispatch working across peak surge windows.

## V2 (Q1 2027)

**Goal:** Multi-city scale + enhanced customer experience.

- [ ] [[modules/Messaging]]: in-app rider-driver chat (Socket.IO-backed)
- [ ] [[modules/Support]]: support ticket lifecycle, CRM integration
- [ ] [[modules/Reviews]]: text reviews, moderation queue
- [ ] [[modules/OfflineSync]]: offline trip logging, optimistic queue
- [ ] [[modules/Maps]]: indoor navigation beta, route recalculation
- [ ] Multi-region deployment (Murakami blue/green)
- [ ] Federation: multi-operator platform
- [ ] Public API marketplace

**Exit Criteria:** Operational in 3+ cities with federation ready.

## Milestone Tracking

Milestones tracked in [`GitHub Projects`](https://github.com) board. Each milestone is a milestone object with:

- Owner
- Due date
- Linked wiki pages (`[[modules/X]]`)
- Exit criteria checklist

## Change Log

| Date | Change |
|---|---|
| 2026-07-11 | Initial roadmap creation |
| 2026-07-13 | MVP checklist — all items checked off. Promotions pulled forward from V1. Frontend wired. Maps service + API added. |
| 2026-07-28 | Cash-only pivot (ADR-0013): Stripe removed. MVP goal/exit criteria and gantt updated card→cash. V1 CashPayments + Wallet checked off (delivered with the cash pivot); Promotions V1 re-scoped to referral/first-ride-free. |

## Related

- [[Overview]]
- [[Vision]]
- [[Decision Log]]
