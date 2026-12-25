# Ride-Hailing / Uber-Clone Project Audit & Selection Report

**Date:** 2026-12-14
**Scope:** `D:\project01` (local) + GitHub account `djamfikr7` (public and private repos accessible via `gh`)
**Outcome:** **UberCole03** selected as the most complete and comprehensive project. A clean source snapshot was copied into this folder (`D:\project01\Haing drive`).

---

## 1. Winner — UberCole (`D:\project01\UberCole03` → `D:\project01\Haing drive`)

| Attribute | Detail |
|---|---|
| Local source | `D:\project01\UberCole03` (copied, original untouched) |
| GitHub | `djamfikr7/UberCole` (private) — local branch `fix/diagnostics-typecheck-lint`, 95 commits, HEAD `d11d9ef` (2026-09-25) |
| Product | Uber-style super-app for Algeria: cash-first, DZD, AR/FR/EN (RTL), local-first / no paid cloud |
| Code size | ~57k LOC in 321 source files (TypeScript, Prisma, SQL) |
| Apps | `backend` (Fastify + Socket.IO + BullMQ + Prisma), `rider-mobile`, `driver-mobile`, `merchant-mobile` (Expo/RN), `admin-web`, `dispatcher-web` (Next.js) |
| Packages | `ui`, `shared`, `types`, `api`, `utils` |
| Backend surface | 37 route files, 31 services, 5 workers, 59 Prisma models, 20 migrations |
| Verticals | Ride-sharing, fare negotiation, deliveries/COD, food & grocery, roadside assistance, shared inter-wilaya rides, scooter fleet, chat/voice/SOS, loyalty tiers, quests, notifications, analytics, settlement engine, wallet, scheduled rides, multi-stop trips, tipping, trip-start PIN |
| Docs | 98 docs: 42 top-level wiki pages + 28 module specs (incl. Realtime event catalog/caching/error taxonomy), `design/` (tokens, pattern library, screen registry, 29 mockup templates), 10 `docs/superpowers/` specs/plans/audits, CI workflow |
| Tests | 17 backend unit/integration test files (~160 cases), all-in-one E2E harness (135 checks across Parts A–K + stress S1–S9), multi-agent E2E harness + dashboard, Playwright UI suite, mobile simulator, k6 load scripts, test reports |

### Why it wins

1. **Most comprehensive architecture & design package**: full wiki (Vision, Architecture with Mermaid diagrams, BusinessRules, FunctionalRequirements, NonFunctionalRequirements, DecisionLog with ~30 ADRs, Roadmap, GapAnalysis, ResilienceAudit, TestingStrategy, Security, Scalability, PerformanceTargets, AdminCapabilityMatrix, MultiServiceUX) plus module-level specs and a design system with mockups.
2. **Blueprint is traceable to implementation**: `wiki/Roadmap.md` / `wiki/log.md` record each delivered slice with verification evidence; `GapAnalysis.md` tracks findings and closures; `docs/superpowers/audits/AUDIT_2026-09-16.md` lists 40 findings across 6 root-cause clusters, followed by remediation commits on 2026-09-18/19/25.
3. **Tests are actually completed and evidenced** (not just planned):
   - `wiki/log.md` 2026-09-18: E2E revalidation **135/135 passed** (Parts A–K + stress S1–S9), p95 79.5 ms across 227 calls.
   - `wiki/log.md` 2026-09-25: live staging journey **52/52** using real components (matching worker → socket offer → arrive → PIN start → complete → cash 75/25 confirm → rating → tip → food/courier settlement → negotiation → scheduled ride → cancel), plus a **full ride completed from the physical phone UI**.
   - `tests/reports/all-in-one.log`: 132/132 (2026-08-13) before the latest hardening.
   - **Independently re-run during this audit** in an isolated clean copy: backend Vitest suite → **16/17 files pass, 150 tests passed, 10 skipped**; the single failing file (`auth.routes.test.ts`) is an integration test that needs PostgreSQL on `localhost:5432`, which was not running.
