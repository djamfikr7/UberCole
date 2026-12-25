---
title: Decision Log
status: implemented
last_updated: 2026-07-25
---

# Decision Log

Architecture Decision Records (ADRs) capturing WHY we made each major decision.

---

## ADR Template

Each decision lives in `wiki/decisions/NNNN-<slug>.md`. Format:

```markdown
# ADR-NNNN: <Title>

## Status

Accepted | Superseded | Deprecated

Date: YYYY-MM-DD

## Context

What is the issue / problem we're seeing?

## Decision

What we're going to do.

## Consequences

What becomes easier, harder?

## Alternatives Considered

- Option A — pros / cons — why rejected
- Option B — pros / cons — why rejected

## References

Links
```

---

## ADR-0001: Monorepo with npm Workspaces

**Status:** Accepted (2026-01-01)

**Context:** Need to coordinate shared code between rider-mobile, driver-mobile, admin-web, dispatcher-web, backend.

**Decision:** Use npm workspaces monorepo with structured `apps/*` and `packages/*`.

**Consequences:** ✓ Single install + lockfile everywhere. ✗ No built-in build cache (relies on tsx watch).

**Alternatives:** Turborepo / Nx (over-engineered for current size), Lerna (slower, deprecated pattern), pnpm workspaces (chose simpler to start).

---

## ADR-0002: Fastify over Express

**Status:** Accepted (2026-01-01)

**Context:** Need a fast, schema-validated HTTP framework with plugin architecture.

**Decision:** Fastify 5.

**Consequences:** ✓ 2-3x faster than Express. ✗ Smaller ecosystem than Express.

**Alternatives:** Express (slower, unmaintained), NestJS (heavier, more opinions), Hono (exciting but newer).

---

## ADR-0003: Prisma for ORM

**Status:** Accepted (2026-01-01)

**Context:** Need type-safe DB queries with auto-generated types compatible with our strict TypeScript.

**Decision:** Prisma 6.

**Consequences:** ✓ Same language for DB. ✗ Adds build step + binary runtime.

**Alternatives:** Drizzle (newer, less typesafe-generated), TypeORM (heavier), raw pg + manual SQL.

---

## ADR-0004: Local Authentication (MVP)

**Status:** Accepted (2026-01-01)

**Context:** Per spec — MVP uses simple local email/phone + password. No OAuth in MVP.

**Decision:** Argon2id hashing + JWT access tokens (15 min) + refresh tokens (7 days) with rotation.

**Consequences:** ✓ No third-party auth dependency. ✗ Without OAuth providers growth — V2 adds social login.

**Alternatives:** Firebase Auth (third-party), Auth0 (paid), NextAuth (web-only).

---

## ADR-0005: OpenStreetMap + MapLibre (no Mapbox)

**Status:** Accepted (2026-01-01)

**Context:** Need map rendering + tiles + routing + geocoding without paid provider.

**Decision:** OSM tiles + MapLibre GL + OSRM (routing) + Photon (geocoding) + Valhalla (alt routing).

**Consequences:** ✓ Free, open-source, no API keys needed. ✗ Self-host tile server; OSRM only works with preprocessed data.

---

## ADR-0006: React Native + Expo

**Status:** Accepted (2026-01-01)

**Context:** Need to ship rider-mobile and driver-mobile from one codebase.

**Decision:** Expo SDK 51+ with managed workflow.

**Consequences:** ✓ OTA updates possible. ✗ Some native modules limited; we picked Expo to reduce startup.

**Alternatives:** Bare React Native (no OTA out of box), Flutter (no shared code with web), iOS/Android native (duplicated effort).

---

## ADR-0007: Cash + Wallet only (MVP payments)

**Status:** Superseded by ADR-0013 (2026-01-01)

**Context:** MVP needs payment method. Adding Stripe in MVP scope is non-trivial + adds external dep.

**Decision:** Cash + internal wallet. Defer Stripe to V1.

**Consequences:** ✓ No PCI compliance burden. ✗ Limited conversion for users without cash on hand.

**Superseded:** ADR-0013 permanently removes Stripe. The target market (Algeria) has no online/card payment infrastructure, so cash-on-delivery + internal wallet is the final model — Stripe is not deferred, it is dropped.

---

## ADR-0008: Single-region Postgres (MVP)

**Status:** Accepted (2026-01-01)

**Context:** Per NFR — start simple, scale later.

