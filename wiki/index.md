---
title: UberCole Wiki Index
last_updated: 2026-08-25
status: living
---

# UberCole Wiki — Source of Truth

> Documentation is the project's source of truth. No implementation without specification.

Welcome to the UberCole living engineering wiki. This is the canonical reference for the entire platform — every architectural, API, and implementation decision lives here.

## Quick Reference (Critical Docs)

**Start here when making code changes:**

| Document | Purpose | Last Updated |
|----------|---------|--------------|
| [[Architecture]] | System architecture, Socket.IO flows, state machines | 2026-08-25 |
| [[FunctionalRequirements]] | All functional capabilities by module | 2026-08-25 |
| [[ErrorHandling]] | Error codes, recovery strategies, user messages | 2026-08-25 |
| [[BusinessRules]] | Pricing, matching, suspension, payment rules | 2026-08-25 |
| [[IDE_REFERENCE_GUIDE]] | **Code file → wiki page mapping** | 2026-08-25 |

## Project Foundations

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[Overview]] | What UberCole is | 2026-07-13 |
| [[Vision]] | Product vision and competitive positioning | 2026-07-13 |
| [[Roadmap]] | Phased milestones | 2026-07-13 |
| [[CompetitiveFeatures]] | Competitor-driven expansion blueprint | 2026-07-13 |
| [[BusinessRules]] | Pricing, matching, cancellation rules | 2026-08-25 |

## Architecture & Standards

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[Architecture]] | System architecture, DDD, monorepo layout | 2026-08-25 |
| [[TechStack]] | Every tool and library | 2026-08-25 |
| [[CodingStandards]] | TypeScript, naming, error handling | 2026-07-11 |
| [[Security]] | JWT, Argon2, RBAC, OWASP | 2026-07-11 |
| [[APIStandards]] | REST, error format, OpenAPI | 2026-07-11 |
| [[GitWorkflow]] | Branching, commits, PR | 2026-07-11 |

## Operations

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[Deployment]] | Local + production deploy | 2026-08-25 |
| [[ReleaseProcess]] | Staging, canary, rollback | 2026-07-11 |
| [[Monitoring]] | Logs, metrics, alerts | 2026-07-11 |
| [[IncidentResponse]] | Sev levels, postmortem | 2026-07-11 |
| [[Scalability]] | Capacity, scaling triggers | 2026-07-11 |
| [[PerformanceTargets]] | Measurable goals | 2026-07-11 |
| [[NonFunctionalRequirements]] | NFR table | 2026-07-11 |

## Quality

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[TestingStrategy]] | Test pyramid, coverage, ADB mobile testing | 2026-08-25 |
| [[ErrorHandling]] | Error codes, recovery | 2026-08-25 |
| [[Accessibility]] | WCAG 2.1 AA | 2026-07-11 |
| [[Localization]] | i18n + RTL | 2026-07-11 |

## Decisions & Risk

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[DecisionLog]] | ADRs | 2026-08-25 |
| [[RiskRegister]] | Tracked risks | 2026-07-11 |
| [[Analytics]] | KPIs + events | 2026-07-11 |

## Community

| Document | Description | Last Updated |
|----------|-------------|--------------|
| [[Contributing]] | How to contribute | 2026-07-11 |
| [[FAQ]] | Common questions | 2026-07-11 |
| [[Glossary]] | Domain terms | 2026-07-11 |

## Modules

Each module is a self-contained subsystem. **Priority modules updated 2026-08-25:**

| # | Module | Wiki | Last Updated |
|---|--------|------|--------------|
| 1 | [[Authentication]] | Local email/phone + JWT | 2026-07-29 |
| 2 | [[Users]] | User-management CRUD/profile | 2026-07-29 |
| 3 | [[Drivers]] | Driver onboarding, online state, earnings | 2026-07-29 |
| 4 | [[Vehicles]] | Vehicle CRUD + verification | 2026-07-29 |
| 5 | **[[Trips]]** | **Trip lifecycle, state machine, route polyline** | **2026-08-25** |
| 6 | [[Pricing]] | Fare engine, surge zones | 2026-07-29 |
| 7 | **[[Matching]]** | **Trip-to-driver assignment, vehicle mismatch** | **2026-08-25** |
| 8 | **[[Realtime]]** | **Socket.IO events, grace period, live location** | **2026-08-25** |
| 9 | **[[Payments]]** | **Cash-on-delivery + wallet, suspension threshold** | **2026-08-25** |
| 10 | [[Wallet]] | Balances + transactions | 2026-07-29 |
| 11 | [[CashPayments]] | Cash collection flow | 2026-07-29 |
| 12 | [[Promotions]] | Discount codes | 2026-07-29 |
| 13 | [[Notifications]] | In-app + push (FCM) | 2026-07-29 |
| 14 | [[Messaging]] | In-trip rider/driver chat | 2026-07-29 |
| 15 | **[[Ratings]]** | **1-5 star reviews, auto-navigation** | **2026-08-25** |
| 16 | [[Reviews]] | Post-trip comments | 2026-07-29 |
| 17 | [[Support]] | Tickets + admin chat | 2026-07-29 |
| 18 | [[Dispatcher]] | Live fleet management | 2026-07-29 |
| 19 | [[Admin]] | Platform administration | 2026-07-29 |
| 20 | [[Analytics]] | KPIs + BI | 2026-07-11 |
| 21 | [[Maps]] | Map tiles + geocoding + routing | 2026-07-29 |
| 22 | [[OfflineSync]] | Offline behavior | 2026-07-29 |
| 23 | [[Negotiation]] | inDrive-style fare bargaining | 2026-07-29 |
| 24 | Cities | First-class City entity (ADR-0016) | 2026-07-29 |
| 25 | [[SharedRides]] | Algeria: collectif lines (ADR-0018) | 2026-07-29 |
| 26 | [[ServiceVerticals]] | Scooter, food, car services (ADR-0019) | 2026-07-29 |

## Recent Updates (2026-08-25)

**7 Critical Bug Fixes Implemented:**

1. **Auto-navigate to rating prompt** — `trip-tracking.tsx` auto-navigates to `trip-summary` 2.5s after completion
2. **Vehicle mismatch diagnostic** — `matching.worker.ts` distinguishes "no drivers nearby" from "wrong vehicle type"
3. **Suspension threshold raised** — `UNCONFIRMED_PAYMENT_SUSPENSION_THRESHOLD` changed from 5 → 15 in `payments.service.ts`
4. **Route polylines persisted** — `trip.routes.ts` now stores OSRM geometry in `routeEncoded` field during trip creation
5. **Real-time driver location** — `trip-tracking.tsx` uses Socket.IO for live location updates (not just 3s polling)
6. **Socket.IO reconnect grace** — `socket.handlers.ts` has 10-second grace period before marking driver OFFLINE
7. **Redis GEO consistency verified** — All flows audited and confirmed correct

See [[log]] for detailed changelog.

## Development Workflow

**Before making code changes:**
1. Consult [[IDE_REFERENCE_GUIDE]] for code file → wiki page mapping
2. Review relevant module spec in the Modules table above
3. Check [[ErrorHandling]] for error codes and recovery patterns
4. Verify [[BusinessRules]] for domain logic constraints

**After making code changes:**
1. Update this index if you added new pages
2. Update the relevant module spec
3. Add entry to [[log]] with timestamp
4. Update [[DecisionLog]] if you made architectural decisions

---

> **Rule:** If you change code, update the wiki. If you change the wiki, validate with code. They must agree.
