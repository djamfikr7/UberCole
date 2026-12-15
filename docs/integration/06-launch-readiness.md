# Launch readiness - three gates

**Status date:** 2026-12-15
**What this page is:** a plain-language checklist for deciding when UberCole is ready to launch. It has three gates, in order. A gate is not a date or a feeling; it is a list of things that must be true before the next group of people is allowed to use the product.

**Who it is for:** the owner and anyone who has to answer "can we launch yet?"

**Companions:** `docs/integration/02-consolidated-blueprint.md` (the product plan), `docs/integration/03-implementation-backlog.md` (the work list), `docs/integration/05-dependency-triage.md` (security advisories), `wiki/log.md` (change history), `wiki/Deployment.md`, `wiki/ReleaseProcess.md`, `infrastructure/docker-compose.prod.yml`.

---

## How to read this page

A status is about **evidence**, not effort. "Partial" is not a failure; it means "works, but not proven recently or not complete".

| Status | Meaning |
|---|---|
| **Done** | It exists in the repository and there is a recorded check that it works. |
| **Partial** | It exists, but a piece is missing, or it has not been checked recently. |
| **Not started** | There is no evidence of it in the repository. |

Box legend: `[x]` Done, `[~]` Partial, `[ ]` Not started.

---

## The three gates at a glance

```
                 THE THREE LAUNCH GATES (in order)

   GATE 1                GATE 2                 GATE 3
   It runs correctly     A pilot city can       The public can
   on one machine        use it                 use it
   +-------------+       +-------------+        +-------------+
   | mostly      |  -->  | pieces      |  -->   | plan and    |
   | proven [~]  |       | exist  [~]  |        | recipe  [ ] |
   +-------------+       +-------------+        +-------------+

   [x] Done   [~] Partial   [ ] Not started
```

**Today:** Gate 1 is close but not passed. Gate 2 has working pieces but no pilot has been operated. Gate 3 is mostly plan and recipe.

---

## GATE 1 - "It runs correctly"

**Goal:** The whole product runs on one machine and every automated check passes, so we know the code behaves before real people touch it.

```
GATE 1 - IT RUNS CORRECTLY
+-----------------------------------------------------------------+
| [x] backend compiles and builds                                  |
| [x] database migrations apply to an empty database               |
| [x] 220 backend tests pass against PostgreSQL                    |
| [x] audit trail cannot be quietly edited                         |
| [~] money ledger is the foundation, not yet the only record      |
| [~] full journey (E2E) run: last green Aug/Sep, not re-run       |
| [~] complete Docker stack: exists, not re-run recently           |
| [~] dependency security: 1 dev-only critical, 13 high left       |
| [~] CI runs tests, but lint and audit do not block a merge       |
| [ ] load, chaos and security test suites                         |
+-----------------------------------------------------------------+
```

| Item | Why it matters (plain words) | Status | Evidence or where it is tracked |
|---|---|---|---|
| Backend compiles and builds | If the server does not compile, nothing else can be trusted. | Done | `npm run typecheck -w @ubercole/backend` clean; build step in `.github/workflows/ci.yml`; `docs/integration/03-implementation-backlog.md` (2026-12-15 entry) |
| Database changes apply from empty | A new machine must be able to create the database the same way every time. | Done | All 20+2 migrations applied to PostgreSQL 16 (`03-implementation-backlog.md` section "Done in this consolidation pass") |
| Backend automated tests | One broken rule can lose money or block a ride; the tests catch that before users do. | Done | 24 files / 220 tests passed against PostgreSQL (`05-dependency-triage.md`; `wiki/log.md` 2026-12-15) |
| Audit trail cannot be quietly edited | If an admin or a bug changes a record, someone must be able to prove it. | Done | Hash chain + append-only database triggers + `GET /admin-ext/audit-logs/verify` (409 on tamper); 9 unit + 7 database tests (`03-implementation-backlog.md` P0-2) |
| Double-entry money ledger | Every dirham must come from somewhere and go somewhere, and the books must balance. | Partial | Ledger core and dual-write are done, but `Wallet.balance` is still what many reads use and is only a cache. `npm run ledger:reconcile` proves cache equals ledger. Remaining work in `03-implementation-backlog.md` P0-1 |
| Full journey (end-to-end) run | It proves the apps and services work together, not just in pieces. | Partial | 132/132 checks across 12 services (2026-08-25); later 135/135 (2026-09-18) and 52/52 staging journey (2026-09-25); not re-run since. Needs the Docker stack + seeded database |
| Complete local Docker stack | The product depends on database, cache, maps and storage services; they must start together. | Partial | `infrastructure/docker-compose.yml`; not re-run in the 2026-12 pass; Photon is disabled and OSRM/Valhalla need prepared map data (`wiki/Deployment.md`) |
| Dependency security | A known weakness in a software library can be used to break in or crash the server. | Partial | Backend runtime tree 24 -> 21 advisories, 3 -> 1 critical (the remaining one is ESLint-only); 13 high reachable at runtime; full monorepo 127 (9 critical) (`05-dependency-triage.md`) |
| CI (automatic checks on every change) | A check nobody runs is not a check; a merge should be blocked when it fails. | Partial | `.github/workflows/ci.yml`: lint and `npm audit` use `continue-on-error`; no E2E, image build or mobile build |
| Load, chaos and security tests | They show what breaks under stress and under attack before real users find out. | Not started | Backlog P1-14 (k6 load + chaos) and P1-15 (security suites); no `tests/load/` directory exists |
| Monitoring basics | When something fails, the team needs a number and a request id, not a guess. | Partial | `x-request-id` and `/metrics` are implemented (`apps/backend/src/plugins/observability.ts`); Grafana, PagerDuty and tracing exist only as a plan (`wiki/Monitoring.md`, draft) |

