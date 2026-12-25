# UberCole Frontend Screens & APIs

_Inventory date: 2026-12-15 · Scope: five frontends + backend route catalogue_

This document is a complete map of the UberCole frontends: every screen (route) in the rider, driver and merchant mobile apps and the admin and dispatcher web apps, what the user does there, which backend APIs the screen calls, which realtime events it uses, and who is allowed there. It was produced by reading every route file under `apps/rider-mobile/src/app`, `apps/driver-mobile/src/app`, `apps/merchant-mobile/src/app`, `apps/admin-web/src/app` and `apps/dispatcher-web/src/app`, and by checking every API path against `apps/backend/src/routes/*.routes.ts` (registered in `apps/backend/src/index.ts`). Nothing was changed, started or installed. In the tables, API paths omit the shared `/api/v1` prefix (for example `GET /trips` means `GET /api/v1/trips`); the few exceptions are written in full. Role means the product role the screen is built for: the backend is the real gatekeeper, and no mobile or web app checks the role client-side (the admin and dispatcher middleware only check that a token exists). "Any signed-in user" marks screens whose APIs are only authenticated, not role-restricted.

---

## 0. The big picture

```
                         ┌──────────────────────────────────────────┐
                         │        UberCole backend (Fastify)         │
   Rider mobile  ──────▶ │  REST  http://localhost:3001/api/v1       │
   Driver mobile ──────▶ │  Realtime  Socket.IO  localhost:3002      │
   Merchant mobile ────▶ │  Postgres · Redis · BullMQ workers       │
   Admin web ──────────▶ │                                          │
   Dispatcher web ─────▶ └──────────────────────────────────────────┘
                                     ▲                ▲
                                     │                │
                         ┌───────────┴───┐    ┌───────┴─────────┐
                         │ Admin web     │    │ Dispatcher web  │
                         │ (ADMIN only)  │    │ (DISPATCHER +   │
                         └───────────────┘    │  ADMIN)         │
                                              └─────────────────┘
```

Realtime events found in the frontends:

| Direction | Event | Used by |
|---|---|---|
| Server → app | `trip:offer` | Driver |
| Server → app | `negotiation:offer`, `negotiation:chosen`, `negotiation:expired` | Driver |
| Server → app | `driver:location` | Rider (trip tracking), Dispatcher (map) |
| Server → app | `trip:status` | Rider (trip tracking), Dispatcher (dashboard) |
| Server → app | `match:found` | Rider (trip tracking) |
| Server → app | `message:new` | Rider and Driver (trip chat) |
| Server → app | `driver:status` | Dispatcher (driver list) |
| Server → app | `dispatch:alert` | Dispatcher (alerts) |
| App → server | `trip:join` | Rider and Driver (tracking, chat) |
| App → server | `driver:status`, `driver:location` | Driver |
| App → server | `trip:accept`, `trip:decline`, `trip:status` | Driver |

### Screen totals

| App | Platform | Screens (routes) | Notes |
|---|---|---|---|
| Rider mobile | Expo / React Native + expo-router | **31** | includes splash redirect, 3 auth screens, 27 tab-group screens |
| Driver mobile | Expo / React Native + expo-router | **19** | includes splash redirect, 1 auth screen, 17 tab-group screens |
| Merchant mobile | Expo / React Native + expo-router | **8** | includes splash redirect, 2 auth screens, 5 tab-group screens |
| Admin web | Next.js app router | **24** | login + 23 dashboard pages |
| Dispatcher web | Next.js app router | **8** | login + 7 operational pages |
| **Total** | | **90** | |

Tab groups: rider `(tabs)` shows Home, Trips, Orders, Wallet, Settings (+ Dev "Demo"); driver `(tabs)` shows Dashboard, Earnings, Trips, Quests, Settings; merchant `(tabs)` shows Dashboard, Menu, Slots, Wallet, Settings. Every other screen in those groups is registered with `href: null` and reached through an in-app link (or not reached at all — see §7).

---

## 1. Rider mobile (`apps/rider-mobile`)

Route root: `apps/rider-mobile/src/app`. The rider app is the "super app": ride booking, fare bargaining, food, grocery, courier, roadside, scooter, shared rides, wallet, support and safety.

```
 first launch
     │
     ▼
 [OnboardingFlow] (component, not a route: 3 slides + permissions)
     │
     ▼
 index (splash) ──▶ login ──▶ register
     │               │
     │               └──▶ forgot-password (code → new password → login)
     ▼
 home ──▶ request-ride ──▶ trip-tracking ──▶ trip-summary ──▶ rate-driver ──▶ home
   │                          │
   │                          ├──▶ trip-chat ──▶ safety ──▶ call-history
   │                          └──▶ home (cancel)
   ├──▶ negotiate
   ├──▶ food / grocery / courier / roadside / fleet / shared-rides
   ├──▶ loyalty / promotions / notifications / orders
   └──▶ wallet / settings / support ──▶ chat-support
```

### 1.1 Onboarding & authentication

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/index` | Splash screen that sends the rider to home if signed in, otherwise to login. | none | none | Guest or Rider |
| Rider | `/(auth)/login` | Signs in with email or phone + password (dev builds auto-sign-in after 1.5 s). | `POST /auth/login` (via auth store); `POST /notifications/device-token` on success | none | Guest |
| Rider | `/(auth)/register` | Creates a rider account with name, email/phone and password. | `POST /auth/register` (role RIDER); `POST /notifications/device-token` on success | none | Guest |
| Rider | `/(auth)/forgot-password` | Requests a 6-digit reset code, then sets a new password. | `POST /auth/forgot-password`; `POST /auth/reset-password` | none | Guest |

### 1.2 Home & booking

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/home` | Super-app hub: live map, "Where to?" search, service tiles, resume card for an active trip or order, loyalty chip and live nearby counts. | `GET /fleet/vehicles/nearby`; `GET /merchants`; `GET /merchants/orders/me`; `GET /loyalty/me`; `GET /trips?status=active&limit=1` (store rehydrate). Also polls the **platform orchestrator** `GET http://localhost:8787/status` (not the backend). | none | Rider |
| Rider | `/(tabs)/request-ride` | Books a ride in three steps: choose pickup/destination (search, map tap, up to 2 stops), compare vehicle types with live fares, then confirm payment (cash or wallet), promo code and Now/Later time. | `GET /maps/geocode`; `POST /pricing/estimate` (one per vehicle type); `POST /maps/route`; `POST /pricing/promo/validate`; `POST /trips` | none | Rider |
| Rider | `/(tabs)/fare-estimate` | Manual fare calculator: type coordinates and a vehicle type to see the full breakdown. **Unreachable** (no link to it). | `POST /pricing/estimate` | none | Rider |
| Rider | `/(tabs)/negotiate` | Name-your-price flow: fetch the minimum floor, post an offer, watch driver responses every 3 s, accept a response (creates a trip) or withdraw. | `GET /negotiation/floor`; `POST /negotiation/offers`; `GET /negotiation/offers/:id`; `POST /negotiation/offers/:id/accept`; `POST /negotiation/offers/:id/withdraw` | none (polling) | Rider |

