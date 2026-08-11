# Resilience & Error-Handling Audit

Date: 2026-08-11 · Read-only audit of `apps/backend`, `apps/rider-mobile`, `apps/driver-mobile`, `apps/merchant-mobile`, `apps/admin-web`, `apps/dispatcher-web`.
Scope: request handling, rate limiting, circuit breakers/fallbacks, timeouts, DB pool, Redis, logging, client-side resilience, unbounded loops.

## apps/backend (Fastify)

| Finding | Location | Sev | Suggested fix |
|---|---|---|---|
| No `unhandledRejection`/`uncaughtException` handlers — any unhandled rejection (socket handler, fire-and-forget promise) crashes the Node process | `src/index.ts:290-291` | HIGH | Add `process.on('unhandledRejection')` + `uncaughtException` that logs with requestId and exits gracefully (or keeps serving for rejections) |
| Socket async handlers without try/catch: `trip:accept`, `trip:decline` (`redis.publish`), `trip:status` (`prisma.trip.update`), `message:send`, `disconnect` (`redis.zrem`/prisma) → unhandled rejection → crash | `src/realtime/socket.handlers.ts:138-155, 169-186, 189-216, 219-234` | HIGH | Wrap every async `socket.on` body in try/catch (pattern already used at lines 59-100); emit ack/error to client |
| Redis client `maxRetriesPerRequest: null` + `enableReadyCheck` — when Redis is down, every command retries forever; unguarded `redis.get/set/publish` in routes and the idempotency hook hang requests indefinitely | `src/index.ts:78-81`, `src/utils/idempotency.ts:30`, `src/routes/auth.routes.ts:389/428/442`, `trip.routes.ts:372`, `driver-extended.routes.ts:34-46`, `dispatcher.routes.ts:50` | HIGH | Set `commandTimeout` + bounded `maxRetriesPerRequest` for the API client (keep BullMQ unlimited separately); wrap all Redis calls in try/catch with `UpstreamError`/fallback |
| No error handler on Socket.IO `httpServer.listen` — EADDRINUSE crashes the process via unhandled 'error' event | `src/index.ts:250-252` | MED | Attach `httpServer.on('error', ...)`; log + shutdown cleanly |
| Admin broadcast: `user.findMany` (no `take`) + `Promise.all(notifyUser)` for every user — unbounded fan-out → memory + Prisma pool exhaustion | `src/routes/admin.routes.ts:690-695` | HIGH | Cap recipients (e.g. 500/batch), push user IDs to a BullMQ job with concurrency limit |
| Circuit-breaker utility is dead code — `CircuitBreaker`, `photonBreaker`, `osrmBreaker`, `valhallaBreaker` never imported; no breaker around Photon/OSRM | `src/utils/circuit-breaker.ts:94-96` (unused) | MED | Wrap `fetchPhotonFeatures`/`fetchOsrmRoute` in `exec()`; delete Valhalla config (no client exists) |
| `getRoute` has no graceful degradation — OSRM down (both local+fallback) → 502; `haversineDistance` (line 295) never used | `src/services/maps.service.ts:276-289` | MED | Fall back to haversine estimate + flag `approximate:true` instead of failing |
| Maps error responses leak internals and break the envelope: `{ error: err.message }` ("Photon unreachable: fetch failed") | `src/routes/maps.routes.ts:79, 104` | MED | Return `{ error: { code: 'UPSTREAM_UNAVAILABLE', message: 'Geocoding/routing temporarily unavailable' } }`; log raw cause |
| Forward geocode has no graceful fallback (reverse geocode does — coordinate label, line 194-197) — both Photon instances down → 502 to clients | `src/services/maps.service.ts:148-175` | MED | Return empty `hits: []` + `degraded: true` on total failure |
| Inconsistent error envelope: auth/most routes send flat `{ error: 'CODE', message }`; global handler sends `{ error: { code, message } }` | `src/routes/auth.routes.ts:64-68, 84-88` vs `src/index.ts:220-232` | MED | Standardize on `{ error: { code, message, details? } }` everywhere (add a reply serializer) |
| `FeatureFlagService` has no Redis-failure fallback — `isEnabled` hangs/throws on Redis outage, breaking all negotiation endpoints | `src/services/feature-flags.service.ts:54-58` | MED | try/catch around `redis.get` → return `DEFAULT_FLAGS[flag]`; same for `getAllFlags` |
| Fire-and-forget channel stubs: `void deliverSms/deliverEmail` rejections (prisma lookups) are NOT caught by `notifyUser`'s try/catch → unhandled rejections | `src/services/notification.service.ts:75-77` | MED | `void deliverPush(...).catch(...)` per channel (notifyUser itself is safe, line 80-83) |
| `DATABASE_URL` has no `connection_limit` — Prisma default pool; long `$transaction`s (payments) + heavy admin dashboards → P2024 pool exhaustion under stress | `apps/backend/.env:3` | MED | Add `?connection_limit=10` (or PgBouncer); set `pool_timeout`; add `take` to all `findMany` |
| Unbounded admin dashboard queries — 7-day `trip.findMany`/`payment.findMany` loaded fully into memory for bucketing | `src/routes/admin.routes.ts:609-616` | MED | Use `groupBy`/`count` with date buckets, or `take` + streaming |
| `driver:location` write amplification: every 4-5s emit → `geoadd` + `updateMany` + `trip.findFirst` per driver; N drivers × rate = DB write storm | `src/realtime/socket.handlers.ts:65-96` | MED | Throttle/coalesce (e.g. ≥1s apart, batch via Redis + periodic flush to DB) |
| Global rate limit OK (100/min prod, `index.ts:130-133`); auth stricter OK (10/min prod, `auth.routes.ts:55-58`); health endpoint also limited (fine) | `src/index.ts:130-133`, `auth.routes.ts:55-58` | OK | — |
| Good: global error handler logs `requestId` + never leaks stack/SQL (index.ts:216-233); maps fetches use `AbortSignal.timeout(5000)` (maps.service.ts:117/241); surge.service falls back to 1.0 (surge.service.ts:43-89); workers log failures (`worker.on('failed')`); graceful shutdown exists (index.ts:280-291) | — | OK | — |

