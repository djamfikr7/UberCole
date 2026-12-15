# 07 · Frontend surfaces: who runs what, and can rides run in a browser?

**Date:** 2026-12-15 · **Scope:** the five frontends in `apps/` plus the shared UI package.
**Method:** read-only inspection of `package.json` scripts, Expo config, Metro config, screen/page source and the project wiki. No app code was changed.

Plain-language definitions used below:

- **Web rendering** — the same app code drawn by a web browser (Expo web for the React Native apps, Next.js for the dashboards).
- **Native app** — an installed iOS/Android application (an "app" from a store).
- **REST** — ordinary request/response calls over HTTP (`GET /api/v1/trips`, `POST /api/v1/trips`).
- **WebSocket (Socket.IO)** — a permanent two-way connection the server uses to push live events (new ride offer, driver position, trip status).
- **PWA** — Progressive Web App: a website that can be "installed" with an icon and a service worker.

## 1. Inventory of the five frontends

| App | Who uses it | What it does | Platform target | Runs in a browser today? | Evidence |
|---|---|---|---|---|---|
| `apps/rider-mobile` | Riders (passengers) | Books rides; food, grocery and courier orders; live trip tracking; chat and calls; wallet; safety/SOS; ratings; promotions | Expo / React Native → iOS + Android, plus Expo web | **Yes** — `npm run web` runs `expo start --web`; `app.json` sets `web.bundler: metro`; the map component is replaced by a MapLibre web version through `metro.config.js` | `apps/rider-mobile/package.json` (scripts 6–13), `app.json` (web block 38–41), `metro.config.js` (46–64), `src/app/(tabs)/…`, `packages/ui/src/react-native-maps-web-stub.tsx`; browser pass recorded in `wiki/log.md` (:8081) |
| `apps/driver-mobile` | Drivers | Online/offline switch; ride offers; active-trip lifecycle (navigate → arrived → PIN start → complete); earnings; wallet; vehicle documents; ratings; quests; schedule | Expo / React Native → iOS + Android, web preview | **Yes, but unscripted** — no `web` script exists; `app.json` has `web.bundler: metro` and the Metro config aliases maps on web, so `npx expo start --web` works. Browser passes are documented in the wiki | `apps/driver-mobile/package.json` (scripts 6–13, no `web`), `app.json` (18–20), `metro.config.js` (59–66), `src/app/(tabs)/dashboard.tsx`, `active-trip.tsx`, `incoming-request.tsx`; `wiki/log.md` (:8082) |
| `apps/merchant-mobile` | Merchants (restaurants, grocery stores) | Order inbox with status filters; menu item CRUD and availability; pickup slots; wallet; settings | Expo / React Native → iOS + Android, plus Expo web | **Yes** — `npm run web` runs `expo start --web`; `app.json` sets the web bundler; no maps or device-only screens | `apps/merchant-mobile/package.json` (scripts 6–13), `app.json` (26–29), `metro.config.js`, `src/app/(tabs)/dashboard.tsx`, `menu.tsx`, `slots.tsx`; `wiki/MultiServiceUX.md` line 88 ("Web dev mode: Expo web…") and `apps/backend/src/index.ts` (`:8083` origin) |
| `apps/admin-web` | Internal admins and operations staff | 20+ screens: users, drivers, trips, payments, pricing, promotions, cities, surge zones, settlements, payouts, support, ratings, audit log, feature flags, analytics, notifications | Desktop browser (Next.js 15) | **Yes, by design** — `npm run dev` runs `next dev -p 3000` | `apps/admin-web/package.json` (7–15), `src/app/(dashboard)/…` (22 route pages), `src/middleware.ts`, `src/lib/api-client.ts` |
| `apps/dispatcher-web` | Dispatch / operations team | Live operations map; active-ride panel; manual driver assignment; trip cancel; driver fleet; alerts; surge zones; broadcast composer; reports | Desktop browser (Next.js 15 + MapLibre GL) | **Yes, by design** — `npm run dev` runs `next dev -p 3010` | `apps/dispatcher-web/package.json` (6–12), `src/app/page.tsx`, `src/components/dispatch-map.tsx`, `src/lib/socket-client.ts`, `src/lib/api-client.ts` |

All five clients talk to the same two servers: the Fastify REST API on port **3001** and the Socket.IO server on port **3002** (`apps/backend/src/index.ts` lines 72–73, 255–275). Roles in the database are `RIDER`, `DRIVER`, `ADMIN`, `DISPATCHER`, `MERCHANT` (`apps/backend/prisma/schema.prisma` lines 16–21).