### 1.3 Active trip

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/trip-tracking` | Tracks the live trip: searching → driver en route → arrived (pickup PIN) → in progress → completed; shows driver/car, ETA, route, cancel, call and message. | `GET /trips/:id` (every 3 s); `POST /maps/route`; `POST /trips/:id/cancel` | `trip:join` (emit); `driver:location`, `trip:status`, `match:found` (listen) | Rider |
| Rider | `/(tabs)/trip-chat` | In-trip hub: text chat with the driver, in-app voice call (answer/end), AI-assisted replies, SOS and voice-note recording during a call. | `GET /trips/:id`; `GET /auth/me`; `GET /messages/conversation/:tripId` (every 4 s); `POST /messages/conversation/:tripId/send`; `GET /calls/history`; `POST /calls`; `POST /calls/:id/answer`; `POST /calls/:id/end`; `POST /calls/:id/recording` (voice note); `POST /chat/assist`; `POST /sos` | `trip:join` (emit); `message:new` (listen) | Rider |
| Rider | `/(tabs)/call-history` | Lists past in-app calls with status, duration and recording marker. | `GET /calls/history` | none | Rider |
| Rider | `/(tabs)/safety` | Safety toolkit: big SOS button (creates a backend SOS event then dials 17), share-trip sheet, emergency call, call history. | `POST /sos` | none | Rider |

### 1.4 Post-trip

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/trip-summary` | Post-trip receipt: map, route, fare breakdown, payment method/status, in-app receipt and a "rate driver" prompt. | `GET /trips/:id` | none | Rider |
| Rider | `/(tabs)/rate-driver` | Rates the driver (stars + compliments + comment) and can tip from the wallet. | `GET /trips/:id`; `POST /trips/:id/rate`; `POST /trips/:id/tip` | none | Rider |

### 1.5 History & orders

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/trip-history` | Lists past trips newest-first with All/Completed/Cancelled filters and pull-to-refresh. | `GET /trips?limit=50` | none | Rider |
| Rider | `/(tabs)/trip-detail` | Read-only detail of one past trip: map, driver, fare, then "Support" or "Rebook" (pre-fills the same route). | `GET /trips/:id` | none | Rider |
| Rider | `/(tabs)/orders` | Unified orders feed for food/grocery with status chips, plus a shortcut to ride history. | `GET /merchants/orders/me` (every 10 s) | none | Rider |

### 1.6 Money & rewards

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/wallet` | Shows balance and transactions; requests a cash top-up (confirmed later by an admin) and lists top-up requests. | `GET /wallet`; `GET /wallet/topups`; `POST /wallet/topup` | none | Rider (any signed-in user) |
| Rider | `/(tabs)/promotions` | Checks a promo code and displays it as an Active/Expired card. | `GET /promotions/lookup/:code` | none | Rider (any signed-in user) |
| Rider | `/(tabs)/loyalty` | Shows the rider's loyalty tier, 30-day stats and benefits. The heatmap row is a dead button (`onPress={() => void undefined}`). | `GET /loyalty/me` (every 20 s) | none | Rider (any signed-in user) |

### 1.7 Notifications, account & support

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/notifications` | Lists notifications, marks one or all as read, pull-to-refresh. | `GET /notifications?limit=50`; `POST /notifications/:id/read`; `POST /notifications/mark-all-read` | none | Rider (any signed-in user) |
| Rider | `/(tabs)/settings` | Profile header, language (AR/EN/FR), light/dark/system theme, push/SMS/email preferences, links to wallet, notifications, promotions, support, chat support, safety, and logout. Saved Places/Edit profile/Privacy show "coming soon". | `GET /notifications/preferences`; `PUT /notifications/preferences`; `POST /auth/logout` (store); `DELETE /notifications/device-token` (store) | none | Rider |
| Rider | `/(tabs)/support` | Searchable FAQ help centre grouped by topic; "Contact support" opens chat support. | none (static content) | none | Rider |
| Rider | `/(tabs)/chat-support` | Opens a support ticket conversation, sends replies, or starts a new ticket from a quick reply. | `GET /support/tickets`; `GET /support/tickets/:id`; `POST /support/tickets`; `POST /support/tickets/:id/reply` | none | Rider (any signed-in user) |

### 1.8 Extra services

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/shared-rides` | Searches shared-ride departures by city/date/seats, books seats with cash, and lists own bookings. | `GET /cities`; `GET /shared-routes/search`; `GET /shared-rides/bookings/mine`; `POST /shared-rides/departures/:id/bookings` | none (polling 4 s) | Rider |
| Rider | `/(tabs)/courier` | Sends a parcel (weight, cash-on-delivery amount, addresses) and tracks its deliveries every 4 s. | `GET /deliveries`; `POST /deliveries` | none (polling 4 s) | Rider |
| Rider | `/(tabs)/food` | Browses active restaurants, opens a menu, builds a cart and places a cash-on-delivery order. | `GET /merchants`; `POST /merchants/:id/orders` | none (polling 8 s) | Rider |
| Rider | `/(tabs)/grocery` | Browses grocery stores, picks a capacity-checked pickup slot, builds a cart and places a cash-on-delivery order. | `GET /merchants?kind=GROCERY`; `GET /merchants/:id`; `POST /merchants/:id/orders` | none | Rider |
| Rider | `/(tabs)/roadside` | Requests roadside help (tire, jump start, fuel, lockout, towing, mechanic) and tracks the job. | `GET /services/jobs/mine`; `POST /services/jobs` | none (polling 4 s) | Rider |
| Rider | `/(tabs)/fleet` | Finds nearby scooters, unlocks one (wallet fee), rides with a minute counter, ends the ride. | `GET /fleet/rides/active`; `GET /fleet/vehicles/nearby`; `POST /fleet/vehicles/:id/unlock`; `POST /fleet/rides/:id/end` | none (polling 3–5 s) | Rider |

