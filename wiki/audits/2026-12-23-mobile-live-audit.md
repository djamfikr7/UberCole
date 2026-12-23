# Mobile Live Runtime Audit — 2026-12-23

Phased live audit of the UberCole rider and driver apps (real devices + VPS backend),
run from the OpenCode agent with adb control.

## Phase timeline (local time, UTC+1)

| Phase | Window | Scope | Method |
|---|---|---|---|
| P0 Baseline | ~16:20–16:28 | Repo state, devices, servers | git status, adb devices, VPS health |
| P1 API contract | ~16:28– | Backend routes vs mobile HTTP calls | parallel agent (static) |
| P2 Realtime/WebSocket | ~16:28–16:52 | Socket.IO events both directions | parallel agent (static) |
| P3 Live devices | ~16:28– | logcat, UI dumps, process/ANR state | parallel agent (adb on phone + emulator) |
| P4 Mobile code & UX | ~16:28– | hooks, fallbacks, dead screens, i18n | parallel agent (static) |
| P5 Synthesis + PR | 16:38– | Merge findings, fixes | this document + GitHub PR |

Live environment at audit time:

- Phone `AMRF025926051905` (Honor, 1280x2800) with `com.ubercole.rider` + `com.ubercole.driver`
- Emulator `emulator-5554` (1080x2400) with `com.ubercole.driver`
- Backend on Oracle VPS `144.24.199.189` (Socket.IO + REST over HTTPS via Caddy)

## Findings

### P1 API contract (agent report)