### Exit criteria - Gate 1

To pass Gate 1, all of these must be true and written down:

1. A fresh machine can install, migrate an empty database and start the backend with no manual fixes.
2. `npm run typecheck` is clean for all six apps (backend, admin, dispatcher, rider, driver, merchant).
3. The full backend suite passes with no exclusions: 24 files / 220 tests against PostgreSQL.
4. The all-in-one E2E suite passes against the local Docker stack on the same commit, and the result is recorded.
5. `npm run ledger:reconcile` reports zero difference.
6. Every remaining dependency advisory has a written verdict (reachable or not) and an owner; no critical advisory sits in the running server.
7. CI blocks a merge when lint, typecheck or tests fail.
8. A load test, a chaos run and the security suites have passing results recorded.

---

## GATE 2 - "A pilot city can use it"

**Goal:** Real riders, drivers and the operator team in one city can complete real cash rides on their own phones, and every dirham is visible and controlled.

```
GATE 2 - A PILOT CITY CAN USE IT
+-----------------------------------------------------------------+
| [~] rider app on a real phone (real ride 2026-09-25)             |
| [~] driver app on a real phone (installed, not re-verified)      |
| [~] merchant app on a real phone (not verified on device)        |
| [~] one city configured (City model + admin screens)             |
| [~] dispatch (basic matching works; fairness and lock pending)   |
| [~] cash control (75/25 settlement works; daily reconcile not)   |
| [~] admin and dispatcher consoles (fixed Sep, not re-checked)    |
| [~] support, chat and SOS (features exist; staff not proven)     |
| [ ] repeatable on-device test pack                               |
| [ ] pilot plan (people, cash float, support rota, legal)         |
+-----------------------------------------------------------------+
```