### 1.9 Developer tools

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Rider | `/(tabs)/demo-control` | Dev-only panel that triggers demo scenarios across personas. Visible only when `__DEV__`. | Platform orchestrator `POST http://localhost:8787/control` (not the backend) | none | Developer |

**Rider total: 31 screens.** Non-route flows: first-launch onboarding is rendered by `src/app/_layout.tsx` from `src/components/onboarding/OnboardingFlow.tsx` (3 slides + location/notification permissions); the location search sheet (`src/components/booking/LocationSearchSheet.tsx`) is part of request-ride.

---

## 2. Driver mobile (`apps/driver-mobile`)

Route root: `apps/driver-mobile/src/app`. The driver app covers going online, receiving offers, running a trip, chat/calls/SOS, earnings, quests, vehicle, schedule, ratings, deliveries/roadside jobs and shared rides.

```
 login ──▶ dashboard ──▶ incoming-request ──▶ active-trip ──▶ dashboard
             │  (socket offer card)   │            │
             │                        └──▶ trip-chat
             ├──▶ negotiation-offer ──▶ active-trip
             ├──▶ jobs / shared-rides
             ├──▶ earnings ──▶ (wallet redirect)
             ├──▶ trips / quests
             └──▶ settings ──▶ vehicle / schedule / ratings / notifications / support
```

### 2.1 Authentication & home

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Driver | `/index` | Splash redirect to dashboard when signed in, otherwise login. | none | none | Driver |
| Driver | `/(auth)/login` | Signs in with email + password; re-creates the driver socket afterwards. | `POST /auth/login`; `POST /notifications/device-token` | socket connects (`initDriverSocket`) | Driver |
| Driver | `/(tabs)/dashboard` | Driver home: online/offline switch, today's earnings, wallet balance, rating, suspension banner, active-trip card, socket ride offer, negotiation card and service shortcuts. | `GET /drivers/me/earnings?period=daily`; `GET /wallet`; `GET /drivers/me`; `GET /drivers/me/suspension`; `GET /trips?status=active`; `PATCH /drivers/me`; `GET /loyalty/me` | `driver:status`, `driver:location` (emit); `trip:offer`, `negotiation:offer`, `negotiation:chosen`, `negotiation:expired` (listen, via store) | Driver |

### 2.2 Ride flow

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Driver | `/(tabs)/incoming-request` | Full-screen ride offer with 30 s countdown, fare, distance and Accept/Decline. **Unreachable from the UI** (nothing links to it; the dashboard shows the offer inline instead). | `POST /trips/:tripId/accept` on accept (via store) | `trip:offer` (listen); `trip:accept`, `trip:decline` (emit) | Driver |
| Driver | `/(tabs)/active-trip` | Runs the trip lifecycle: navigate to pickup, "I've arrived", enter rider PIN to start, mark stop arrivals, complete trip, rate the rider. | `GET /trips?status=active` (every 4 s); `POST /maps/route`; `POST /trips/:id/arrive`; `POST /trips/:id/sim-advance` (dev only); `POST /trips/:id/start`; `POST /trips/:id/complete`; `POST /trips/:id/rate`; `POST /trips/:id/stops/:stopId/arrive`; `POST /sos` | `trip:status` (emit as a fallback for ARRIVED) | Driver |
| Driver | `/(tabs)/negotiation-offer` | Shows an incoming fare offer; accepts the offered amount or sends a counter; jumps to the active trip when chosen. | `POST /negotiation/offers/:id/accept`; `POST /negotiation/offers/:id/counter` | `negotiation:offer`, `negotiation:chosen`, `negotiation:expired` (listen, via store) | Driver |
| Driver | `/(tabs)/trip-chat` | Chat with the rider, in-app call (answer/end), AI assist, SOS and call voice-note recording. Mirrors the rider chat screen. | `GET /auth/me`; `GET /trips/:id`; `GET /messages/conversation/:tripId`; `POST /messages/conversation/:tripId/send`; `GET /calls/history`; `POST /calls`; `POST /calls/:id/answer`; `POST /calls/:id/end`; `POST /calls/:id/recording`; `POST /chat/assist`; `POST /sos` | `trip:join` (emit); `message:new` (listen) | Driver |

### 2.3 Earnings & activity

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Driver | `/(tabs)/earnings` | Period earnings (day/week/month), wallet balance, withdraw-to-bank form, transaction ledger. | `GET /drivers/me/earnings?period=daily` (also weekly/monthly); `GET /wallet`; `POST /wallet/withdraw` | none | Driver |
| Driver | `/(tabs)/wallet` | Redirect shim to earnings. **Unreachable** (no link pushes it). | none | none | Driver |
| Driver | `/(tabs)/trips` | Trip history with Day/Week/Month filter, completed/earned totals and status cards. | `GET /trips?limit=100` | none | Driver |
| Driver | `/(tabs)/quests` | Lists active quests with progress bars and claims completed bonuses into the wallet. | `GET /quests/me`; `POST /quests/:id/claim` | none | Driver |

