---
status: draft
last_updated: 2026-07-11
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
    Pricing & card payments         :m3, after m1, 30d
    Realtime location               :m4, after m2, 20d
    Ratings & basic admin          :m5, after m3, 20d
    section V1
    Cash payments                  :v1a, after m5, 30d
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

**Goal:** Demonstrate end-to-end happy-path trip flow in a single city with card payments.

- [x] [[Architecture]] spec approved
- [x] [[Business Rules]] spec approved
- [x] [[Functional Requirements]] approved
- [ ] Monorepo scaffolding (pnpm workspaces, Turborepo)
- [ ] [[modules/Authentication]]: register, login, JWT refresh tokens
- [ ] [[modules/Users]]: rider & driver profiles, KYC document upload
- [ ] [[modules/Vehicles]]: vehicle registration, document upload
- [ ] [[modules/Maps]]: geocoding (Photon), routing (Valhalla), tiles (MapLibre + OSM)
- [ ] [[modules/Trips]]: request → match → drive → complete
- [ ] [[modules/Matching]]: nearest-driver greedy matching
- [ ] [[modules/Pricing]]: time + distance fare, base fare
- [ ] [[modules/Realtime]]: driver location streaming via Socket.IO
- [ ] [[modules/Payments]]: card charge via Stripe
- [ ] [[modules/Ratings]]: 1-5 star post-trip rating
- [ ] [[modules/Admin]]: basic admin dashboard (user lookup, trip lookup)
- [ ] Docker Compose dev environment complete
- [ ] CI pipeline with lint, test, build

**Exit Criteria:** A rider can register, request a trip, be matched, complete their trip, pay with a card, and rate the driver — all locally via Docker Compose.

## V1 (Q4 2026)

**Goal:** Production-ready in a single real city with multi-payment methods.

- [ ] [[modules/CashPayments]]: driver-collected cash, ledger reconciliation
- [ ] [[modules/Wallet]]: prepaid wallet, automatic top-up, balance ledger
- [ ] [[modules/Promotions]]: promo codes, referral discounts, first-ride-free
- [ ] [[modules/Pricing]]: surge pricing with supply/demand multiplier
- [ ] [[modules/Matching]]: multi-zone dispatch, auto-assign retry, batched matching
- [ ] [[modules/Notifications]]: push (FCM), SMS (Twilio), email (SES)
- [ ] [[modules/Dispatcher]]: manual dispatch override, fleet ops view
- [ ] [[modules/Admin]]: surge zone editor, fare policy manager, user ban
- [ ] [[modules/Analytics]]: dashboards for trips, GMV, completion rate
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

## Related

- [[Overview]]
- [[Vision]]
- [[Decision Log]]