| Item | Why it matters (plain words) | Status | Evidence or where it is tracked |
|---|---|---|---|
| Rider app on a real phone | A rider must be able to book, see the driver and pay from the phone in their hand. | Partial | A full cash ride was completed from the rider UI on an Honor PTP-AN10 (2026-09-25); not re-run since; no store build exists (`wiki/log.md`) |
| Driver app on a real phone | A driver must be able to go online, accept, arrive, enter the rider's PIN and complete. | Partial | Driver APK installed; the driver-side lifecycle is proven by the live journey harness (real API and socket components), not a recorded on-device driver UI pass; not re-run since (`wiki/log.md` 2026-09-25) |
| Merchant app on a real phone | A merchant must be able to see and accept orders on their own phone. | Partial | Merchant APK installed; merchant flows verified in the browser and E2E; no on-device merchant pass recorded recently (`wiki/log.md`) |
| One city configured | Fares, zones, promotions and features must belong to one city, not be mixed together. | Partial | City model (ADR-0016) + admin CRUD + seed backfill; client per-city feature flags are not consumed yet (backlog P1-16) |
| Dispatch and matching | Someone must get the right driver - and only one driver - quickly. | Partial | Matching worker, sequential offers and 5->20 km radius expansion exist; dispatch score/trace/fairness (P1-3) and the assignment lock (P1-4) are not started |
| Cash control | Cash is the product in Algeria; if the day's cash does not add up, money disappears quietly. | Partial | 75/25 settlement, driver cash confirmation and admin-confirmed top-ups work; COD reconciliation and BaridiMob reference match (P1-10) are not started; ledger reads not migrated (P0-1) |
| Admin console | An operator must see users, trips, money and problems in one place. | Partial | `apps/admin-web` exists; the main 2026-09-16 audit findings were remediated (follow-ups remain); no re-audit since (`docs/superpowers/audits/AUDIT_2026-09-16.md`) |
| Dispatcher console | A dispatcher must see live trips, assign or cancel, and trust the numbers. | Partial | `apps/dispatcher-web` exists; KPI definitions were corrected after the audit; alert acknowledgements are still lost on restart (`wiki/GapAnalysis.md`) |
| Support, chat and safety | A rider in trouble needs a human and an SOS button that works. | Partial | Support tickets, trip chat, calls, SOS and the admin/dispatcher views are implemented and E2E-verified; trust score/flags/appeals (P1-1) are not started |
| Driver onboarding and document checks | A bad or expired document is a safety and legal problem. | Partial | Document upload and admin verification exist; provider approvals (P1-8), document dedupe and Algerian constraints (P1-11) and appeals (P1-1) are pending |
| Repeatable on-device testing | One lucky phone ride is not a test; the same checklist must pass every time. | Not started | Ad hoc ADB sessions; the USB link was unstable; there is no device test pack in the repository |
| Pilot plan (people, cash, support, legal) | Software alone cannot run a pilot; people, cash rules and legal cover must exist. | Not started | No pilot plan in the repository; the 30-day location retention job (P0-3) and an Algeria-specific privacy review are still open |

### Exit criteria - Gate 2

To pass Gate 2, all of these must be true:

1. Every person on the pilot roster completes a real cash ride from their own phone, using the real lifecycle (arrive -> rider PIN -> start -> complete), with no simulator and no database shortcuts.
2. Two drivers racing for one trip produce exactly one winner on the pilot deployment.
3. At the end of every pilot day, cash collected, driver wallet and ledger agree; every difference has a written explanation and an owner.
4. Admin and dispatcher see every pilot trip, can cancel it with a reason, and the action appears in the audit trail.
5. Every pilot ticket gets an answer from a named support channel, and every SOS is acknowledged.
6. The team has stopped new requests and rolled back one release on the pilot deployment without losing data.
7. The pilot closes with no open critical or major incident, and every finding has an owner and a date.
8. Pilot terms, a privacy notice and data retention rules are written and reviewed for Algeria.
9. Pilot phones receive updates without a laptop (store internal track or OTA), not a USB-installed debug APK.

---

## GATE 3 - "The public can use it"

**Goal:** Anyone in the city can download the apps, sign up and use the service while the platform runs on production servers with monitoring, backups and a release process.

```
GATE 3 - THE PUBLIC CAN USE IT
+-----------------------------------------------------------------+
| [~] production recipe (compose + Caddy + runbook)                |
| [~] HTTPS and domains (config exists; domains are placeholders)  |
| [~] backups (documented; not automated or restore-tested)        |
| [~] monitoring (/metrics exists; no dashboards or alerts)        |
| [~] release process (draft; deploys are manual)                  |
| [~] security hardening (helmet + rate limit; dependencies not)   |
| [~] sign-up protection (password auth; no phone verify/CAPTCHA)  |
| [ ] app-store distribution (no build or store setup)             |
| [ ] load test at city scale                                      |
| [ ] privacy, terms and data retention for the public             |
+-----------------------------------------------------------------+
```