### 2.4 Account & vehicle

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Driver | `/(tabs)/vehicle` | Shows the active vehicle, document statuses (verified/pending/expired) and registers another vehicle. There is no upload action. | `GET /drivers/me`; `POST /drivers/me/vehicles` | none | Driver |
| Driver | `/(tabs)/schedule` | Weekly availability grid, online toggle, auto-accept and max-pickup preferences; saves enabled slots. Saved slots are not loaded back on open. | `POST /drivers-ext/schedule` | none | Driver |
| Driver | `/(tabs)/ratings` | Average rating, star histogram and recent rider feedback. | `GET /ratings/me` | none | Driver |
| Driver | `/(tabs)/notifications` | Lists notifications, marks one or all read. | `GET /notifications?limit=50`; `POST /notifications/:id/read`; `POST /notifications/mark-all-read` | none | Driver (any signed-in user) |
| Driver | `/(tabs)/support` | Help FAQs, a support-ticket form with category/priority and the driver's existing tickets. | `GET /support/tickets`; `POST /support/tickets` | none | Driver (any signed-in user) |
| Driver | `/(tabs)/settings` | Profile header, language, theme, links to earnings/vehicle/schedule/ratings/notifications/support, emergency call (dials 17) and logout. | `POST /auth/logout` (store); `DELETE /notifications/device-token` (store) | none | Driver |

### 2.5 Service jobs & shared rides

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Driver | `/(tabs)/jobs` | Courier/food deliveries and roadside jobs: takes an available job, then advances it (assign → pickup → deliver with COD, or assign → complete). | `GET /deliveries/available/list`; `POST /deliveries/:id/assign`; `POST /deliveries/:id/pickup`; `POST /deliveries/:id/deliver`; `GET /services/providers/me`; `POST /services/providers/register`; `GET /services/jobs/available/list`; `POST /services/jobs/:id/assign`; `POST /services/jobs/:id/complete` | none (polling 4 s) | Driver |
| Driver | `/(tabs)/shared-rides` | Publishes a collectif route + daily template, manages departures, views bookings, confirms per-rider cash, starts/completes a departure. | `GET /cities`; `POST /shared-routes`; `GET /drivers/me/vehicles`; `POST /shared-routes/:id/templates`; `GET /shared-rides/departures/mine`; `GET /shared-rides/departures/:id/bookings`; `POST /shared-rides/departures/:id/bookings/:bid/confirm-cash`; `POST /shared-rides/departures/:id/start`; `POST /shared-rides/departures/:id/complete` | none (polling 4 s) | Driver |

**Driver total: 19 screens.**

---

## 3. Merchant mobile (`apps/merchant-mobile`)

Route root: `apps/merchant-mobile/src/app`. The merchant app is the store-side console for food/grocery merchants: order inbox, menu, pickup slots, settlement wallet and settings.

```
 index ──▶ login / register ──▶ dashboard (orders)
                                  ├──▶ menu
                                  ├──▶ slots
                                  ├──▶ wallet (settlements + payouts)
                                  └──▶ settings
```

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Merchant | `/index` | Redirect to dashboard when signed in, otherwise login. | none | none | Merchant |
| Merchant | `/(auth)/login` | Signs in with email/phone + password. | `POST /auth/login`; `POST /notifications/device-token` | none | Guest |
| Merchant | `/(auth)/register` | Creates a merchant account (role MERCHANT). | `POST /auth/register` | none | Guest |
| Merchant | `/(tabs)/dashboard` | If no store exists, registers one (name, restaurant/grocery); otherwise shows today's orders/revenue/open count and the order inbox where the merchant accepts, marks ready or cancels orders. | `GET /merchants/me`; `GET /merchants/me/stats`; `GET /merchants/me/orders`; `POST /merchants`; `POST /merchants/me/orders/:id/accept`; `POST /merchants/me/orders/:id/ready`; `POST /merchants/me/orders/:id/cancel` | none (polling 5–15 s) | Merchant |
| Merchant | `/(tabs)/menu` | Lists menu items, toggles availability, adds new items with price/category. | `GET /merchants/me`; `POST /merchants/me/items`; `PATCH /merchants/me/items/:id` | none (polling 10 s) | Merchant |
| Merchant | `/(tabs)/slots` | Lists pickup slots and adds a weekday/time-window/capacity slot. | `GET /merchants/me`; `POST /merchants/:id/slots` | none (polling 10 s) | Merchant |
| Merchant | `/(tabs)/wallet` | Shows wallet balance, settled-order revenue, payout request (cash/bank), payout history and recent wallet transactions. | `GET /wallet`; `GET /merchants/me/settlements`; `GET /payouts/me`; `GET /wallet/transactions`; `POST /payouts` | none (polling 15 s) | Merchant |
| Merchant | `/(tabs)/settings` | Profile header, language and theme, logout. | `POST /auth/logout` (store); `DELETE /notifications/device-token` (store) | none | Merchant |

**Merchant total: 8 screens.**

---

## 4. Admin web (`apps/admin-web`)

Route root: `apps/admin-web/src/app`. Next.js app router, protected by `src/middleware.ts` (token-present check only); most data APIs are guarded server-side by `ADMIN`. Sidebar links are defined in `src/components/sidebar.tsx`.