**Decision:** Single primary Postgres for MVP. Add streaming + replicas in V1.5.

**Consequences:** ✓ Simpler ops. ✗ Single point of failure for V1.

---

## ADR-0009: BullMQ + Redis for matching

**Status:** Accepted (2026-01-01)

**Context:** Real-time matching engine needs job orchestration.

**Decision:** BullMQ on Redis with worker autoscaling.

**Consequences:** ✓ Same Redis as cache + pub/sub. ✗ Requires Redis HA for queue durability.

**Alternatives:** Custom worker on Postgres (LISTEN/NOTIFY), Celery (Python), AWS SQS (managed but cloud).

---

## ADR-0010: Socket.IO (not raw WebSocket)

**Status:** Accepted (2026-01-01)

**Context:** Need bidirectional real-time push to thousands of mobile + web clients.

**Decision:** Socket.IO 4 with rooms + Redis adapter.

**Consequences:** ✓ Auto-reconnect + rooms + JSON messages. ✗ Slightly higher overhead than raw WS.

---

## ADR-0011: Conventional Commits + SemVer

**Status:** Accepted (2026-01-01)

**Context:** Need predictable release cadence.

**Decision:** Conventional commits enforced via commitlint. Versions automated via changesets or manual.

---

## ADR-0012: Strict TypeScript

**Status:** Accepted (2026-01-01)

**Context:** Same hang between mobile + web + backend; want compile-time safety.

**Decision:** `strict: true` + `noImplicitAny` + `noUncheckedIndexedAccess`.

**Consequences:** ✓ Catches entire classes of bugs at build time. ✗ Initial learning curve.

---

## ADR-0013: Remove Stripe — Cash-on-Delivery Only

**Status:** Accepted (2026-07-25)

**Context:** The MVP payment system initially included Stripe integration code (PaymentIntent, webhooks, card tokenization). This added external dependency, PCI compliance burden, and complexity without being needed for the target market where cash is the primary payment method.

**Decision:** Remove all Stripe integration code and implement a pure cash-on-delivery model with internal wallet as the only two payment methods. Drivers confirm cash receipt in-app; settlement (75/25 split) occurs atomically on confirmation.

**Consequences:** ✓ Zero external payment dependencies. ✓ No PCI scope. ✓ Simpler testing (no sandbox/webhook mocking). ✓ Faster development iteration. ✗ No card payments until V2. ✗ Requires driver discipline to confirm cash receipt.

**Alternatives:** Keep Stripe as optional (rejected: unused code adds maintenance burden), Mock Stripe in dev (rejected: false confidence in integration).

---

## ADR-0014: Automated Driver Suspension System

**Status:** Accepted (2026-07-25), **Updated** (2026-08-25)

**Context:** Need a mechanism to maintain service quality by automatically suspending drivers who exhibit poor performance (low ratings, unconfirmed payments, excessive complaints, high cancellation rates). Manual admin-only suspension is insufficient for scale.

**Decision:** Implement threshold-based automatic suspension with escalation: temporary (7 days) → permanent (after 3 temporary suspensions). Evaluation runs on every trip completion. Admin retains override capability (manual suspend/lift).

**Thresholds (updated 2026-08-25):**
- Rating below 3.0 (sustained over 10+ trips)
- **15+ unconfirmed cash payments** (raised from 5 to accommodate high-volume cash testing and production use)
- 10+ complaints in 30 days
- Cancellation rate > 40% (over 20+ trips)

**Consequences:** ✓ Proactive quality control without constant admin monitoring. ✓ Graduated escalation gives drivers opportunity to improve. ✓ Full audit trail via DriverSuspension model. ✓ Higher threshold (15 vs 5) reduces false positives during intensive testing. ✗ Risk of false positives at thresholds (mitigated by admin override). ✗ Requires careful threshold tuning.