| Item | Why it matters (plain words) | Status | Evidence or where it is tracked |
|---|---|---|---|
| App-store distribution | People install apps from stores; an install file over USB cannot reach the public. | Not started | Expo apps with no `eas.json`, no native `android/` or `ios/` project; only debug APK via ADB; `wiki/ReleaseProcess.md` describes store releases and OTA updates |
| Production hosting | The service must run somewhere that stays up, not on a laptop. | Partial | `infrastructure/docker-compose.prod.yml` (Caddy, backend, admin, dispatcher, PostgreSQL, Redis) plus `wiki/Deployment.md`; no evidence of a live production deployment; MinIO/OSRM/Photon are not part of the production stack |
| HTTPS and domains | Riders and drivers must not send passwords over plain HTTP. | Partial | Caddy automatic TLS (`infrastructure/Caddyfile`); domains are placeholders (`*.ubercole.com`); DNS prerequisites are in `wiki/Deployment.md` |
| Backups and disaster recovery | A lost database means lost trips and lost money. | Partial | `pg_dump` + WAL archiving, RPO 1 hour, documented in `wiki/Deployment.md`; no automated backup job or restore drill in the repository |
| Monitoring and alerting | Someone must notice a failure at night, not hear about it from a rider. | Partial | `/metrics` and request ids exist; Grafana, PagerDuty and tracing are a written plan only (`wiki/Monitoring.md`, draft) |
| Release process | Every change must go out the same way and be reversible. | Partial | `wiki/ReleaseProcess.md` is a draft describing canary and Argo Rollouts; CI builds no images and there is no deploy pipeline in the repository |
| Security hardening | The public internet is hostile; known weaknesses must be closed or accepted in writing. | Partial | Helmet and rate limit are registered; backend has 13 high runtime advisories; monorepo has 127 (9 critical, including Next.js and MapLibre); threat model (P1-18) is not written |
| Public sign-up protection | Open sign-up without bot protection invites fake accounts and promo abuse. | Partial | Email/password sign-up and refresh rotation exist; rate limiting is registered; phone verification and CAPTCHA are listed as future work (`wiki/RiskRegister.md`) |
| Privacy, terms and data retention | The law and basic decency require telling people what is kept and deleting what is not needed. | Partial | Soft delete exists; 30-day location retention (P0-3) is not built; terms/privacy texts are not in the repository; the compliance wiki is generic (GDPR/CCPA/PCI), not Algeria-specific |
| Scale test | A pilot's load says nothing about a city's load. | Not started | Backlog P1-14 (k6 trip lifecycle + WebSocket); no `tests/load/`; the Roadmap V1 exit target is 1,000+ trips/day |
| Multi-instance realtime | With more than one server, live events must reach every server. | Not started | Socket.IO Redis adapter is P2-11; a single backend instance is the V1 assumption |
| Public support and on-call | In public, someone must answer and someone must be on call. | Partial | Support tickets exist; the incident/on-call process is draft (`wiki/IncidentResponse.md`); no staffed rota or status page (status page is V2) |

### Exit criteria - Gate 3

To pass Gate 3, all of these must be true:

1. Signed rider, driver and merchant releases are live in the app stores (or in review), with an OTA and rollback plan.
2. Production runs a tagged release behind HTTPS on real domains, and external health checks pass.
3. Daily backups run automatically, and a restore has been tested and recorded.
4. Dashboards and alerts cover API errors, database, queues, live connections and disk; a named on-call person owns them.
5. A load test reaches the city target (the repository's V1 target is 1,000+ trips/day) with recorded results, within the performance targets.
6. No reachable critical dependency advisory remains in the server or in any client app; every exception has a written owner.
7. Sign-up is bot-protected (phone verification and/or CAPTCHA), and the privacy notice, terms and location retention are live.
8. A staged release has been promoted and rolled back once in production.
9. A public support channel and a status page exist.

---

## What to do next, in order

1. **Re-prove Gate 1.** Start the full Docker stack, run the all-in-one E2E, run `npm run ledger:reconcile`, and write the results into this page.
2. **Finish the money and data basics.** Make the ledger the read source (P0-1 remaining) and build the 30-day location retention job (P0-3).
3. **Close the security exceptions.** ESLint 9, the `ws`/`engine.io`/`fast-uri` overrides and the Swagger UI policy (see `05-dependency-triage.md`), then make CI block on lint and tests.
4. **Build the pilot pack.** On-device checklist for rider/driver/merchant, pilot roster, daily cash reconciliation, support rota, legal and privacy texts.
5. **Run the pilot in one city** and pass Gate 2.
6. **Prepare Gate 3.** Store accounts and signed builds, production deployment, monitoring, backups and a city-scale load test.

## Related documents

- `docs/integration/02-consolidated-blueprint.md` - the product blueprint
- `docs/integration/03-implementation-backlog.md` - the work list (P0/P1/P2)
- `docs/integration/05-dependency-triage.md` - every known dependency advisory
- `wiki/log.md` - dated change history
- `wiki/Deployment.md` - production runbook
- `wiki/ReleaseProcess.md` - release, canary and rollback process
- `wiki/Roadmap.md` - MVP, V1 and V2 exit criteria
- `wiki/TestingStrategy.md` - test levels
- `wiki/GapAnalysis.md` - known gaps
- `infrastructure/docker-compose.prod.yml` - the production stack recipe