```
 login ──▶ dashboard (/)
             ├── analytics
             ├── users (drawer: edit / suspend / lift / ban / unban)
             ├── drivers (all / pending approval / suspended; drawer)
             ├── trips (drawer; force assign / force cancel)
             ├── verification (approve / reject / revoke documents)
             ├── ratings ⚠ unreachable
             ├── support ⚠ unreachable
             ├── pricing / cities / surge-zones / promotions / loyalty
             ├── payments / settlements / payouts / merchants / wallet-topups
             ├── audit-log / feature-flags / admins / notifications
             └── settings ⚠ unreachable
```

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Admin | `/login` | Signs in with email + password (demo admin credentials prefilled). | `POST /auth/login` | none | Guest |
| Admin | `/(dashboard)` (`/`) | Platform overview: KPI cards, 7-day trip chart, recent trips with pagination. | `GET /admin/stats`; `GET /admin/analytics?range=7d`; `GET /admin/trips` | none (polling 30–60 s) | Admin |
| Admin | `/(dashboard)/analytics` | Range KPIs, payment/vehicle/status breakdowns and ingested analytics events. | `GET /admin/analytics?range=24h` (also 7d/30d); `GET /admin/analytics/events?limit=12` | none (polling 60 s) | Admin |
| Admin | `/(dashboard)/users` | Searches/filters all accounts; opens a drawer to edit, suspend (temporary/permanent), lift suspension, ban or unban. | `GET /admin/users`; drawer: `GET /admin/users/:id`, `PATCH /admin/users/:id`, `POST /admin/users/:id/suspend`, `POST /admin/users/:id/lift-suspension`, `POST /admin/users/:id/ban`, `POST /admin/users/:id/unban` | none | Admin |
| Admin | `/(dashboard)/drivers` | Driver directory; approves or rejects pending drivers; reviews suspended drivers and lifts suspensions; drawer shows performance, vehicles, documents. | `GET /admin/drivers`; `GET /admin/drivers/pending`; `POST /admin/drivers/:id/approve`; `GET /admin/drivers/suspended`; `POST /admin/drivers/:id/lift-suspension`; drawer: `GET /admin/drivers/:id`, `GET /admin/drivers/:id/performance`, `POST /admin/drivers/:id/suspend` | none | Admin |
| Admin | `/(dashboard)/trips` | Trip list with status filter; opens a read-only drawer; force-assigns an online driver or force-cancels a trip. | `GET /admin/trips`; `GET /dispatch/drivers`; `POST /dispatch/trips/:tripId/assign`; `POST /dispatch/trips/:tripId/cancel` | none | Admin |
| Admin | `/(dashboard)/verification` | Document verification queue with a document viewer; approves, rejects with a reason or revokes an approval. | `GET /verification/queue`; `POST /verification/:id/approve`; `POST /verification/:id/reject`; `POST /verification/:id/revoke` | none | Admin |
| Admin | `/(dashboard)/pricing` | Fare-rule table per vehicle type; creates, edits and deletes rules (surge cap slider). | `GET /pricing/rules`; `POST /pricing/rules`; `PUT /pricing/rules/:id`; `DELETE /pricing/rules/:id` | none | Admin |
| Admin | `/(dashboard)/cities` | Service-city list; adds a city and activates/deactivates it. | `GET /admin/cities`; `POST /admin/cities`; `PATCH /admin/cities/:id` | none | Admin |
| Admin | `/(dashboard)/surge-zones` | Surge-zone CRUD with multiplier slider, GeoJSON polygon and active toggle. | `GET /admin/surge-zones`; `POST /admin/surge-zones`; `PATCH /admin/surge-zones/:id`; `DELETE /admin/surge-zones/:id` | none | Admin |
| Admin | `/(dashboard)/promotions` | Promo-code CRUD with search/status filters, usage limits, validity window and vehicle restrictions; delete deactivates. | `GET /promotions`; `POST /promotions`; `PATCH /promotions/:id`; `DELETE /promotions/:id` | none | Admin |
| Admin | `/(dashboard)/loyalty` | Edits loyalty tiers for riders/drivers and works the SOS queue (acknowledge). | `GET /admin/loyalty/tiers`; `POST /admin/loyalty/tiers`; `GET /admin/sos`; `POST /admin/sos/:id/acknowledge` | none (SOS polling 8 s) | Admin |
| Admin | `/(dashboard)/payments` | Payment list with status/search filters and full refunds. | `GET /admin/payments`; `POST /admin/payments/:id/refund` | none | Admin |
| Admin | `/(dashboard)/settlements` | Settlement oversight KPIs, settled-delivery ledger, pays the sender their collected COD. | `GET /admin/settlement/overview`; `GET /admin/settlements`; `POST /admin/deliveries/:id/pay-sender` | none | Admin |
| Admin | `/(dashboard)/payouts` | Payout queue: confirms (debits wallet) or rejects merchant/courier cash-out requests. | `GET /admin/payouts`; `POST /admin/payouts/:id/confirm`; `POST /admin/payouts/:id/reject` | none | Admin |
| Admin | `/(dashboard)/merchants` | Merchant registry with order/revenue/commission; suspends/reactivates and edits commission. | `GET /admin/merchants`; `POST /admin/merchants/:id/suspend`; `PATCH /admin/merchants/:id/commission` | none | Admin |
| Admin | `/(dashboard)/wallet-topups` | Reviews cash top-up requests; confirms (credits rider wallet) or rejects with a reason. | `GET /admin/wallet-topups`; `POST /admin/wallet-topups/:id/confirm`; `POST /admin/wallet-topups/:id/reject` | none | Admin |
| Admin | `/(dashboard)/audit-log` | Searchable/filterable admin audit trail with expandable change payloads. | `GET /admin-ext/audit-logs` | none | Admin |
| Admin | `/(dashboard)/feature-flags` | Lists feature flags grouped by area and toggles them (optimistic update). | `GET /admin-ext/feature-flags`; `PUT /admin-ext/feature-flags/:flag` | none | Admin |
| Admin | `/(dashboard)/admins` | Read-only staff directory (admins/dispatchers) plus a static roles-and-permissions matrix. | `GET /admin/users?limit=200` | none | Admin |
| Admin | `/(dashboard)/notifications` | Composes a broadcast (role, account status, optional city), previews it and shows recent sends. | `GET /admin-ext/audit-logs?action=SEND_BROADCAST`; `GET /cities`; `POST /admin/notifications/broadcast` | none | Admin |
| Admin | `/(dashboard)/support` ⚠ no nav link | Ticket queue with thread viewer, reply and resolve. | `GET /support/tickets`; `GET /support/tickets/:id`; `POST /support/tickets/:id/reply`; `POST /support/tickets/:id/resolve` | none | Admin |
| Admin | `/(dashboard)/settings` ⚠ no nav link | Edits platform settings: commission, payout day, cancellation cap, maintenance mode, support contacts, currency/timezone. | `GET /admin/settings`; `PUT /admin/settings` | none | Admin |
| Admin | `/(dashboard)/ratings` ⚠ no nav link | Ratings moderation: all/low/flagged reviews, flags or permanently removes a review. | `GET /admin/ratings`; `POST /admin/ratings/:id/flag`; `DELETE /admin/ratings/:id` | none | Admin |

**Admin total: 24 screens** (login + 23 dashboard pages).

---

## 5. Dispatcher web (`apps/dispatcher-web`)

Route root: `apps/dispatcher-web/src/app`. Next.js app router, protected by `src/middleware.ts` (token-present check only). All `/dispatch/*` and `/dispatcher/*` APIs are guarded `DISPATCHER` or `ADMIN`; the SOS APIs allow both.