**Alternatives:** Admin-only manual suspension (rejected: doesn't scale), ML-based scoring (rejected: over-engineered for MVP), Strike system without auto-suspension (rejected: too lenient).

---

## ADR-0015: Autonomous Multi-Agent E2E Testing Harness

**Status:** Accepted (2026-07-25)

**Context:** Need to validate end-to-end system behavior across multiple user roles (rider, driver, admin) interacting concurrently with the live backend. Traditional unit/integration tests don't capture cross-role interaction failures.

**Decision:** Build a self-contained E2E harness (`tests/e2e/run-e2e.ts`) using zero external dependencies (native `fetch`, `node:http`). Agents authenticate as real users and execute multi-step scenarios in parallel. Live SSE-powered HTML dashboard at port 9473 for real-time monitoring.

**Consequences:** ✓ Tests real API behavior end-to-end. ✓ Parallel scenario execution catches race conditions. ✓ Visual dashboard for non-developer stakeholders. ✓ No test framework dependency (runs anywhere with Node.js). ✗ Requires live backend (not suitable for CI without Docker). ✗ Test data accumulates in database.

**Alternatives:** Playwright E2E (browser-only, doesn't test API directly), Jest + Supertest (sequential, no live dashboard), k6 (load-focused, not scenario-focused).

---

## ADR-0016: First-Class City Model

**Status:** Accepted (2026-08-08)

**Context:** `cityId` is currently a loose, unvalidated string on `PricingRule` and `Promotion` — adequate for the single-city V1, but every expansion vertical (intercity rides, freight corridors, fleet parking zones, negotiable-pricing floors, per-market regulatory toggles like WAV requirements, currency/timezone localization) keys off a real city boundary. V2 exit criteria require 3+ cities. Without a first-class `City` entity there is no PostGIS boundary to query, no per-city currency/timezone, and no way to scope driver availability or feature flags per market. See [[CompetitiveFeatures]] §12.1.

**Decision:** Promote `cityId` from a loose string to a first-class `City` entity (id, name, countryCode, timezone, currency, `boundaryGeo` GeoJSON polygon, isActive) with:
- `PricingRule.cityId`, `Promotion.cityId`, `SurgeZone.cityId`, `ServicePricing.cityId`, `FleetVehicle.cityId`, `ParkingZone.cityId` as real foreign keys.
- `IntercityRoute` pairs (origin/destination city) with distance, toll, deadhead factor — the pricing basis for intercity.
- `DriverCityAssignment` join table (per-city ONLINE status) so multi-city driver operations are explicit.
- Per-city feature-flag overrides (City stores a `flags Json` map merged over the global flag defaults).
- Admin CRUD: `POST /admin/cities`, `POST /admin/intercity-routes`; city boundary edit.

**Consequences:** ✓ Enables intercity routes, per-city pricing/config, and market-level compliance toggles. ✓ Gives dispatcher/analytics a geospatial dimension (city polygon queries via PostGIS). ✗ Requires backfill migration of existing `cityId` string values into seeded City rows. ✗ New admin surface (city CRUD + boundary management).

**Alternatives:** Keep loose string cityId (rejected: no boundary geometry, no FK integrity, blocks intercity), separate geodatabase (rejected: PostGIS already provides everything), treat SurgeZone as the city boundary (rejected: conflates surge policy with city identity — a city may contain many surge zones and a zone may span city borders).

---

## ADR-0017: Service-Type Discriminator — Vertical Expansion Without a Job Refactor

**Status:** Accepted (2026-08-08)

**Context:** UberCole is ride-only today. The expansion blueprint ([[CompetitiveFeatures]]) adds delivery, freight, roadside/service jobs, and fleet rides — each with near-identical needs (matching, pricing, payment, wallet settlement, rating, notifications, analytics). Options ranged from a unified `Job` abstraction to copy-pasting the Trip pattern per vertical. The Trip state machine is battle-tested (state guards, cancellation rules, suspension hooks) and a broad refactor is high-risk; naive copy-paste guarantees drift across five parallel payment/settlement code paths.

**Decision:** Keep `Trip` as-is and grow vertically by discriminator + shared services, not shared tables:
- `Trip` gains `serviceType` (RIDE default; INTERCITY, DELIVERY, FREIGHT, ROADSIDE variants stay in sibling tables) and ride-relevant extension columns (`tripKind`, `scheduledAt`, `isCarpool`, `seatsRequested`, accessibility/cargo declarations, `businessTrip` fields).
- New sibling job tables: `ServiceJob` (§4), `Delivery` + `DeliveryStop` (§5), `FreightOrder` + `FreightBid` + `FreightStop` (§6), `FleetRide` (§7).
- **Share the services, not the tables:** generalize `payments.service.ts` settlement into `settleJob(payee, amount, split, jobType)` with a payee abstraction (driver / provider / merchant / courier) and per-type split config; extend `Rating.targetType` (USER | PROVIDER | MERCHANT); extend `WalletTransaction.type` per vertical; namespace `AnalyticsEvent.eventType` per vertical.
- Matching worker eligibility becomes `(serviceType, vehicleType, capability flags, driverPreferences)`; new verticals get thin BullMQ sibling workers (negotiation, freight, intercity, loan-repayment) rather than touching `matching.worker.ts`.
- Realtime rooms extend to `job:{id}`, `provider:{id}`, `merchant:{id}`, `zone:{id}` (negotiation broadcast).
- Every vertical ships behind its own feature flag ([[CompetitiveFeatures]] §12.3) per city.

**Consequences:** ✓ Low-risk, incremental path — the working Trip flow is never blocked by a refactor. ✓ One settlement/rating/notification code path per concern. ✓ Feature flags + per-city rollout keep risk contained. ✗ Some duplicated schema concepts (per-table status enums/lifecycles). ✗ Cross-vertical reporting needs union/aggregation queries across sibling tables.

**Alternatives:** Unified `Job`/`Order` model (rejected: high-risk rewrite of the proven Trip state machine for zero user-visible gain in the near term), separate service containers per vertical (rejected: premature split of the monolith — contradicts the "no microservices in MVP, split at scale" decision), copy-paste Trip per vertical (rejected: guaranteed logic drift across five payment/settlement paths).

---

## ADR-0018: Shared Rides — Seats as the Unit of Trade (Algeria)

**Status:** Accepted (2026-08-08)

**Context:** The Algerian market's dominant shared-mobility patterns are taxi-collectif (fixed intra-city lines, per-seat fares, depart-when-full) and inter-wilaya shared taxis, plus family-gathering group transport. A per-vehicle Trip model cannot express these: the unit of trade is the **seat**, rides gather multiple riders with per-seat pricing and per-rider cash settlement, and departures are often scheduled (recurring weekly/monthly rhythms). See [[modules/SharedRides]].

**Decision:** Add a SharedRides vertical as an ADR-0017 sibling: `SharedRoute` (registered collectif line or intercity corridor, permit-attested) → `RideTemplate` (driver's standing offer: seats, price/seat, frequency/days/time) → `SharedRide` (materialized departure with threshold semantics: SCHEDULED → PUBLISHED → FULL → DEPARTED → COMPLETED | CANCELLED) → `SeatBooking` (per-rider seats, CASH confirm or WALLET prepay) + `SharedRideStop`. Demand-first mode reuses the Negotiation offer/response pattern via `RiderSeatRequest`/`RiderSeatResponse`. BullMQ repeatable jobs materialize templates (T-24h schedule, T-12h open booking, T-2h departure-threshold check, T-0 readiness). Departure threshold: below `minSeatsToDepart` at T-2h → auto-cancel; gathering mode (whole-vehicle booking) bypasses the threshold. New vehicle classes VAN (7–9 seats) and MINIBUS (12–16 seats); `INTERCITY_PERMIT` document type gates intercity routes. Settlement per booked seat through the shared cash/wallet ledger (75/25 split, per-city configurable).

**Consequences:** ✓ Fits collectif/inter-wilaya reality with per-seat economics. ✓ Scheduled/gathering rides become first-class (recurring materialization). ✓ Cash-first per-rider confirmation reuses the existing ledger. ✗ New driver-app "shared ride mode" + rider ridesharing tab. ✗ Regulatory surface (permits) requires admin attestation workflow. ✗ Threshold cancellation risk needs driver education + demand-first fallback.

**Alternatives:** Per-seat as N independent Trips (rejected: fragments the ride — no shared departure/location/stop semantics, N× matching noise), reuse RidePosting/SeatBooking from blueprint §2 unchanged (rejected: no departure threshold, no recurrence, no gathering mode, no per-rider cash confirm), extend Trip with seat fields (rejected: pollutes the battle-tested state machine with diverging lifecycle).

---

## ADR-0019: Algeria Service Verticals — Adoption Order and Cash-First Rules

**Status:** Accepted (2026-08-08)

**Context:** Beyond rides, the Algeria market maps to four verticals: P2P moto/fleet scooters, food delivery (contested: Yassir/Temtem/FoodLabs), car services (roadside/towing/maintenance), and goods/courier (intra-city + intercity e-commerce COD). Generic designs exist in [[../../CompetitiveFeatures]] §4–§7; this ADR fixes the Algeria-specific decisions and adoption order. See [[modules/ServiceVerticals]].

**Decision:** Adopt the blueprint verticals in this order — (1) shared rides (ADR-0018), (2) intra-city document courier on BIKE with COD, (3) food delivery in one pilot city with merchant commission 10–20% and courier-collected COD (merchant payout credited on courier confirmation), (4) roadside/towing providers, (5) fleet scooters (wallet-only, per-minute DZD). Cross-cutting rules: all prices DZD via `City.currency`; every vertical defaults `paymentMethod=CASH` (ADR-0013 unchanged — no card gateways); all new supply actors onboard via the document-verification workflow with admin attestation; one feature flag per vertical; per-vertical AnalyticsEvent namespacing; each vertical ships per city behind its flag with admin dashboards before GA. Intercity parcels ride as ParcelSeats on intercity SharedRides (V3) — unifying courier with the shared-ride network.

**Consequences:** ✓ Cash-first fits the market and reuses the settlement ledger everywhere. ✓ Phased, flag-gated adoption keeps risk per city. ✓ Courier piggyback gives intercity logistics near-zero marginal cost. ✗ Food delivery is a heavy operational vertical (merchant onboarding, catalog, slots) — deferred to V3. ✗ Fleet scooters require ops (charging, QR hardware adapter) — last.

**Alternatives:** Food-first (rejected: contested market, heavy ops; shared rides and courier build the network first), all verticals at once (rejected: contradicts flag-gated per-city rollout), card/wallet-first payments (rejected: market is cash — wallet stays an upgrade path, no gateways per ADR-0013).

---

## ADR-0020: Free Maps Replacement — MapLibre + Valhalla with Navigation

**Status:** Accepted — **Phase A (rendering unification) COMPLETE 2026-08-11**; Phases B–D pending (see [[MapsServiceProposal]])

**Context:** Mobile rendering uses `react-native-maps`, which needs paid Google/Apple keys on native and cannot do turn-by-turn navigation or live animations; the web path already uses MapLibre GL with free OSM tiles. Routing is OSRM (local-first + public demo fallback); geocoding is Photon. Drivers today leave the app for external navigation apps; riders see static pins with no route progress.

**Decision:** Replace `react-native-maps` with **MapLibre GL Native + OpenFreeMap/self-hosted OSM vector tiles + Valhalla routing (OSRM kept as fallback) + MapLibre Navigation SDK** (turn-by-turn, animated camera/vehicle/route). Backend contract (`GET /maps/geocode`, `POST /maps/route`) stays stable and gains `instructions[]` (localized AR/EN/FR) + `provider` fields. Migration is phased and feature-flagged: A) rendering unification, B) Valhalla + instructions, C) navigation + animations (driver nav mode, rider camera-follow), D) self-hosted tiles + offline packs.