## apps/rider-mobile & apps/merchant-mobile (Expo) — identical `api-client.ts`

| Finding | Location | Sev | Suggested fix |
|---|---|---|---|
| `fetch` has no AbortController/timeout — request to a dead backend hangs forever; raw `TypeError: Network request failed` bubbles to screens (no offline state) | `src/lib/api-client.ts:144-148` (both apps) | MED | Add `AbortSignal.timeout(10s)`; catch network errors → typed `ApiError('NETWORK_ERROR')`; map to user-friendly message |
| No retry with backoff on transient failures (429/5xx/network) | `src/lib/api-client.ts:144-161` | MED | Add 1-2 retries with exponential backoff + jitter, only for idempotent GETs |
| 401-refresh race: parallel requests each call `tryRefresh()` → concurrent refresh-token rotations (old token revoked → 401 loop) | `src/lib/api-client.ts:151-161` | MED | Single-flight refresh: share one in-flight refresh promise; queue others |
| `tryRefresh` catches errors ✓ but no timeout on the refresh fetch either | `src/lib/api-client.ts:81-95` | LOW | Same `AbortSignal.timeout` |

## apps/driver-mobile (Expo)

| Finding | Location | Sev | Suggested fix |
|---|---|---|---|
| `setStatus` registers a NEW `socket.on('connect')` listener on every call → listener leak, stale status emissions | `src/store/driver-store.ts:61-63` | MED | Register once in `initDriverSocket`; remove the per-call `on('connect')` |
| Socket created with default reconnect (infinite attempts, fixed 1s, no exponential backoff); never disconnected on logout (module singleton) | `src/store/driver-store.ts:111` | MED | Set `reconnectionDelayMax`/backoff + `reconnectionAttempts` cap; add `disconnect()` on logout |
| api-client: no timeout on `fetch`, no retry/backoff, `res.json()` unguarded (non-JSON body throws) | `src/lib/api-client.ts:64-82` | MED | Timeout + retry; guard `res.json()`; single-flight refresh |
| Polling has cleanup ✓ (`active-trip.tsx:135-136`, `dashboard.tsx:117-118`, `trip-chat.tsx:131-132`) | — | OK | — |

## apps/admin-web & apps/dispatcher-web (Next.js, client-only — no server routes)