```
 login ──▶ live map (/)
             ├── drivers ──▶ assign / reassign driver
             ├── alerts ──▶ acknowledge SOS / dispatch alert
             ├── zones
             ├── broadcast
             ├── reports
             └── trips ⚠ unreachable (page needs ?id=, no nav link)
```

| App | Screen | What the user does there | Backend APIs it calls | Realtime events | Role(s) allowed |
|---|---|---|---|---|---|
| Dispatcher | `/login` | Signs in with email + password (demo dispatcher credentials prefilled). | `POST /auth/login` | none | Guest |
| Dispatcher | `/` (live map) | Live fleet console: map of active trips, metrics bar, active-rides panel with assign/reassign; selecting a trip draws its route. | `GET /trips?status=active`; `GET /dispatch/metrics`; map: `POST /maps/route`; driver picker: `GET /dispatcher/available-drivers`, `POST /dispatcher/assign`, `POST /dispatcher/reassign` | `trip:status` (listen); map: `driver:location` (listen) | Dispatcher / Admin |
| Dispatcher | `/drivers` | Real-time driver list with status filters, search and counts. | `GET /dispatch/drivers` | `driver:status` (listen) | Dispatcher / Admin |
| Dispatcher | `/alerts` | Live SOS queue plus dispatch alerts; acknowledges either kind. | `GET /admin/sos`; `POST /admin/sos/:id/acknowledge`; `GET /dispatch/alerts`; `POST /dispatch/alerts/:id/acknowledge` | `dispatch:alert` (listen) | Dispatcher / Admin |
| Dispatcher | `/zones` | Surge-zone editor: lists zones, creates a zone, toggles active, edits multiplier. | `GET /dispatch/zones`; `POST /dispatch/zones`; `PATCH /dispatch/zones/:id` | none | Dispatcher / Admin |
| Dispatcher | `/broadcast` | Composes a notification to drivers/riders/all with a live preview and sends it. | `POST /dispatch/broadcast` | none | Dispatcher / Admin |
| Dispatcher | `/reports` | 7/30-day shift reports: summary cards and a daily table. | `GET /dispatch/reports?days=7` (also 30) | none | Dispatcher / Admin |
| Dispatcher | `/trips` ⚠ no nav link | Trip detail by `?id=`: shows the trip, assigns an online driver or cancels it. Reachable only by direct URL. | `GET /dispatch/trips/:tripId`; `GET /dispatch/drivers?status=ONLINE`; `POST /dispatch/trips/:tripId/assign`; `POST /dispatch/trips/:tripId/cancel` | none | Dispatcher / Admin |

**Dispatcher total: 8 screens.**

---

## 6. Horizontal matrix — who can do what

Legend: ✓ = full capability in that app · ◐ = partial (view only, or one side of the action) · — = absent.

| Capability | Rider app | Driver app | Merchant app | Admin web | Dispatcher web |
|---|---|---|---|---|---|
| Sign up / sign in | ✓ | ✓ (login only) | ✓ | ✓ (login only) | ✓ (login only) |
| Book a ride | ✓ | — | — | ◐ (force-assign/cancel, no booking form) | ◐ (assign/reassign, cancel) |
| Negotiate a fare | ✓ (make offer) | ✓ (accept/counter) | — | — | — |
| Accept/decline a ride offer | — | ✓ | — | — | — |
| Track an active trip live | ✓ | ✓ | — | ◐ (trips list) | ✓ (fleet map) |
| Cancel a trip | ✓ | ✓ | — | ✓ (override) | ✓ (override) |
| Chat with the other party | ✓ | ✓ | — | — | — |
| In-app voice call | ✓ | ✓ | — | — | — |
| Trigger SOS | ✓ | ✓ | — | — | — |
| Acknowledge SOS | — | — | — | ✓ | ✓ |
| Rate the other party | ✓ (driver) | ✓ (rider) | — | ◐ (moderate) | — |
| Tip the driver | ✓ | ◐ (receives) | — | — | — |
| Pay cash | ✓ (choose) | ✓ (collects) | ✓ (COD orders) | — | — |
| Pay from wallet | ✓ | ✓ (earnings wallet) | ✓ (payouts) | ◐ (top-up confirm) | — |
| Top up wallet | ✓ (request) | — | — | ✓ (confirm/reject) | — |
| Withdraw / request payout | — | ✓ | ✓ | ✓ (approve/reject) | — |
| Trip receipt / history | ✓ | ✓ | ◐ (settled orders) | ✓ | ✓ |
| Order food or grocery | ✓ | ◐ (deliver) | ✓ (fulfil) | ◐ (merchant oversight) | — |
| Courier delivery | ✓ (send) | ✓ (deliver) | — | ◐ (settlement) | — |
| Roadside assistance | ✓ (request) | ✓ (provide) | — | — | — |
| Scooter rental | ✓ | — | — | — | — |
| Shared rides | ✓ (book) | ✓ (publish/drive) | — | — | — |
| Manage own vehicle | — | ✓ | — | — | — |
| Upload verification documents | — | — | — | ◐ (review only) | — |
| Approve/suspend drivers | — | — | — | ✓ | — |
| Manage users | — | — | — | ✓ | — |
| Pricing / promotions | ◐ (promo lookup) | — | — | ✓ | — |
| Surge zones | ◐ (sees fares) | ◐ (sees fares) | — | ✓ | ✓ |
| Broadcast notifications | — | — | — | ✓ | ✓ |
| Feature flags / audit log | — | — | — | ✓ | — |
| Cities / loyalty tiers | ◐ (tier view) | ◐ (tier view) | — | ✓ | — |
| Quests | — | ✓ (claim) | — | — (API exists, no UI) | — |
| Availability schedule | — | ✓ | — | — | — |
| Support tickets | ✓ | ✓ | — | ✓ | — |
| Notification inbox | ✓ | ✓ | — | ◐ (sends broadcasts) | — |
| SOS / alerts queue | ◐ (trigger) | ◐ (trigger) | — | ✓ | ✓ |
| Merchant menu / slots / orders | — | — | ✓ | ◐ (registry only) | — |
| Settlements / payouts | — | ◐ (withdraw) | ✓ (request) | ✓ (oversee) | — |

---

## 7. Gaps, duplicates and dead ends

### 7.1 Unreachable screens (exist as routes but nothing links to them)