| ID | Severity | Area | File:line | Finding | Suggested fix |
|---|---|---|---|---|---|
| F1 | HIGH | Transport (rider) | apps/rider-mobile/src/lib/api-client.ts:237-242 | Bodyless POSTs are sent with `Content-Type: application/json` and no body: the guard is `body !== null`, so `undefined` passes, `JSON.stringify(undefined)` yields `undefined`, yet the header is set. Fastify then rejects with 400 "Body cannot be empty…". Affected callers: negotiate.tsx:244 (withdraw), trip-chat.tsx:247/273 (call answer/end), auth.ts:203 (logout when no refresh token). | Guard with `body !== undefined && body !== null` before stringifying and before setting the header. |
| F2 | MED | Auth/session (rider) | apps/rider-mobile/src/lib/api-client.ts:277-284 | When the 401 refresh fails, the client just returns the 401 response; dead tokens stay in SecureStore and the user is never signed out, so every later call keeps 401ing with no recovery. | On refresh failure clear tokens and trigger logout/redirect to login. |
| F3 | MED | Auth/session (driver) | apps/driver-mobile/src/lib/api-client.ts:157-164 | Same refresh-failure gap: the request throws the 401 but expired access/refresh tokens remain stored and no sign-out occurs. | Clear tokens and force login when refresh returns null. |
| F4 | MED | Auth/session (driver) | apps/driver-mobile/src/lib/auth.ts:71-75 | `restore()` deletes both tokens on ANY `/auth/me` failure, including network timeouts, so a briefly unreachable backend permanently logs the driver out. | Only clear tokens on 401/403; keep them on network errors and retry. |
| F5 | MED | Error handling (driver) | apps/driver-mobile/src/app/(tabs)/dashboard.tsx:175 | Online/offline toggle fires `PATCH /drivers/me` fire-and-forget with `.catch(() => undefined)`; the backend's 409 `DRIVER_SUSPENDED` (driver.routes.ts:65) is swallowed while the UI already shows ONLINE. | Await the call, revert the toggle and show the error on failure. |
| F6 | MED | Error handling (driver) | apps/driver-mobile/src/store/driver-store.ts:82 | `acceptOffer` fires `POST /trips/:id/accept` without awaiting and swallows errors; the offer is cleared and incoming-request navigates to active-trip even if the accept failed (trip already taken/expired). | Await the accept, keep the offer on failure and surface the error. |
| F7 | MED | Error handling (rider) | apps/rider-mobile/src/app/(tabs)/negotiate.tsx:244 | Withdraw ignores the response: offer state is cleared even when the server rejects the withdraw (e.g. already accepted), and failures are invisible. | Check `res.ok`; clear only on success and show `res.error` otherwise. |
| F8 | MED | Error handling (rider) | apps/rider-mobile/src/app/(tabs)/settings.tsx:84-87 | PUT `/notifications/preferences` ignores `res.ok` inside the mutation; `apiRequest` never throws on 4xx/5xx, so `onSuccess` invalidates anyway and a rejected save looks successful. | Throw when `!res.ok` and surface the error to the user. |
| F9 | LOW | Error handling (rider) | apps/rider-mobile/src/app/(tabs)/notifications.tsx:90-111 | `markOneRead`/`markAllRead` optimistically update the UI, then ignore the HTTP result and swallow exceptions; unread badges desync on 401/429/5xx. | Roll back the optimistic update when `!res.ok`. |
| F10 | LOW | Error handling (rider) | apps/rider-mobile/src/app/(tabs)/trip-chat.tsx:247-278 | Call answer/end POSTs only update state on success; on failure (including the F1 400) the user gets no message. | Show `res.error` in the call panel when `!res.ok`. |
| F11 | MED | Shape mismatch (driver) | apps/driver-mobile/src/app/(tabs)/documents.tsx:214-217 | Document upload sends the image-picker's device-local `asset.uri` (`file://`/`content://`/`blob:`) as `fileUrl`; the backend (verification.routes.ts:41) only persists that string and never receives the file bytes, so admins cannot open the document. | Upload the bytes to object storage (or a multipart endpoint) and send the hosted URL. |
| F12 | LOW | Token handling | apps/rider-mobile/src/lib/voice-recorder.ts:127 | Recording upload uses raw `fetch` with a token read from storage (same in driver-mobile voice-recorder.ts:131): no 401 refresh/retry, so an expired access token loses the recorded audio as `HTTP 401`. | Route through the api-client or refresh once on 401 before giving up. |
| F13 | LOW | Hardcoded URL | apps/rider-mobile/src/lib/api-client.ts:63 | Falls back to `http://localhost:3001` when `EXPO_PUBLIC_API_URL` is unset (also driver-mobile/src/lib/api-client.ts:3 and both voice-recorder.ts), so a release build without env silently targets the device loopback. | Fail fast in production or require the env var. |
| F14 | LOW | Hardcoded URL | apps/rider-mobile/src/app/(tabs)/home.tsx:111 | Polls `http://localhost:8787/status` every 4s by default (also demo-control.tsx:24) with an empty catch; the orchestrator is a dev script (scripts/platform-orchestrator.js) and this code also runs in production builds. | Gate behind `__DEV__` or skip when `EXPO_PUBLIC_ORCHESTRATOR_URL` is unset. |
| F15 | MED | Hardcoded payload | apps/rider-mobile/src/app/(tabs)/grocery.tsx:88-89 | Orders/jobs always send Algiers-centre coordinates (36.7538, 3.0588) regardless of the rider's real position or typed address (also food.tsx:75-76, roadside.tsx:74-75), so dispatch goes to the wrong location. | Send the device/selected location coordinates. |
| F16 | LOW | Device token | apps/driver-mobile/src/lib/api-client.ts:236 | Registers a locally generated `dev-…` pseudo-ID as the push token and hardcodes platform `ANDROID` on every native device, iOS included (rider api-client.ts:111 has the same pseudo-ID). | Use a real push token (expo-notifications) and `Platform.OS`. |
| F17 | LOW | Demo credentials | apps/rider-mobile/src/app/(auth)/login.tsx:28-33 | Shipped login form pre-fills seeded demo credentials by default (also driver-mobile login.tsx:26-31); the comment says production would start empty but the code does not gate on `__DEV__`. | Gate the default values behind `__DEV__`. |