Expo web is not an accident in this repo: the backend CORS allowlist explicitly includes Expo web origins (`http://localhost:3030`, `:3031`) and Expo Go ports (`:8081`–`:8083`), plus the Next.js ports (`:3000`, `:3010`, `:4000`–`:4002`) in `apps/backend/src/index.ts` lines 120–135. Rider and driver storage code also has `Platform.OS === 'web'` fallbacks to `localStorage` (`apps/rider-mobile/src/lib/api-client.ts` 39–60, `apps/driver-mobile/src/lib/secure-storage.ts`).

## 2. Can real-world ride use cases run in web-based rendering?

Three different questions hide in one:

1. **Can the browser show the app and talk to the backend?** Yes for all five frontends.
2. **Can a person do the job from a browser?** Yes for riders, dispatchers, admins and merchants; for drivers, yes only while the browser tab stays open and visible.
3. **Can a driver leave the house with only a browser?** Not reliably today. A phone locks its screen and suspends background tabs; the browser then stops GPS and the live socket. No push, no offline queue and no background location task exist in this repo.

| Use case | Works in a web browser? | Why |
|---|---|---|
| Rider books a ride (pickup, destination, fare, confirm) | ✅ Yes | Ordinary forms plus REST; the map draws through the MapLibre web replacement; browser location works with permission while the page is open (`apps/rider-mobile/src/app/(tabs)/request-ride.tsx`, `home.tsx`; `apps/backend/src/routes/trip.routes.ts` `POST /`) |
| Rider follows the trip, chats, rates, pays by wallet or cash | ✅ Yes, while the tab is open | Socket.IO and REST both work in a browser (`trip-tracking.tsx` lines 303–468); only notifications while the tab is closed are missing |
| Dispatcher watches the map, assigns, cancels, broadcasts, edits zones, reads reports | ✅ Yes | This is already a browser product: Next.js + MapLibre + Socket.IO (`apps/dispatcher-web/src/app/page.tsx`, `components/dispatch-map.tsx`, `lib/socket-client.ts`) |
| Admin manages users, drivers, trips, money and configuration | ✅ Yes | This is already a browser product (`apps/admin-web/src/app/(dashboard)/…`) |
| Merchant manages orders, menu and pickup slots | ✅ Yes | Expo web runs the merchant app; nothing in it needs a phone (`apps/merchant-mobile/package.json`, `src/app/(tabs)/…`) |
| Driver logs in, goes online, receives an offer, accepts, arrives, starts with the rider's PIN, completes | ✅ Yes, while the tab is visible | Same REST/socket API as the phone; a full lifecycle has been driven in a browser (`driver-mobile/src/app/(tabs)/dashboard.tsx`, `active-trip.tsx`; `wiki/log.md` :8082). The backend enforces the PIN on `POST /trips/:id/start` (`trip.routes.ts` line 733) |
| Driver keeps GPS and offers alive with the screen locked / tab in the background | ❌ No | Mobile browsers suspend background tabs. The driver app streams location every 5 s only while the dashboard is mounted (`dashboard.tsx` lines 122–154); no background-location task exists anywhere (`TaskManager`, `startLocationUpdatesAsync` — no matches in `apps/`) |
| Push notification for a new offer | ❌ Not today | `expo-notifications` is installed in the driver app but never imported in its source; the backend can send FCM only when `FCM_SERVER_KEY` is configured (`apps/backend/src/services/notification.service.ts`). Browser push additionally needs a service worker and VAPID keys — neither exists in the repo |
| Offline / poor-network queue for accept, arrive, complete | ❌ No | No offline queue or network-state handling in the clients; the API client retries GETs only (`rider-mobile/src/lib/api-client.ts` 250–289). The backend does have an idempotency hook (`registerIdempotencyHook`, `apps/backend/src/index.ts` line 233) that a future queue could reuse |
| App-store install / icon on the home screen | ⚠️ Partial (PWA needs work) | No web manifest or service worker exists; app stores require native builds (`eas build` scripts exist only in `apps/driver-mobile/package.json` lines 10–11) |
| Camera / QR scan | ⚠️ Possible, not built | Browsers can use a camera on HTTPS with permission, but no camera or QR scanner code exists in any app; `expo-image-picker` is declared in the rider/driver packages but never imported |
| Turn-by-turn navigation | ⚠️ Partial | The driver app hands off to an external navigation app with a `geo:` link (`active-trip.tsx` lines 386–400); desktop browsers cannot open that link, and in-app navigation is still a proposal (ADR-0020 in `wiki/MapsServiceProposal.md`, `wiki/DecisionLog.md` line 325) |