4. **Broadest, most integrated scope**: 6 apps around one backend, multi-role auth (rider, driver, merchant, admin, dispatcher), realtime Socket.IO, settlement/wallet ledger, i18n, offline/resilience work.
5. **Most recent and actively maintained**: latest commit 2026-09-25 vs next-best candidates ending Mar–May 2026 (except the Yassir research package, which is not a runnable Uber clone). Has CI (`.github/workflows/ci.yml` with Postgres/PostGIS + Redis services).

### Caveats / open items on UberCole03

- **Branch state:** work sits on `fix/diagnostics-typecheck-lint` (tracked on origin); `origin/master` is older (Aug 14, 2026). Local tree has **62 modified files + 6 untracked files**, which are a mostly cosmetic "Aurora" theme/CSS refresh (`packages/ui/src/theme/aurora*.css`, `scripts/aurora-codemod.mjs`, `scripts/sync-aurora-tokens.mjs`, admin/dispatcher pages, `global.css`) plus `docs/integration/` and `apps/backend/prisma/sql/`. They are included in this snapshot.
- **Stale failing artifact:** `tests/reports/success-criteria-report.txt` / `audit-report.json` from 2026-09-03 show `FAIL 2/11` because app servers were not up during that run; later evidence (135/135 revalidation, 52/52 live) supersedes it. Don't mistake it for current status without re-running.
- **E2E not re-run by me:** the E2E suites need PostgreSQL/PostGIS, Redis, seeded DB, MinIO/OSM services and a live backend on :3001/:3002. Only the unit suite was re-executed here. No claim is made that E2E currently passes on this Windows machine.
- **Root README:** none; onboarding is via `CLAUDE.md`, `wiki/index.md`, `wiki/OVERVIEW`-style pages and `SETUP`/testing docs. `package.json` root `test`/`build`/`dev` scripts are workspace placeholders — run per workspace (e.g. `npm test -w @ubercole/backend`).
- **Content inside snapshot:** `.env` files (local dev config) and node_modules-free source were copied as-is. `node_modules` from the original were installed on Linux and are broken on Windows anyway; run a fresh `npm ci` on Windows.

---

## 2. Runner-ups (ranked by overall fit)