**Phase A status (2026-08-11):** the web surface is now a SINGLE shared implementation — `packages/ui/src/react-native-maps-web-stub.tsx` — aliased by both rider-mobile and driver-mobile metro configs on the `web` platform (MapLibre GL JS + OSM tiles, real interactive map with declarative Marker/Polyline/Callout children, region framing via cameraForBounds, marker recreation + cleanup guards). The duplicated per-app stubs were deleted. Verified: `expo export --platform web` bundles cleanly for both apps; all 6 map screens (home, request-ride, trip-tracking, trip-detail, trip-summary, active-trip) typecheck against the shared surface. **Rendering upgraded to OpenFreeMap VECTOR styles (2026-08-11):** Liberty (light) / Dark (dark mode, picked at map init) in the shared stub + dispatcher map — no API keys, labels + road casing, zoom-independent crispness; markers/polylines/tap-to-place verified on the vector style. Native MapLibre GL (Phase A native leg), Valhalla + instructions (B), navigation/animations (C) and self-hosted tiles/offline (D) remain.

**Consequences:** ✓ $0 license cost, no API keys, self-hostable on the existing Docker host. ✓ Same stack on iOS/Android/web kills the rendering split. ✓ Turn-by-turn + animations materially improve driver/rider UX (fewer external-app exits). ✓ OSRM/Photon fallbacks retained for resilience. ✗ Valhalla adds ~1–2 GB RAM; OSM coverage in small wilayas is thinner than commercial providers (mitigated by upstream OSM contributions and fallback chain).