Legend: ✅ works today · ⚠️ partly, or needs new work · ❌ not reliably.

## 3. Under the hood: a browser is a window into the same server

The browser does not contain the matching logic or the fare rules. It sends a request ("book this ride") and draws the answer. The phone app does exactly the same thing.

```
      FRONTENDS (different shells, same API)                    BACKEND                        DATA

 ┌──────────────────────────────┐
 │ Phone app (React Native)     │──┐
 ├──────────────────────────────┤  │   HTTPS / REST                 ┌──────────────────────────┐
 │ Browser tab (Expo web)       │──┼───────────────────────────────►│ Fastify API  :3001       │──► PostgreSQL
 │ Admin / Dispatcher (Next.js) │  │                                │ auth, trips, fares,      │    (Prisma: trips,
 └──────────────────────────────┘  │                                │ wallet, drivers, admin   │     users, drivers,
                                   │                                └──────────────────────────┘     payments)
                                   │   WebSocket (Socket.IO)
                                   └───────────────────────────────►┌──────────────────────────┐
                                                                    │ Socket.IO server :3002   │──► Redis
                                                                    │ offers, locations,      │    (live driver
                                                                    │ trip status, chat      │     positions, queues,
                                                                    └───────────┬──────────────┘     cache)
                                                                                │
                                                                    ┌───────────▼──────────────┐
                                                                    │ BullMQ workers            │
                                                                    │ matching, negotiation,    │
                                                                    │ notifications, billing    │
                                                                    └──────────────────────────┘
```

Evidence: `apps/backend/src/index.ts` (REST routes 195–230, Socket.IO 260–275, workers 277–288), `apps/backend/src/realtime/socket.handlers.ts`.

What this means in plain words:

- **Business logic is shared.** The same backend decides which driver is nearest, what a ride costs, whether a trip may start, and who gets paid. A browser and a phone are just two screens asking the same server.
- **The difference is the device, not the logic.** A browser tab can draw the map, take clicks, and hold a WebSocket while it is open. It cannot keep running when the phone sleeps, and it has no app-store identity.
- **Roles are the same everywhere.** The JWT (a signed login token) carries the user role, so the same API serves a rider in one tab, a dispatcher in another and a driver on a phone.

How a driver's action travels while the tab is open:

```
 Driver browser tab
   │ navigator.geolocation every 5 s  (dashboard.tsx)
   ├── socket "driver:location" ──► Redis GEO + driver row ──► rider map / dispatcher map
   │
   │◄── socket "trip:offer" ──────── matching worker picks the nearest online driver
   ├── POST /api/v1/trips/:id/accept  (or socket "trip:accept")
   ├── POST /api/v1/trips/:id/arrive
   ├── POST /api/v1/trips/:id/start   { pin }   ← PIN shown on the rider's phone
   └── POST /api/v1/trips/:id/complete ──► fare, wallet ledger, rating
```

Where a browser stops, compared with the same screens in a tab:

```
 Rider in a browser        book · map · track · chat · pay · rate          ✅ works
 Dispatcher / Admin        map · assign · cancel · broadcast · CRUD        ✅ works
 Merchant in a browser     orders · menu · slots                          ✅ works
 Driver in a browser       login · online · offer · trip · earnings      ✅ while the tab stays open
 Driver on the road        background GPS · push offer · offline queue    ❌ not in this repo yet
```

## 4. Already supported vs. would need work

