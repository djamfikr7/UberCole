# Dependency security triage (P0-4)

**Date:** 2026-12-15 · **Scope:** `@ubercole/backend` runtime tree (P0-4), with the full monorepo numbers recorded for follow-up.
**Rule applied:** patch non-breaking first; every remaining advisory gets a reachability verdict and an owner. No `npm audit fix --force`, no major upgrade mixed into feature work.

## Method

```powershell
# from apps/backend
npm audit --omit=dev --json
npm explain <package>        # dependency path / reachability
# from the repo root
npm audit --json             # full workspace, including mobile and web clients
```

Verification after the applied changes: `npm run typecheck -w @ubercole/backend` clean; backend suite **24 files / 220 tests passed** (PostgreSQL-backed auth and ledger suites included).

## Result

| Scope | Before | After | Criticals |
|---|---|---|---|
| Backend runtime tree (`apps/backend`, `--omit=dev`) | 24 (3 critical, 14 high, 7 moderate) | **21 (1 critical, 13 high, 7 moderate)** | 3 → 1 |
| Full monorepo (all apps, dev included) | 127 (9 critical, 53 high, 58 moderate, 7 low) | 127 (unchanged in this pass) | 9 |

## Applied (verified)

Command:

```powershell
npm install fastify@^5.12.9 "@fastify/jwt@^10.2.9" -w @ubercole/backend
```

| Package | From → To | Advisories removed | Why it is safe |
|---|---|---|---|
| `fastify` | 5.11.3 → 5.12.9 | 7 high (schema validation bypass, `X-Forwarded-*` spoofing under `trustProxy`, HTTP/2 trailer DoS, async-validation body replacement, auth bypass via malformed URLs, boolean `false` schema bypass, header case-normalisation bypass) | Same major, patch of the core server; full suite green |
| `@fastify/jwt` | 9.1.0 → 10.2.9 (`fast-jwt` 5.0.6 → 6.3.8) | 1 critical + 9 high (JWT algorithm confusion, cache confusion, empty-HMAC-secret bypass, unsigned-JWT acceptance, `crit` header handling, ReDoS, expired-token cache, array-payload claim bypass, clock-tolerance bypass) | Auth internals only; the DB-backed auth suite (register/login/refresh/logout/sessions) and all 220 tests pass. API used by the code (`jwt.sign`, `jwt.verify`, `jwtVerify`) is unchanged |

`package-lock.json` changed accordingly (99 insertions, 15 deletions). No other dependency version moved.

## Remaining backend advisories

### Critical (1) — documented exception

| Advisory | Package | Path | Reachability | Owner / decision |
|---|---|---|---|---|
| Command injection on Windows when spawning batch files | `cross-spawn` 7.0.6 | `eslint@8.57.1` → `cross-spawn` (dev tooling; `npm explain` verified) | **NOT REACHABLE at runtime** — linting only, never shipped | Platform lead. Fix by upgrading ESLint to 9 (major) in a dedicated change |

**Backend criticals after this pass: 1, with the written exception above (dev-only tooling). No critical advisory in the running server's code path remains.**

### High (13) — reachable runtime, remediation documented

| Package | Path | Reachability | Remediation |
|---|---|---|---|
| `ws` (8.0.0–8.22.2) | `engine.io` ← `socket.io` ← backend | **REACHABLE** (Socket.IO server) | `overrides: { "ws": "^8.23.2" }` then regenerate the lock. Attempted here: npm did not re-resolve the override in the existing lock, and `npm update` hit `ERESOLVE` against the pre-existing React Native peer graph. Not forced |
| `engine.io` (≤6.6.12) | `socket.io` ← backend | **REACHABLE** (Socket.IO server) | `overrides: { "engine.io": "6.6.13" }` (same attempt as above) |
| `socket.io-adapter` | via `ws` ← `socket.io` | **REACHABLE** | Follows the `ws` override |
| `fast-uri` (4.0.0–4.2.2) | `fastify` → `fast-json-stringify` | **REACHABLE** (request URL/schema handling) | `npm update fast-uri` after the lock is regenerated (4.2.4 available within `^4`) |
| `@fastify/static` (≤10.1.1) | `@fastify/swagger-ui` ← backend | **REACHABLE** when the docs UI is mounted | Upgrade `@fastify/swagger-ui` to 6.1.5 (major) or register Swagger UI only outside production |
| `zod` (<4.6.6) | direct dependency | **REACHABLE** (every request boundary) | `zod@4` is a breaking migration; mitigated today by Fastify body limits (1 MB default, 25 MB multipart). Deferred to a dedicated change |
| `prisma`, `@prisma/config`, `deepmerge-ts`, `effect` | Prisma CLI chain | **NOT REACHABLE at runtime** (devDependency; the server imports only `@prisma/client`) | Upgrade in the next Prisma maintenance bump |
| `brace-expansion`, `js-yaml`, `source-map-js` | build/lint tooling | **NOT REACHABLE at runtime** | Fixed by routine tooling updates |

### Moderate (7)

`@fastify/busboy` (multipart parsing — patch available), `@fastify/swagger-ui` (docs UI), `fast-copy`, `glob`, `minimatch`, `rimraf`, `terser` (build tooling). Patch-level fixes where available; no exception needed beyond the swagger-ui one above.

## Full monorepo (follow-up, not P0-4)

`npm audit` at the root reports **127** advisories (9 critical, 53 high, 58 moderate, 7 low) across the Expo/React Native, Next.js, MapLibre and build-tooling trees. Runtime-relevant criticals include `next` (admin and dispatcher web) and `maplibre-gl` (mobile maps); the rest are CLI/build chains. These are client dependency upgrades with their own regression risk and belong in a separate P1 change, not mixed into backend integrity work.

## How to reproduce

```powershell
cd apps/backend
npm audit --omit=dev --json

cd ../..
npm audit --json
```