| App | Screen | Why it is unreachable | Evidence |
|---|---|---|---|
| Rider | `/(tabs)/fare-estimate` | No `router.push`/`Link` targets it; registered with `href: null`. | `apps/rider-mobile/src/app/(tabs)/_layout.tsx:112` |
| Driver | `/(tabs)/incoming-request` | No link; the dashboard renders the offer inline instead. | `apps/driver-mobile/src/app/(tabs)/_layout.tsx:19` |
| Driver | `/(tabs)/wallet` | Redirect shim to earnings; no link pushes it. | `apps/driver-mobile/src/app/(tabs)/wallet.tsx:1-18` |
| Admin | `/(dashboard)/support` | Not in the sidebar `NAV`. | `apps/admin-web/src/components/sidebar.tsx:11-57` |
| Admin | `/(dashboard)/settings` | Not in the sidebar `NAV`. | same |
| Admin | `/(dashboard)/ratings` | Not in the sidebar `NAV`. | same |
| Dispatcher | `/trips` | Not in `NAV_ITEMS`; the page needs an `?id=` query parameter. | `apps/dispatcher-web/src/components/dispatcher-nav.tsx:9-16`; `trips/page.tsx:19` |

### 7.2 Duplicated screens (same job in more than one app)

| Job | Copies |
|---|---|
| Login | Rider, Driver, Merchant, Admin, Dispatcher (5 separate screens, same `POST /auth/login`) |
| In-trip chat + call + AI assist + SOS | Rider `trip-chat.tsx` and Driver `trip-chat.tsx` (near-identical, ~450 lines each) |
| Notifications inbox | Rider and Driver |
| Wallet / earnings | Rider wallet, Driver earnings (+ wallet shim), Merchant wallet |
| Support | Rider support + chat-support, Driver support, Admin support |
| Trip history | Rider trip-history, Driver trips, Admin trips, Dispatcher trips |
| Ratings | Rider rate-driver, Driver ratings, Admin ratings moderation |
| Settings | All five apps (admin settings is a platform-config page, the others are account menus) |
| Shared rides | Rider booking vs Driver publishing |
| Food/grocery | Rider ordering vs Merchant fulfillment |
| SOS | Rider safety/chat, Driver active-trip/chat, Admin loyalty page, Dispatcher alerts |
| Fare negotiation | Rider negotiate vs Driver negotiation-offer |

### 7.3 Missing screens / flow steps

**Rider**
- **Saved places:** Settings "Saved Places" routes to Home; there is no saved-places screen, although `apps/backend/src/routes/saved-places.routes.ts` and `user.routes.ts` expose the capability.
- **Edit profile / privacy:** both rows only show "… is coming soon" (`settings.tsx:94-101`).
- **Payment methods:** the row links to Wallet; there is no card or method management screen.
- **Receipt export:** "Download receipt" only toggles an on-screen receipt; no file is generated.
- **Order detail / tracking:** an order row jumps to the generic food or grocery screen; no per-order detail, cancel or tracking screen exists (the shared-ride booking DELETE endpoint also has no UI).
- **Scheduled rides:** a ride can be scheduled at booking, but there is no list/edit/cancel screen for scheduled rides.
- **Promotions:** only code lookup; no "my promos" list.
- **Referral / session management:** `POST /auth/apply-referral` and the `/auth/sessions*` endpoints have no screen.
- **Payments:** `payment.routes.ts` (`/payments/*`) has no screen at all.

**Driver**
- **Document upload:** the vehicle screen shows document statuses but cannot upload; `POST /drivers/me/documents` and `POST /verification/upload` exist in the backend.
- **Driver registration:** no sign-up screen; driver accounts come from seed/admin.
- **Wallet:** the wallet route is only a redirect to earnings.
- **Emergency screen:** Settings dials `17`; `POST /drivers-ext/emergency` has no UI.
- **Schedule loading:** the screen only POSTs slots; it never GETs the saved schedule.
- **Notification preferences / saved places:** no screens.
- **Quests admin:** driver-side claim exists; admin management of quests does not.

**Merchant**
- **Order detail:** no per-order screen (only the inbox list).
- **Store profile/settings:** no edit of store name/kind/status after onboarding (only language/theme/logout).
- **Slot management:** add only; no edit/deactivate.
- **Support / chat:** no merchant support screen.
- **Password reset:** no forgot-password screen in the merchant app.

**Admin**
- Three pages are unreachable (support, settings, ratings, §7.1).
- **Staff role management:** "Admins & Roles" is read-only; there is no create/edit role UI.
- **Quests admin:** `/admin/quests` CRUD exists but has no page.
- **Trust/fraud:** `trust.routes.ts` has no page.
- **Fleet admin:** parking zones and fleet vehicles endpoints have no page.
- **Merchant activation:** only suspend/commission; `POST /merchants/:id/activate` is unused.
- **SOS:** a queue list, not a map.
- **Shared rides:** no admin screen.
- **Cities:** only activate/deactivate; no full edit.

**Dispatcher**
- **Trips page** is unreachable from the nav.
- No driver approval/suspension, pricing/promotion editing, support, account settings or broadcast history.
- There is no sign-out control in the dispatcher UI (`dispatcher-nav.tsx` only has links and a theme toggle).
- The login screen does not check the role; a rider token would get past the middleware and then fail on the APIs.

### 7.4 Backend route files with no frontend caller

These capabilities exist in `apps/backend/src/routes` but no screen in any of the five frontends calls them.