**Alternatives:** Mapbox/Google (rejected: paid beyond free tier, vendor lock), Leaflet (web-only, weak navigation), keeping react-native-maps (rejected: paid keys, no nav, no animations).

---

## Lessons Learned

### Database Migration Discipline

- **Always run `prisma db push` or `prisma migrate dev` after schema changes** before testing. The E2E harness initially failed 4/6 scenarios because new columns (`completedTrips30d`, `unconfirmedPayments`, `DriverSuspension` table) didn't exist in the database.
- Prisma advisory locks can get stuck if the backend is running during migration. **Stop the backend before running migrations**, or use `prisma db push` which doesn't use advisory locks.
- After `prisma db push`, always run `npx prisma generate` to regenerate the client (though `db push` does this automatically).

### TypeScript Strict Mode (`exactOptionalPropertyTypes`)

- The project uses `exactOptionalPropertyTypes: true` which means `undefined` cannot be assigned to optional properties explicitly. Use conditional spreads (`...(value ? { key: value } : {})`) instead of `key: value | undefined`.
- When spreading `Partial<T>` into a full `T` object, cast with `as T` to satisfy the compiler.
- `Object is possibly 'undefined'` errors on indexed access require optional chaining (`?.`) with fallback (`?? ''`).

### E2E Harness Design Patterns

