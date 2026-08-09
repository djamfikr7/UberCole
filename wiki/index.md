---
title: UberCole Wiki Index
last_updated: 2026-07-13
status: living
---

# UberCole Wiki — Source of Truth

> Documentation is the project's source of truth. No implementation without specification.

Welcome to the UberCole living engineering wiki. This is the canonical reference for the entire platform — every architectural, API, and implementation decision lives here.

## Project Foundations

- [[Overview]] — what UberCole is
- [[Vision]] — product vision and competitive positioning
- [[Roadmap]] — phased milestones
- [[CompetitiveFeatures]] — competitor-driven expansion blueprint (inDrive, Grab, Uber, BlaBlaCar)
- [[BusinessRules]] — pricing, matching, cancellation rules

## Architecture & Standards

- [[Architecture]] — system architecture, DDD, monorepo layout
- [[TechStack]] — every tool and library
- [[CodingStandards]] — TypeScript, naming, error handling
- [[Security]] — JWT, Argon2, RBAC, OWASP
- [[APIStandards]] — REST, error format, OpenAPI
- [[GitWorkflow]] — branching, commits, PR

## Operations

- [[Deployment]] — local + production deploy
- [[ReleaseProcess]] — staging, canary, rollback
- [[Monitoring]] — logs, metrics, alerts
- [[IncidentResponse]] — sev levels, postmortem
- [[Scalability]] — capacity, scaling triggers
- [[PerformanceTargets]] — measurable goals
- [[NonFunctionalRequirements]] — NFR table

## Quality

- [[TestingStrategy]] — test pyramid, coverage
- [[ErrorHandling]] — error codes, recovery
- [[Accessibility]] — WCAG 2.1 AA
- [[Localization]] — i18n + RTL

## Decisions & Risk

- [[DecisionLog]] — ADRs
- [[RiskRegister]] — tracked risks
- [[Analytics]] — KPIs + events

## Community

- [[Contributing]] — how to contribute
- [[FAQ]] — common questions
- [[Glossary]] — domain terms

## Modules

Each module is a self-contained subsystem.

| # | Module | Wiki |
|---|--------|------|
| 1 | [[Authentication]] | Local email/phone + JWT |
| 2 | [[Users]] | User-management CRUD/profile |
| 3 | [[Drivers]] | Driver onboarding, online state, earnings |
| 4 | [[Vehicles]] | Vehicle CRUD + verification |
| 5 | [[Trips]] | Trip lifecycle, state machine |
| 6 | [[Pricing]] | Fare engine, surge zones |
| 7 | [[Matching]] | Trip-to-driver assignment |
| 8 | [[Realtime]] | Socket.IO events + rooms |
| 9 | [[Payments]] | Cash-on-delivery + wallet + driver earning split (no external gateway) |
| 10 | [[Wallet]] | Balances + transactions |
| 11 | [[CashPayments]] | Cash collection flow |
| 12 | [[Promotions]] | Discount codes |
| 13 | [[Notifications]] | In-app + push (FCM) |
| 14 | [[Messaging]] | In-trip rider/driver chat |
| 15 | [[Ratings]] | 1-5 star reviews |
| 16 | [[Reviews]] | Post-trip comments |
| 17 | [[Support]] | Tickets + admin chat |
| 18 | [[Dispatcher]] | Live fleet management |
| 19 | [[Admin]] | Platform administration |
| 20 | [[Analytics]] | KPIs + BI |
| 21 | [[Maps]] | Map tiles + geocoding + routing |
| 22 | [[OfflineSync]] | Offline behavior |
| 23 | [[Negotiation]] | inDrive-style fare bargaining (offer → counter → pick → trip) |
| 24 | Cities | First-class City entity (ADR-0016): pricing/promotion/zone FKs + admin CRUD |
| 25 | [[SharedRides]] | Algeria: collectif lines, inter-wilaya shared rides, scheduled/gathering rides (ADR-0018) |
| 26 | [[ServiceVerticals]] | Scooter, food, car services, courier — cash-first DZD designs (ADR-0019) |

## Recent Updates

See [[Wiki Log|log]].

---

> **Rule:** If you change code, update the wiki. If you change the wiki, validate with code. They must agree.