| Route file | Prefix | Unused endpoints | Capability with no UI |
|---|---|---|---|
| `user.routes.ts` | `/api/v1/users` | `GET/PATCH /me`, `POST /me/change-password`, `GET/POST /me/saved-places`, `DELETE /me/saved-places/:id` | Profile edit, password change, saved places |
| `saved-places.routes.ts` | `/api/v1/places` | `GET/POST /`, `PATCH/DELETE /:id` | Saved places (a second implementation) |
| `payment.routes.ts` | `/api/v1/payments` | `POST /charge`, `POST /:tripId/confirm`, `GET /pending`, `GET /:tripId`, `POST /:tripId/refund` | In-app payment charge/confirm/refund |
| `google-maps.routes.ts` | `/api/v1/google` | `GET /maps/config`, `GET /places/autocomplete`, `GET /places/details`, `GET /geocode` | Google Maps/Places proxy (the apps use local maps) |
| `trust.routes.ts` | `/api/v1/admin` | `GET /trust/drivers`, `GET /trust/drivers/:id`, `POST /trust/drivers/:id/scan`, `POST /trust/scan` | Trust/fraud scanning |
| `auth.routes.ts` (part) | `/api/v1/auth` | `GET /sessions`, `DELETE /sessions/:id`, `POST /sessions/revoke-others`, `POST /sessions/revoke-all`, `POST /apply-referral` | Session management, referrals |
| `quest.routes.ts` (part) | `/api/v1` | `GET/POST/PATCH/DELETE /admin/quests*` | Admin quest management |
| `fleet.routes.ts` (part) | `/api/v1` | `GET /fleet/parking-zones`, `POST/PATCH/DELETE /fleet/admin/parking-zones*`, `GET/POST /fleet/admin/vehicles` | Fleet admin |
| `verification.routes.ts` (part) | `/api/v1/verification` | `GET /my-documents`, `POST /upload`, `GET /status/:driverId` | Driver-side upload/status |
| `driver.routes.ts` (part) | `/api/v1/drivers` | `GET /me/performance`, `GET /me/pending-payments`, `POST /me/documents`, `PATCH /me/active-vehicle` | Driver document upload, active vehicle switch |
| `driver-extended.routes.ts` (part) | `/api/v1/drivers-ext` | `GET /schedule`, `POST /emergency` | Schedule read-back, emergency |
| `admin-extended.routes.ts` (part) | `/api/v1/admin-ext` | `GET /audit-logs/verify`, `GET /feature-flags/public` | Audit-chain verification, public flags |
| `promotion.routes.ts` (part) | `/api/v1/promotions` | `POST /validate` | Promo validation (rider uses `/pricing/promo/validate`) |
| `pricing.routes.ts` (part) | `/api/v1/pricing` | `GET /surge-zones` | Surge zones (admin uses `/admin/surge-zones`) |
| `loyalty.routes.ts` (part) | `/api/v1` | `GET /maps/heatmap` | Loyalty heatmap (button is a no-op) |
| `notification.routes.ts` (part) | `/api/v1/notifications` | `GET /unread-count` | Unread badge |
| `rating.routes.ts` (part) | `/api/v1/ratings` | `GET /user/:userId` | Public rating lookup |
| `messaging.routes.ts` (part) | `/api/v1/messages` | `GET /unread` | Unread message count |
| `communications.routes.ts` (part) | `/api/v1` | `GET /sos/me` | My SOS history |
| `analytics.routes.ts` (part) | `/api/v1` | `POST /analytics/events` | Client event ingestion (admin list is used) |
| `shared-rides.routes.ts` (part) | `/api/v1` | `GET /shared-routes/:id/departures`, `POST /shared-routes/:id/departures/:templateId/materialize`, `POST /shared-rides/gathering`, `DELETE /shared-rides/departures/:id/bookings/:bid` | Departure browse, manual materialize, whole-vehicle gathering, booking cancel |
| `support.routes.ts` (part) | `/api/v1/support` | `POST /tickets/:id/close` | Ticket close (resolve is used) |
| `trip.routes.ts` (part) | `/api/v1/trips` | `POST /cleanup-active`, `POST /:id/sim-assign` | Dev cleanup / simulator assign |
| `delivery.routes.ts` (part) | `/api/v1/deliveries` | `GET /:id`, `POST /:id/cancel` | Delivery detail and cancel |
| `car-services.routes.ts` (part) | `/api/v1/services` | `GET /catalog` | Service catalogue (labels are hardcoded) |
| `food.routes.ts` (part) | `/api/v1` | `POST /merchants/:id/activate` | Admin merchant activation |
| `admin.routes.ts` (part) | `/api/v1/admin` | `GET /audit-log` | Audit log (admin uses `/admin-ext/audit-logs`) |
| `city.routes.ts` (part) | `/api/v1/cities` | `GET /:id` | City detail |
| `health.routes.ts` | `/health` | `GET /live`, `GET /ready` | Ops only, not a user capability |

### 7.5 Screens calling APIs that do not exist (broken links)

**None found.** Every path used by a screen (including the multi-line calls, e.g. `GET /maps/geocode`, `POST /shared-rides/departures/:id/bookings/:bid/confirm-cash`) exists in `apps/backend/src/routes`. Two screens intentionally call a **non-backend** helper service instead: Rider Home and Demo Control use the platform orchestrator at `http://localhost:8787` (`/status`, `/control`), which is not part of `apps/backend`.

### 7.6 Auth and role notes

- No frontend enforces the role. Admin and dispatcher middleware only check that a token cookie exists; the mobile apps only gate on "user is signed in". The backend `authorize()` guard is the real boundary.
- Most admin data pages are backed by `ADMIN`-only routes (for example `GET /verification/queue` is `authorize(['ADMIN'])`, despite the admin page's matrix implying dispatchers can review documents). Some admin pages call merely authenticated endpoints (support tickets, drivers/vehicles list).
- Dispatcher pages are backed by `DISPATCHER`/`ADMIN` routes; SOS is `ADMIN`/`DISPATCHER`.
- All five login screens prefill demo credentials; the rider login also auto-signs-in after 1.5 s in development (`login.tsx:39-51`).

---

## 8. Summary

Across 90 screens, every frontend API path resolves to a real backend route; the real gaps are unexposed backend capabilities and a handful of orphan pages.

1. **Totals:** Rider 31 · Driver 19 · Merchant 8 · Admin 24 · Dispatcher 8 = **90 screens**; 7 screens are unreachable from the UI (rider fare-estimate, driver incoming-request, driver wallet shim, admin support/settings/ratings, dispatcher trips).
2. **Five user-facing backend route files have no frontend caller at all** (`user`, `saved-places`, `payment`, `google-maps`, `trust`), and many others are partially unused (admin quests, fleet admin, driver document upload, sessions/referrals, heatmap, delivery detail/cancel).
3. **No broken API links were found**; the main realtime gaps are the merchant dashboard (polling only) and the rider home/booking screens (no driver-location subscription outside trip tracking).