| # | Project | Where | ~LOC | Tests / evidence | Docs / architecture | Main gap vs winner |
|---|---|---|---|---|---|---|
| 2 | **RideX** (`UberCone091\ridex`) | local + `.git` (40 commits, last 2026-03-31) | 75.5k | 23 test files, ~243 cases claimed (gateway 66, matching 59, chat 37, surge 37); k6 load scripts; 7 multi-agent E2E scenarios **not executed** (`docs/TEST-RESULTS.md` = PENDING, assertions stubbed) | 67 docs: PRD + Full Spec (docx), ARCHITECTURE, API, DEPLOYMENT, SECURITY-AUDIT, runbooks, `.planning` 25 phases, GAP-ANALYSIS, PRD-COMPLIANCE, ROADMAP | Self-contradictory status: PROJECT-STATUS/STATE claim 95–98% & "all services 100%" while the same file's earlier table and TEST-RESULTS say user 40%, ride 50%, driver 25%, map 5%, safety 20%, admin 15%, analytics/scheduler missing. E2E never ran. Could not re-run Jest locally (root `node_modules` has broken Linux symlinks). |
| 3 | **Tripo04OS** | GitHub `djamfikr7/tripo04os` (also older local `D:\project01\Tripo04OS` stub) | 68k | 27 test files, ~346 cases across pytest/Go/Jest/spec + Playwright/Cypress + security suites; no execution reports committed | Huge BMAD package: specs103, BMAD plan/analysis phases, 2 addl PRDs, infra setup guides, k8s/terraform, docs index | Breadth over depth: duplicate apps (`admin_dashboard` + `_react`, `user_web_interface` + `web_interface_react`, rider RN + Flutter), README still calls many parts "partial / ready to start", service sizes small (single-file services), test execution not evidenced; self-contradictions inside phase-6 doc. |
| 4 | **InDrive02** | local + GitHub `djamfikr7/InDrive2` (1 commit, 2026-02-01) | 22.5k (excl. vendored BMAD framework) | ~88 unique Jest cases (TS + duplicated compiled JS), simulators, chaos/load scripts; `TEST_REPORT.md`: "partially successful", auth login timeout; 1/8 services flaky | Specs, BMAD PRD/architecture/epics/stories, critique + fix reports, testing/deployment roadmap, use-case docs | Only initial commit; 278 dirty files; services partly in-memory; auth not working end-to-end. |
| 5 | **Uber-Clone003** | local + private GitHub `djamfikr7/uber-clone003` (45 commits, last 2026-05-27) | 7.4k | 6 test files ~50 cases (Go, NestJS, Rust), 10-job GitHub Actions CI claimed green; no E2E | Cleanest architecture: 6 polyglot services (Go/NestJS/Rust/Fastify), NATS JetStream, event-sourced ledger, 10 ADRs, API contracts, runbooks, vault | Much smaller scope; self-rated Testing 5/10; missing surge pricing, real-time tracking (polling only), SMS OTP, E2E. |
| 6 | **UberKimi01** | local (bundles `uberkimi02` etc.) | 36k | 37 test files ~110 cases (many default/widget/runner tests) | Implementation plans, requirements, architecture doc, design system | No git/CI; duplicated experimental folders (`uberkimi01`, `uberkimi02`, `uber_clone_web`, `test_flutter_web`); unclear source of truth. |
| 7 | **RideFlow** | GitHub `djamfikr7/rideflow` (14 commits, last 2026-05-29) | 13.9k | 11 Vitest files, ~104 cases (client stores/components), no reports | Good spec (UBER_CLONE_SPEC), ADRs, knowledge base, RTM, changelog | Mobile-app-centric; thinner backend; no CI/CD or E2E reports. |
| 8 | **UberClone92** | local (1 commit, 2026-04-04) | 13.8k | 23 test files ~253 cases (Kotlin + React admin) | specs, wiki, roadmap, architecture decisions | Two parallel experiment folders (`1ollma`, `2qwen36`), no CI, no reports, no mobile app. |
| 9 | **uber-clone-api** | GitHub `djamfikr7/uber-clone-api` (4 commits, last 2026-03-21) | 9.6k | 8 test files ~36 cases, Playwright, CI workflows | SPEC.md + docs, clean Go microservices | Small scope, no execution evidence. |
| 10 | **MotoDelivery** | local `.git` (last 2026-05-02) | 17.5k | 13 test files ~42 cases; deep audit docs | Strong wiki/audit knowledge base (gap analysis, readiness) | Delivery-only (not ride-hailing); open audit: 10 critical fixed, HIGH items remaining, untested containers. |

Also scanned and ruled out: `UberChops` (food ordering, 7.3k LOC, 44 cases, docs/wiki), `Ubar` (9.7k LOC, 42 cases), `UberClone502` (0 tests), `UberCloneNew`/`uber-dz-dare` (Flutter + DARE engine concept, 2 default tests), `UberKimi31` (6k JS, basic tests), `Ubar01` (docs/wiki only, no code), `InDrve01` (15.9k TS services, PRD/epics/architecture, only 4 test files/21 cases), `ride-hailing-platform` (placeholder only), `Trippo-OS` (single-commit React dashboard), `Trippo-Hyper-Logistics-Platform` / `Tripo03` (logistics, 11 commits, mostly scaffold; local copy has more audit docs).

### Adjacent assets worth knowing (not Uber-clone implementations)

- **`D:\project01\Cuxi\Yassir`** — deep reverse-engineering research + strategic blueprint of **Yassir** (Algerian ride-hailing/super-app): 21 docs (executive summary, architecture reconstruction, domain model/APIs, data model/state machines, gap analysis, MVP portfolio, Aurora redesign, next-gen blueprint, evidence index), machine-readable `harness/` (OpenAPI, AsyncAPI, schema.sql, RBAC), interactive HTML prototype, REA captures/APKs. Research/design package only — no production code or test suite. Best reference if you want a Yassir-grade blueprint.
- **`D:\project01\Cuxi`** — scooter merchant delivery marketplace (NestJS + Expo + Next.js, 119 commits, ~285 tests, active Oct 2026). Not ride-hailing, but a live, test-disciplined sibling project by the same author.
- **`D:\project01\Fraud01`** — 23 BMAD-style documents for an Uber-clone implementation plan only (docs, 1.4k LOC of stub code, no tests).