Coverage: 259 backend route declarations across 35 route modules (36 registrations in index.ts) were compared with ~165 HTTP call sites (~110 distinct method+path pairs) in rider-mobile and driver-mobile; every mobile method+path pair resolves to a backend route (0 missing endpoints, 0 method mismatches), and both `/auth/refresh` implementations match POST /api/v1/auth/refresh's flat `{ accessToken, refreshToken }` response.

### P2 Realtime / WebSocket (agent report)

| ID | Severity | Area | File:line | Finding | Suggested fix |
|---|---|---|---|---|---|
| RT-01 | HIGH | Offer delivery | apps/backend/src/workers/matching.worker.ts:259; apps/backend/src/realtime/socket.handlers.ts:108-115; apps/driver-mobile/src/store/driver-store.ts:189-197 | `trip:offer` is emitted once to `user:{id}`. If the driver socket is disconnected the room is empty and the event is dropped, while the worker still waits the full 30 s. On reconnect the backend only re-enqueues a *new* matching job when the app emits ONLINE (and only if the store says ONLINE with a last location); the same offer is never re-sent, and a cold start defaults to OFFLINE so no requeue happens. | Persist pending offers and re-emit on connect (or let the client fetch pending offers on connect); trigger requeue from the connection itself, not from store status. |
| RT-02 | HIGH | Double assignment race | apps/backend/src/workers/matching.worker.ts:154-160,227-251; apps/backend/src/realtime/socket.handlers.ts:108-115 | A requeue can start a second `find-driver` job while the first is still offering (up to 5×30 s). Both subscribe to the same `trip:offer:{tripId}:{driverUserId}` channel, so one `accept` resolves both workers, and `prisma.trip.update` has no `status: MATCHING` guard → a late accept overwrites `driverId` / double-assigns. | Use `updateMany({where:{id,status:'MATCHING'}})` and bail when count=0; dedupe matching jobs per trip; key offer channels per attempt. |
| RT-03 | HIGH | Accept without ack | apps/driver-mobile/src/store/driver-store.ts:74-84; apps/backend/src/realtime/socket.handlers.ts:331-341; apps/backend/src/routes/trip.routes.ts:528-548 | Accept clears the offer immediately and fires `trip:accept` / REST accept with no ack or timeout. If the offer window lapsed (or the emit was buffered while disconnected), the Redis publish has no subscriber, but the client already dropped the offer; the REST route still returns 200. The driver believes the ride is theirs. | Require a server ack/confirmation (MATCHED or `match:found`) before clearing; keep an "accepting/failed" state; REST accept should 409 when the offer is gone. |
| RT-04 | MED | Reconnect auth | apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx:357-378; apps/rider-mobile/src/app/(tabs)/trip-chat.tsx:172-175; apps/driver-mobile/src/app/(tabs)/trip-chat.tsx:148-151 | Handshake `auth` is a static object captured at mount. Socket.IO reuses it on every reconnect, so after the access token expires reconnects are rejected forever (no auth callback refresh, no `connect_error` recovery). The driver singleton does refresh (driver-store.ts:125-127); these don't. | Use an auth callback that calls the app's refresh-aware token getter, as driver-store does. |
| RT-05 | MED | Status rejection | apps/backend/src/realtime/socket.handlers.ts:266-289; apps/driver-mobile/src/store/driver-store.ts:62-71; apps/driver-mobile/src/app/(tabs)/dashboard.tsx:172-176 | Status is set optimistically and REST errors are swallowed; `driver:status:rejected` has no listener. A suspended driver keeps seeing ONLINE while the backend never put them in the GEO index. | Listen for `driver:status:rejected`, revert the status and show the reason; surface REST failures too. |
| RT-06 | MED | Multi-device OFFLINE | apps/backend/src/realtime/socket.handlers.ts:313-315 (vs 506-513) | The deferred-disconnect path checks other sockets, but an explicit `driver:status OFFLINE` from one device immediately `zrem`s and writes OFFLINE even if another device of the same account is connected/online. | On explicit OFFLINE check `io.in(user:...).fetchSockets()` as the disconnect path does, or model per-device presence. |
| RT-07 | MED | Deferred OFFLINE TOCTOU | apps/backend/src/realtime/socket.handlers.ts:545-556 | After `stillConnected` returns empty, an ONLINE from a reconnecting device can run before `updateMany`/`zrem`, leaving the device UI online while DB/GEO say offline (last write wins, no status guard). | Re-check inside a transaction or conditional update, or cancel with a per-user generation token. |
| RT-08 | MED | Negotiation expiry | apps/driver-mobile/src/store/driver-store.ts:221-226; apps/backend/src/workers/negotiation.worker.ts:114-117 | The driver clears a negotiation offer only on `negotiation:expired`, but the bridge sends that event to the rider's room only; the comment claims a client-side expiry that does not exist. The card stays until another event. | Emit expiry to every fanned-out driver (track recipients) or start a local timer from `expiresAt`. |
| RT-09 | MED | Error events unhandled | apps/backend/src/realtime/socket.handlers.ts:176,377,402,412,417,467; apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx:382-394 | The only feedback for rejected `trip:join`/`trip:status`/`message:send` is `trip:error` or `${event}:error`, and no client listens. A forbidden or failed room join is invisible; chat/GPS silently stay dead. | Handle `trip:error`/`*:error` in both mobile clients and show or retry. |
| RT-10 | MED | Active-trip exclusion | apps/backend/src/workers/matching.worker.ts:96-104; apps/backend/src/workers/negotiation.worker.ts:190-198; apps/backend/src/realtime/socket.handlers.ts:255-289 | Driver status is never set BUSY when a trip is matched, and both workers' eligibility only checks `status='ONLINE'`; a driver on an active trip can receive and accept a second ride. | Set BUSY/ON_TRIP on match and filter active-trip drivers in both workers. |
| RT-11 | MED | Offer countdown | apps/driver-mobile/src/app/(tabs)/incoming-request.tsx:21,48-80; apps/backend/src/workers/matching.worker.ts:259-261 | The screen counts down from a hardcoded 30 s starting at mount, ignoring the payload `timeout`; a re-offered offer (same tripId/id) does not reset it, and an offer received while the screen isn't mounted starts fresh at 30 s when opened. Accept after the real expiry silently fails (RT-03). | Drive the countdown from `offer.timeout`/`expiresAt` and reset on every offer. |
| RT-12 | MED | Cold start mid-trip | apps/driver-mobile/src/store/driver-store.ts:56-58,189-197; apps/driver-mobile/src/app/(tabs)/dashboard.tsx:132-170; apps/backend/src/realtime/socket.handlers.ts:313-315 | Status is not persisted: after an app restart the socket emits OFFLINE, which is applied immediately (no active-trip guard like the deferred path has), and location streaming stops (`if (!isOnline) return`) → the rider loses live driver location mid-trip. | Restore status from the server profile on start (or don't auto-emit OFFLINE), and guard OFFLINE with the active-trip check. |
| RT-13 | LOW | Unhandled rejections | apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx:312-336,445-465; apps/rider-mobile/src/lib/api-client.ts:268 | `poll()` is fired with `void` and the async `match:found` handler awaits `apiRequest` without try/catch; `apiRequest` throws `ApiError` on network errors → unhandled promise rejections. | Wrap in try/catch (or return a result type instead of throwing). |
| RT-14 | LOW | Dead listener | apps/driver-mobile/src/store/driver-store.ts:231-240; apps/backend/src/realtime/socket.handlers.ts:168-170,428 | The driver's main socket joins only role/user rooms; `trip:status` is emitted to trip rooms, so `onTripStatus` never fires (the driver app polls REST instead). | Join the trip room from the main socket when an active trip exists, or remove the listener. |
| RT-15 | LOW | Listener duplication | apps/driver-mobile/src/app/_layout.tsx:25; apps/driver-mobile/src/lib/auth.ts:36; apps/driver-mobile/src/store/driver-store.ts:187,235-249 | Both call sites discard the cleanup returned by `initDriverSocket`; a second init on the singleton adds duplicate connect/offer listeners. Also `socket.connect()` runs before `onConnect` is registered, so an already-connected socket never re-registers status/location. | Keep and call the cleanup, or make init idempotent; register listeners before `connect()`. |
| RT-16 | LOW | Accept/decline payload | apps/driver-mobile/src/store/driver-store.ts:79-80,90; apps/backend/src/realtime/socket.handlers.ts:333-334,348-349 | Accept emits the whole offer and the server reads only `data.tripId`; an offer carrying `id` (the store's own fallback) is silently ignored. Decline can emit `{tripId: undefined}` → worker waits the full timeout. | Normalize `{tripId: currentOffer?.tripId ?? currentOffer?.id}` and report an error when missing. |
| RT-17 | LOW | Dead inbound handlers | apps/backend/src/realtime/socket.handlers.ts:388-390,441-490 | No client emits `trip:leave` or `message:send`; chat is always sent over REST, so these server handlers are dead code. | Remove them or move chat to the socket path. |
| RT-18 | LOW | Dead web listener | apps/dispatcher-web/src/app/alerts/page.tsx:92 | Dispatcher-web listens for `dispatch:alert`, but no backend code emits it. | Emit from the dispatch alert service or remove the listener. |
| RT-19 | LOW | Location without status check | apps/backend/src/realtime/socket.handlers.ts:185-205 (vs 313-315) | Location writes GEO/DB without checking the driver's status, so an in-flight emit after OFFLINE re-adds the driver to `drivers:locations` (and the dispatcher map) until the next OFFLINE. | Skip geoadd when status is not ONLINE/BUSY. |
| RT-20 | LOW | Handshake-only auth | apps/backend/src/realtime/socket.handlers.ts:123-148 | The JWT is verified only at handshake; a connected socket stays authorized after token expiry or logout/revocation (`disconnectDriverSocket` only closes this device). | Re-verify on sensitive events or periodically; disconnect sessions on logout. |
| RT-21 | LOW | Dead realtime events | apps/backend/src/workers/matching.worker.ts:296; apps/backend/src/workers/negotiation.worker.ts:95-123; apps/backend/src/services/notification.service.ts:80 | `match:failed`, `negotiation:response/accepted/withdrawn` and `notification:new` have no listener in any mobile app; riders rely on polling (negotiate.tsx:9-11). | Add listeners (at least `match:failed` to stop searching instantly) or remove the emits. |
| RT-22 | LOW | Auth callback rejection | apps/driver-mobile/src/store/driver-store.ts:125-127 | `void getValidAccessToken().then(cb)` has no catch; if SecureStore/refresh rejects, the handshake callback never fires (connection hangs) and the rejection is unhandled. | `.catch(() => cb({ token: '' }))` or handle the error explicitly. |

Live evidence collected during this audit (14:05–14:53 UTC on the VPS):

- A bike offer was emitted while the driver socket was disconnected; the app reconnected 8 s later and the offer was never re-sent → `NO_DRIVER_FOUND` (matches RT-01).
- After a driver relaunch, the app emitted `OFFLINE` on cold start, flipping the shared account status (matches RT-12).
- The emulator's default GPS position overwrote the shared `DriverProfile` position (Mendocino, CA) and hid the driver from matching (matches RT-19 / shared-account issues).
- With the socket connected, offer → Accept → MATCHED and offer → Accept → ARRIVED completed successfully.

### P3 Live devices (agent report)

| ID | Severity | Device/App | Evidence | Finding | Suggested fix |
|---|---|---|---|---|---|
| R1 | MED | Phone · rider | `mCurrentFocus=Window{… com.android.packageinstaller/PackageInstallerActivity}`; ui.xml: "Apps from unknown sources are likely to damage your phone…" | Rider process runs but its UI was covered by a pending sideload-install consent dialog; unusable until dismissed | Finish or cancel the APK install, then relaunch; don't start apps while a PackageInstaller dialog is pending |
| D1 | MED | Emulator · driver | `W LocationTaskConsumer: Foreground location task cannot be started while the app is in the background!` | expo-location foreground task registered while backgrounded → background location silently won't start | Start a location foreground service before registering the task |
| D2 | MED | Emulator · driver | `dumpsys deviceidle whitelist` has no `com.ubercole.*` entry (phone HAS driver+rider) | Driver subject to Doze on the emulator → background location/polling can freeze | `adb shell cmd deviceidle whitelist +com.ubercole.driver` or request exemption in-app |
| D3 | LOW | Emulator · driver | `W FirebaseApp: Default FirebaseApp failed to initialize because no default options were found.` | FCM not configured in this build → no push while backgrounded | Provide google-services.json / FirebaseOptions |
| D4 | LOW | Emulator · system | ANRs in gms/systemui/phone; `GoogleLocationManagerService` crash-restart | Emulator GMS location broken during boot → degrade location testing | Cold-boot with more resources; validate location on the phone |
| D5 | LOW | Emulator · driver | `Skipped 43 frames`; `Davey! duration=1007ms`; second `ReactNativeJS: Running "main"` | Activity relaunch re-ran the JS bundle and froze the UI ~1 s | Declare needed `configChanges` in MainActivity |
| D6 | LOW | Phone · driver | `dumpsys activity services com.ubercole.driver` → nothing | No foreground service while offline; backgrounded driver hits D1 (Doze whitelist mitigates on the phone) | Start a foreground service when going online |
| D7 | INFO | Emulator · driver | `E ubercole.driver: Not starting debugger since process cannot load the jdwp agent.` | Not debuggable via JDWP | Debug JS via Metro/inspector |
| D8 | INFO | Emulator · driver | `W ubercole.driver: Unexpected CPU variant for x86: x86_64.` | Hermes CPU-variant fallback on emulator | Ignore on emulator |
| P1 | INFO | Phone · driver | `W AnimationPromotionHandler: setProcessAllBoost: false` every ~2 s | Honor OEM log spam | Ignore |

Health at capture:

- **Phone / rider** – RUNNING, no crash, no ANR (UI was blocked by R1).
- **Phone / driver** – RUNNING, no crash, no ANR; home screen rendered; battery exemption granted.
- **Emulator / driver** – RUNNING, no app crash/ANR; 3 system ANRs, location-task failure (D1), not battery-whitelisted (D2).

### P4 Mobile code & UX (agent report)

| ID | Severity | App | File:line | Finding | Suggested fix |
|---|---|---|---|---|---|
| M1 | HIGH | rider | apps/rider-mobile/src/app/(tabs)/safety.tsx:38-39 | SOS location falls back to fixed Algiers centre (`36.7538, 3.0588`) when no current trip is loaded — emergency contacts can receive a wrong location | Use last-known device location; if unavailable, send SOS with an explicit "location unavailable" flag, never a fake pin |
| M2 | HIGH | rider | apps/rider-mobile/src/app/(tabs)/roadside.tsx:74-75 | Roadside assistance request is submitted with hardcoded `locationLat: 36.7538, locationLng: 3.0588` | Send the rider's actual position (expo-location) and disable the request button until it resolves |
| M3 | MED | rider | apps/rider-mobile/src/app/(tabs)/food.tsx:75-76 | Food order payload uses fixed `dropoffLat: 36.7538, dropoffLng: 3.0588` instead of the chosen delivery address | Derive dropoff coordinates from the selected address |
| M4 | MED | rider | apps/rider-mobile/src/app/(tabs)/grocery.tsx:88-89 | Grocery order payload uses fixed dropoff coordinates (`36.7538, 3.0588`) | Same as M3 |
| M5 | MED | rider | apps/rider-mobile/src/app/(tabs)/home.tsx:266 | Nearby-fleet query hardcodes `lat=36.7538&lng=3.0588&radiusKm=5` instead of the rider's position | Query with device/selected pickup coordinates |
| M6 | MED | rider | apps/rider-mobile/src/app/(tabs)/request-ride.tsx:119-120,165 | `DEFAULT_RIDER_POSITION` is Algiers centre (also home.tsx:37-38) and is silently used when geolocation is unavailable | Show a "location unavailable" state instead of silently defaulting to a fixed point |
| M7 | MED | rider | apps/rider-mobile/src/app/(tabs)/courier.tsx:22-23 | Courier booking is seeded with `DEMO_PICKUP`/`DEMO_DROPOFF` constants (`1 Rue Didouche Mourad` / `Bastion 23`) | Use the real selected pickup/dropoff addresses |
| M8 | MED | driver | apps/driver-mobile/src/app/(tabs)/shared-rides.tsx:44-45 | Collectif ride stops are hardcoded demo data (`Rue Didouche Mourad`, `Bab Ezzouar`) with fixed coordinates | Derive stops from the published route / API |
| M9 | MED | rider | apps/rider-mobile/src/app/_layout.tsx:39-49 | `DiagBoundary` can never catch anything: `const [error] = useState<Error | null>(null)` has no setter, so render errors still crash the app | Use a real error boundary (class with `getDerivedStateFromError`, or expo-router's `ErrorBoundary`) |
| M10 | MED | rider | apps/rider-mobile/src/app/_layout.tsx:58-66 | Bootstrap effect has no try/catch and no cancelled flag: if `bootstrap()` rejects, `appReady` stays false forever (eternal spinner, splash never hidden) | Wrap in try/catch/finally, set ready in `finally`, guard with a `cancelled` flag |
| M11 | MED | driver | apps/driver-mobile/src/app/_layout.tsx:18-28 | `restore()`/`initDriverSocket()` rejection leaves `ready=false` forever (stuck on placeholder); no unmount guard | Same pattern as M10 |
| M12 | MED | rider | apps/rider-mobile/src/lib/api-client.ts:63 | Falls back to `http://localhost:3001` when `EXPO_PUBLIC_API_URL` is unset (also voice-recorder.ts:14) — unreachable from a physical device and failures are silent | Fail fast with a clear config error, or default to the LAN dev host |
| M13 | MED | driver | apps/driver-mobile/src/lib/api-client.ts:3 (also lib/driver-store.ts:6 socket) | Same `localhost` fallbacks for HTTP and Socket.IO URLs | Same as M12 |
| M14 | MED | rider | apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx:372 | Logs the auth token prefix (`token.substring(0, 20)`) to the console together with the socket URL | Never log token material |
| M15 | LOW | rider | apps/rider-mobile/src/store/trip-store.ts:207-298 | Verbose `console.log` debugging in production paths (also trip-tracking.tsx, home.tsx:253-255) | Remove or gate behind `__DEV__` |
| M16 | LOW | driver | apps/driver-mobile/src/store/driver-store.ts:169 (also (tabs)/active-trip.tsx:252-257) | `console.log` debug output left in | Remove or gate behind `__DEV__` |
| M17 | MED | both | apps/rider-mobile/src/app/(tabs)/request-ride.tsx:614; apps/driver-mobile/src/app/(tabs)/dashboard.tsx:231,351 | i18n keys used in code but absent from fr/ar/en dictionaries: `auth.required` (no fallback → raw key shown to user), `driver.accountSuspended`, `driver.viewNavigation` (inline fallbacks) | Add the keys to packages/shared/src/i18n.ts |
| M18 | MED | driver | apps/driver-mobile/src/app/(tabs)/dashboard.tsx:89-92 | Parallel queries swallow failures with `.catch(() => null)`, so the dashboard renders zeros/empty state instead of an error or retry | Surface query errors with a retry action |
| M19 | LOW | rider | apps/rider-mobile/src/app/(tabs)/trip-chat.tsx:305-306 | Map falls back to fixed pickup coordinates when the trip fetch fails | Show "location unavailable" instead of a wrong pin |
| M20 | LOW | driver | apps/driver-mobile/src/app/(tabs)/trip-chat.tsx:281-282 | Same fixed-coordinate fallback for the rider pickup marker | Same as M19 |
| M21 | LOW | rider | apps/rider-mobile/src/app/(tabs)/fare-estimate.tsx:35-36 | Coordinate inputs are prefilled with fixed Algiers values (`'36.7538'`, `'3.0588'`) | Prefill from the selected location or leave empty |
| M22 | LOW | rider | apps/rider-mobile/src/app/(tabs)/shared-rides.tsx:223 | Commented-out JSX left directly above the live line | Remove the dead comment |
| M23 | LOW | driver | apps/driver-mobile/src/app/(tabs)/vehicle.tsx:177 (also (tabs)/support.tsx:95) | Commented-out JSX leftovers | Remove |

Screen inventory: all 39 rider and 19 driver screen files are reachable from navigation (hidden `(tabs)` screens use `href: null` and `router.push`) - no orphan screens.

## Fixes applied in this PR

Surgical fixes for findings that were unambiguous and low-risk (full list of open items below):

| Finding | File | Change |
|---|---|---|
| F1 | apps/rider-mobile/src/lib/api-client.ts | Bodyless POSTs (`body === undefined`) no longer set `Content-Type: application/json` - Fastify no longer rejects them with 400 |
| F4 | apps/driver-mobile/src/lib/auth.ts | `restore()` clears stored tokens only on 401/403; a network failure no longer permanently logs the driver out |
| F17 | apps/rider-mobile/src/app/(auth)/login.tsx | Demo credentials pre-filled only when `__DEV__` |
| RT-02 | apps/backend/src/workers/matching.worker.ts | Trip claim is a guarded `updateMany({ where: { id, status: 'MATCHING' } })` - a duplicate matching job can no longer overwrite `driverId` of a claimed trip |

## Remaining work

HIGH (needs product decisions or larger changes):

- RT-01/RT-03: persist pending offers and re-emit on driver connect; require an accept ack before clearing the offer on the client. (A server-side requeue on driver ONLINE exists but a cold-start app emits OFFLINE - see RT-12.)
- M1/M2: SOS and roadside assistance send fake Algiers coordinates when no location is available.
- F6: driver accept failures are swallowed and the offer is dropped anyway.
- F11: driver document upload sends a device-local URI, the backend never receives the bytes.

MEDIUM (grouped):

- Location fallbacks in rider verticals (M3-M7, M21) and driver shared-rides demo stops (M8).
- Error boundaries / bootstrap guards (M9-M11), localhost fallbacks (M12/M13), token logging (M14), missing i18n keys (M17).
- Realtime: reconnect auth refresh (RT-04), status rejection UI (RT-05), multi-device OFFLINE (RT-06), negotiation expiry (RT-08), unhandled error events (RT-09), BUSY state on match (RT-10), offer countdown (RT-11), cold-start status persistence (RT-12).
- Session handling: refresh-failure logout (F2/F3), suspended-driver toggle error (F5), rider withdraw/preferences error surfaces (F7/F8).

LOW: cleanup batch - console.logs, commented JSX, dead socket events/handlers, unhandled promise rejections (F9/F10/F12-F14/F16, M15-M23, RT-13-RT-22).