| Finding | Location | Sev | Suggested fix |
|---|---|---|---|
| `JSON.parse(text)` unguarded — non-JSON response (proxy HTML page, gateway 502 body) throws SyntaxError instead of a friendly error | `apps/admin-web/src/lib/api-client.ts:60` | MED | try/catch → `ApiError('BAD_RESPONSE', ...)` |
| No fetch timeout, no retry/backoff (both apps) | `admin-web/src/lib/api-client.ts:34-41`, `dispatcher-web/src/lib/api-client.ts` | MED | `AbortSignal.timeout` + retry on 5xx |
| 401 → refresh → hard redirect to `/login` (good UX ✓); refresh single-flight missing (same race as mobile) | `admin-web/src/lib/api-client.ts:44-57` | LOW | Share in-flight refresh promise |
| Dispatcher socket: `reconnection: true`, delay 1000 ✓ but no `reconnectionAttempts` cap, no `reconnectionDelayMax` (infinite reconnects to dead server) | `dispatcher-web/src/lib/socket-client.ts:11-17, 28-34` | LOW | Add `reconnectionDelayMax: 10000` + `reconnectionAttempts: 20` |
| 4-5s polling with proper `clearInterval` cleanup ✓ (page.tsx:70-86, alerts, drivers) — but no stagger/backoff when backend down | `dispatcher-web/src/app/page.tsx:70`, `alerts/page.tsx:48/70`, `drivers/page.tsx:44` | LOW | Exponential poll backoff (2s→30s) after consecutive failures |

## Cross-cutting

| Finding | Location | Sev | Suggested fix |
|---|---|---|---|
| Socket.IO server: CORS `origin: '*'` and no `maxHttpBufferSize` — any origin may connect and flood | `src/index.ts:242-247` | MED | Restrict origin to known panels; `maxHttpBufferSize: 1e6`; `pingTimeout` tuning |
| No global request-id propagated to client error surfaces; socket events lack `requestId` correlation (Fastify `request.id` exists for HTTP only) | `src/realtime/socket.handlers.ts` | LOW | Tag socket events with a correlation id in `io.use` |
| JWT secrets fall back to hard-coded dev values (index.ts:68-69) — env-missing in prod silently uses known secrets | `src/index.ts:68-69` | MED | `throw` at startup when `NODE_ENV=production` and secrets are defaults |

## Top 15 prioritized fixes

1. **Add `unhandledRejection`/`uncaughtException` guards** in `src/index.ts` (crash prevention #1).
2. **Wrap all async Socket.IO handlers in try/catch** — `socket.handlers.ts:138-234` (crash prevention #2).
3. **Fix Redis hang risk**: `commandTimeout` + bounded retries for API client; try/catch + fallback on every route Redis call and `idempotency.ts:30`.
4. **Fix fire-and-forget rejections** — `.catch()` on `deliverPush/Sms/Email` (`notification.service.ts:75-77`) and `void notifyUser` call sites (`matching.worker.ts:119-131`).
5. **Bound the admin broadcast** (`admin.routes.ts:690-695`) — cap + queue-based fan-out.
6. **Wire the existing circuit breakers** into maps.service; delete dead Valhalla config.
7. **Graceful route degradation**: haversine fallback in `getRoute`; empty-hits fallback in `forwardGeocode`.
8. **Stop leaking upstream error messages** in `maps.routes.ts:79/104`; use the `{ error: { code } }` envelope.
9. **Unify the error envelope** across all routes (flat `{ error: 'CODE' }` → nested envelope).
10. **Prisma `connection_limit`** in DATABASE_URL + `take` on admin trend queries (`admin.routes.ts:609-616`).
11. **Feature-flags Redis fallback** to `DEFAULT_FLAGS` (`feature-flags.service.ts:54-58`).
12. **Client fetch timeout + retry with backoff + single-flight refresh** in all 5 api-clients.
13. **driver-store socket fixes**: dedupe `connect` listener, reconnect backoff + cap, disconnect on logout.
14. **Error handler on Socket.IO `httpServer.listen`** (`index.ts:250`) + tighten Socket.IO CORS.
15. **Throttle `driver:location` writes** and add poll backoff for dispatcher/admin panels.

## Summary

Strong foundations exist: global Fastify error handler with requestId (no internals leaked), rate limiting (global + auth), maps timeouts + dual-instance fallbacks, graceful surge degradation, worker failure logging, client polling cleanup, and graceful shutdown. The biggest crash risks are unhandled rejections (socket handlers + fire-and-forget promises + no process-level guard) and the infinite-retry Redis client combined with unguarded Redis calls — both turn an infrastructure blip into a full process hang/crash. Circuit breakers exist but are never wired; client apps have zero fetch timeouts/retries; several unbounded queries and the broadcast fan-out threaten the DB pool under load.