- Health check endpoint must match the actual route registration (`/health/live`, not `/health` or `/api/v1/health`).
- Use `Promise.allSettled` (not `Promise.all`) for parallel scenarios so one failure doesn't abort others.
- SSE (Server-Sent Events) is ideal for live dashboards — simpler than WebSocket for one-way data flow.
- `tsx` handles ESM TypeScript natively; `import.meta.url` errors from `tsc --noEmit` are false positives when using tsx runtime.
- Background processes with `nohup` + `tsx watch` fail with EBADF (stdin issue). Use `tsx` without `--watch` for background execution.

### Payment System Design

- Atomic transactions (`prisma.$transaction`) are essential for wallet operations to prevent partial updates.
- Idempotent payment creation (check existing payment before creating) prevents double-charges on retry.
- Late confirmation tracking (>24h) provides data for performance scoring without blocking the driver.
- The 75/25 split should use `Math.round(x * 100) / 100` for consistent 2-decimal precision.

---

## Decision Index

| ID | Title | Status |
|----|-------|--------|
| 0001 | npm workspaces monorepo | Accepted |
| 0002 | Fastify backend | Accepted |
| 0003 | Prisma ORM | Accepted |
| 0004 | Local auth MVP | Accepted |
| 0005 | OSM + MapLibre | Accepted |
| 0006 | React Native + Expo | Accepted |
| 0007 | Cash + Wallet only | Accepted |
| 0008 | Single-region Postgres | Accepted |
| 0009 | BullMQ + Redis matching | Accepted |
| 0010 | Socket.IO | Accepted |
| 0011 | Conventional commits | Accepted |
| 0012 | Strict TypeScript | Accepted |
| 0013 | Remove Stripe — Cash-on-Delivery | Accepted |
| 0014 | Automated Driver Suspension | Accepted |
| 0015 | Multi-Agent E2E Harness | Accepted |
| 0016 | First-Class City Model | Accepted |
| 0017 | Service-Type Discriminator — Vertical Expansion | Accepted |
| 0018 | Shared Rides — Seats as the Unit of Trade | Accepted |
| 0019 | Algeria Service Verticals — Cash-First Order | Accepted |
| 0020 | Free Maps Replacement — MapLibre + Valhalla | Proposed |
| 0021 | Surge cap 3.0x (BusinessRules wins over 2.5x dynamic note) | Accepted |
| 0022 | Matching radius 5/10/20 km fallback (wins over 5km-only note) | Accepted |
| 0023 | Trip-start via driver-entered PIN (wins over rider-tap/auto-90s note) | Accepted |
| 0024 | Negotiation: one response per driver, no round cap | Accepted |
| 0025 | Suspension: auto <3.0 (10+ trips) + 30-day <4.5 warning (wins over 4.5-min note) | Accepted |
| 0026 | Fleet rides wallet-only (wins over cash-default note) | Accepted |
| 0027 | Scheduled rides 1h–7d, 15-min lead, fare locked (Reserve-90d out of scope) | Accepted |
| 0028 | All money figures in DZD (wiki $ → DA cleanup) | Accepted |

## Related

- [[TechStack]]
- [[Architecture]]
- [[CodingStandards]]