---

## 3. What was copied into `D:\project01\Haing drive`

Clean snapshot of `D:\project01\UberCole03` (source + docs + design + tests + `.git` history + `.env` files), **excluding** install/build artifacts:
`node_modules`, `.next`, `.expo`, `.metro-cache`, `.metro-file-map`, `android`, `ios`, `.turbo`, `.tmp`, `test-results`, `dist`, `build`, `coverage`, `.gradle`, `.cxx`, `.idea`, `.vscode`.

- 4,456 files, ~140 MB (`.git` 54 MB, design mockups/templates ~70 MB, source/tests/docs rest).
- Git state preserved: branch `fix/diagnostics-typecheck-lint`, HEAD `d11d9ef`, 62 modified + 6 untracked files (Aurora theme refresh + new scripts/docs).
- Original `D:\project01\UberCole03` was not modified.

### Suggested first steps in `D:\project01\Haing drive`

1. `npm ci` (fresh Windows install; root workspaces) then `npm run db:generate -w @ubercole/backend`.
2. Review `.env` files (`apps/backend/.env`, `apps/*/.env*`, `.env.example`) and raise Docker infra: `npm run docker:up` (PostgreSQL/PostGIS, Redis, MinIO, OSRM, Valhalla, Photon).
3. Run unit tests: `npm test -w @ubercole/backend` (needs Postgres + Redis for `auth.routes.test.ts`; the other 16 files pass standalone).
4. For E2E: start backend (`npm run dev -w @ubercole/backend`) and run `npx tsx tests/e2e/all-in-one-e2e.ts` and `npm run test:e2e` per `wiki/TestingStrategy.md`.
5. Decide whether to commit/stash the 62 Aurora theme changes and merge `fix/diagnostics-typecheck-lint` into `master`.

---

## 4. Security / hygiene notices found during the audit (not modified)

- **Plaintext GitHub PAT in git remotes:** `D:\project01\Uber-Clone003\.git\config` and `D:\project01\UberCloneNew\.git\config` embed a `ghp_...` personal access token in the origin URL. Rotate that token on GitHub and strip it from those remotes (`git remote set-url`). It was also printed into an earlier tool output during this audit, so treat it as exposed.
- Several projects contain committed `.env` files / service credentials (e.g. RideX `ridex/.env`, `docker-compose` secrets). Review before sharing or pushing.
- `UberCole03`/the snapshot include local `.env` files and a private-repo remote (`https://github.com/djamfikr7/UberCole.git`) — no tokens were observed in that remote.

---

## 5. Method / evidence base

- Enumerated all 139 top-level entries of `D:\project01`; keyword-scanned every folder for ride-hailing/Uber/Yassir content.
- Listed all 35 repos of `djamfikr7` via `gh api`; cloned GitHub-only candidates (`rideflow`, `tripo04os`, `uber-clone-api`, `trippo-os`, `Trippo-Hyper-Logistics-Platform`) into a temp folder and audited them with the same scanner as local copies.
- For each candidate computed: non-vendor file counts, source LOC, language mix, docs/architecture-doc counts, test files + approximate test-case counts, E2E/CI presence, git history/dirty state, and read the key status/gap/audit/test docs.
- Re-ran UberCole03 backend unit tests in an isolated temp copy with a fresh `npm install` + `prisma generate`: **150 passed, 10 skipped, 1 suite failed only for missing PostgreSQL**.
- Checked attempts on RideX (Jest) — not conclusively runnable because its committed `node_modules` contains Linux symlink artifacts (e.g. `node_modules/@ridex/logger`), so its test claims were assessed from docs/logs only.