| Capability | Already in the repo | Would need work |
|---|---|---|
| Every frontend renders in a browser | Yes: Expo web scripts (`rider`, `merchant`), Metro web aliases (`rider`, `driver`), Next.js dev servers (`admin`, `dispatcher`); documented browser passes in `wiki/log.md` | A `web` script for `driver-mobile` (one line), a documented browser URL per app, and a PWA shell if installability is wanted |
| Same backend for web and phone | Yes: one REST API, one Socket.IO server, one database; CORS allowlist already names web origins | Nothing |
| Rider booking, tracking, chat, rating in a browser | Yes (screens and API calls exist; browser passes in the wiki) | Push notifications while the tab is closed; a web push channel |
| Dispatcher and admin consoles | Yes, they are web-only products | Nothing for a pilot |
| Merchant console in a browser | Yes | Nothing |
| Driver lifecycle in a browser | Yes while the tab is visible (offer → accept → arrive → PIN start → complete) | Keep-awake, push, offline queue, background-location strategy |
| Push notifications | Backend has FCM/SMS/email channels with honest SKIPPED records when unconfigured; `expo-notifications` is installed | Client registration and handling in the driver/rider apps; a web-push channel (service worker + VAPID) for browsers |
| Background GPS | Nothing yet (foreground only, every 5 s while the screen is open) | Native: `expo-task-manager` + background permission + Android foreground service. Browser: not solvable; must accept "tab visible" |
| Offline queue | Backend idempotency hook exists | A client-side queue (IndexedDB/local storage) that replays accept/arrive/complete with idempotency keys |
| Camera / QR | Nothing | `expo-image-picker`/camera code and a QR scanner library |
| In-app turn-by-turn | External navigation handoff only | ADR-0020 phases B–D (Valhalla instructions, navigation SDK, offline tiles) |

## 5. Practical path

| Surface | Use the browser? | Use a native build? | Reason |
|---|---|---|---|
| Admin console (`admin-web`) | **Yes, primary** | No | It is a desktop back-office product |
| Dispatcher console (`dispatcher-web`) | **Yes, primary** | No | Live map + assignment work fine in a desktop browser |
| Merchant (`merchant-mobile`) | **Yes, primary** for a pilot | Optional | No device-only features |
| Rider (`rider-mobile`) | **Yes for demo, QA and browser testing** | **Yes for real riders** | Booking and tracking work in a tab; push while the app is closed is a phone feature |
| Driver (`driver-mobile`) | **Yes for staging, demos and automated tests on a laptop** | **Yes for field driving** | A locked phone suspends the tab; there is no push or offline queue |

To make a browser-based driver mode acceptable for a pilot, add (in rough order of importance):

1. **Keep-awake + an explicit "keep this tab open" contract.** Use the Screen Wake Lock API while the driver is online, and show a loud warning when the tab becomes hidden. Without this the driver silently stops receiving offers.
2. **Web Push or a guaranteed fallback.** Add a service worker with Web Push (VAPID keys) and a matching backend delivery channel; keep SMS (Twilio is already integrated when configured) as the fallback for a missed offer.
3. **Foreground GPS hardening.** Use `watchPosition` with high accuracy, handle permission denial, and re-send the last position after every reconnect (the socket store already re-registers the last location on connect in `driver-store.ts` lines 180–189).
4. **Offline action queue.** Store accept/arrive/complete in IndexedDB with an idempotency key per action, and replay when the connection returns; the backend's idempotency hook makes replays safe.
5. **HTTPS and allowed origins.** Geolocation, camera and microphone only work in a secure context (localhost is exempt in development); add the pilot origin to the CORS list in `apps/backend/src/index.ts`.
6. **A PWA shell (optional).** A web manifest, icons and a service worker so the driver can add the page to the home screen and launch it full-screen.
7. **Browser-safe navigation and call links.** Replace the `geo:` handoff with an `https://maps.google.com/?q=lat,lng` link (or platform-specific links), because desktop browsers ignore `geo:`.
8. **A real-phone battery/network test.** The Playwright setup (`playwright.config.ts`, `tests/e2e/`) already automates browser flows; it should be extended with a "tab hidden / network lost" scenario before trusting a pilot.

For the native driver path, the missing pieces are the same ones a phone solves better: wire `expo-notifications` to the backend device-token route, add background location with a visible Android foreground-service notification, and add an offline queue.

## Summary of findings

- All five frontends can render in a browser today: rider and merchant have Expo web scripts, driver has the web bundler and a MapLibre web map alias (just no script), and admin/dispatcher are Next.js web apps; the backend CORS list already allows the web origins.
- Real ride use cases are fully browser-ready for rider booking/tracking, dispatcher operations, admin and merchant work, and the driver lifecycle works in a browser only while the tab stays open; background GPS, push offers, offline queue and installability are not in the repo.
- The business logic is already shared under the hood (one Fastify API on :3001, one Socket.IO server on :3002, PostgreSQL + Redis), so a browser driver pilot needs web push, keep-awake, foreground-GPS hardening and an idempotent offline queue, while field driving should stay on native builds.
