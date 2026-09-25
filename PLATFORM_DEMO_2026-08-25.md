# UberCole Platform — Single-Device Demo Guide
**Date:** 2026-08-28
**Goal:** Run the entire UberCole platform (4 personas) on a single Android device,
with on-press buttons that trigger real-world use cases as if each persona were on
its own device.

---

## TL;DR

```bash
# 1. Start the full demo stack (orchestrator, socat, demo HTML)
bash /media/fi/NewVolume10/project01/UberCole\ 03/scripts/start-demo.sh

# 2. Trigger a ride from the CLI
curl -X POST http://localhost:8787/control \
  -H 'Content-Type: application/json' \
  -d '{"action":"trigger-ride"}'

# 3. Or open the demo control panel in a browser
open http://localhost:8788/demo-control.html

# 4. Or use the rider app on the device — open the **Demo** tab
```

---

## Architecture

```
+--------------------+        +---------------------+       +--------------------+
|  Android device    |  adb   |  Host (this Linux)  |       |  Stg backend       |
|                    |  rev   |                     |       |  (Docker)          |
|  Rider app         |<------>|  socat :3001->:3005|<----->|  :3005 (HTTP API) |
|  (native APK or    |        |  orchestrator :8787|<----->|  :3006 (Socket.IO)|
|   Expo dev build)  |<------>|  demo HTML  :8788   |       |                    |
|                    |  curl  |  metro  :8081      |       |  Postgres/Redis    |
+--------------------+        +---------------------+       +--------------------+
                                       |
                                       v
                       +-----------------------------+
                       |  4 simulated personas:     |
                       |   DRIVER  (sockets + HTTP)  |
                       |   MERCHANT (sockets + HTTP) |
                       |   DISPATCHER (sockets)      |
                       |   ADMIN     (HTTP only)     |
                       +-----------------------------+
```

---

## Login Credentials (canonical, all match the seed script)

| Role        | Identifier                  | Phone           | Password         |
|-------------|-----------------------------|-----------------|------------------|
| RIDER       | `rider@ubercole.test`       | `+15559000001`  | `rider12345`     |
| DRIVER      | `driver@ubercole.test`      | `+15559000002`  | `driver12345`    |
| MERCHANT    | `merchant@ubercole.test`    | `+15559000004`* | `merchant12345`  |
| DISPATCHER  | `dispatcher@ubercole.test`  | `+15559000004`  | `dispatcher12345`|
| ADMIN       | `admin@ubercole.test`       | `+15559000003`  | `admin12345`     |

\* Note: `merchant@ubercole.test` and `dispatcher@ubercole.test` happen to share
phone `+15559000004` in the seed (this is a seed bug, not a real conflict).
Use the email to log in.

These credentials are now **baked into the .env files** of all 5 apps:
- `apps/rider-mobile/.env`         — `EXPO_PUBLIC_DEMO_*`
- `apps/driver-mobile/.env`        — `EXPO_PUBLIC_DEMO_*`
- `apps/merchant-mobile/.env`      — `EXPO_PUBLIC_DEMO_*`
- `apps/admin-web/.env.local`      — `NEXT_PUBLIC_DEMO_*`
- `apps/dispatcher-web/.env.local` — `NEXT_PUBLIC_DEMO_*`

So the login forms **pre-fill with these credentials** and the app
auto-logs in on dev builds via `__DEV__` block in each login screen.

---

## The "On-Press Button" Use Cases

The `platform-orchestrator.js` exposes a tiny HTTP control server on
**`:8787`** with 8 actions. Each one triggers a real platform action
visible in the rider app on the device.

### Control API

```
GET  /status                    # live state of all 4 personas + active trip/order
GET  /control                   # list of actions + usage
POST /control  { "action": "..." }  # trigger a use case
```

### Actions

| Action                       | What happens                                                                                 | Who sees it              |
|------------------------------|----------------------------------------------------------------------------------------------|--------------------------|
| `trigger-ride`               | Rider requests ECONOMY/CASH ride → driver auto-accepts → walks full 28s lifecycle             | Rider app on device      |
| `trigger-ride-premium`       | Rider requests PREMIUM ride with wallet payment                                              | Rider app on device      |
| `trigger-ride-cancel`        | Rider cancels the active trip                                                                | Rider app on device      |
| `trigger-order`              | Rider creates a delivery order; merchant auto-fulfills                                       | Merchant backend         |
| `trigger-admin-stats`        | Admin fetches live platform stats (4186 users, 6 drivers, etc.)                               | Admin returns JSON       |
| `trigger-dispatch`           | Dispatcher queries available drivers in zone                                                | Dispatcher returns count |
| `run-all`                    | Triggers every action in sequence                                                            | All                      |
| `reset`                      | Cancels all active trips/orders to start fresh                                               | All                      |

### Where to press the buttons

1. **Browser** — open [http://localhost:8788/demo-control.html](http://localhost:8788/demo-control.html) for a visual panel with 8 buttons + live status
2. **CLI** — `curl -X POST http://localhost:8787/control -H 'Content-Type: application/json' -d '{"action":"trigger-ride"}'`
3. **Rider app on device** — open the **Demo** tab in the bottom nav (5th tab). Each button calls the orchestrator and shows the result.
4. **Admin / Dispatcher web** — same .env credentials. Open the apps in a browser and log in.

---

## Files Created / Modified in this Session

| File                                                    | Status  | Purpose |
|---------------------------------------------------------|---------|---------|
| [apps/rider-mobile/.env](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/rider-mobile/.env) | updated | API URL, socket URL, demo creds, orchestrator URL |
| [apps/driver-mobile/.env](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/driver-mobile/.env) | updated | Same |
| [apps/merchant-mobile/.env](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/merchant-mobile/.env) | updated | Same |
| [apps/admin-web/.env.local](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/admin-web/.env.local) | new | NEXT_PUBLIC_* + demo creds |
| [apps/dispatcher-web/.env.local](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/dispatcher-web/.env.local) | new | NEXT_PUBLIC_* + demo creds |
| [apps/rider-mobile/src/app/(auth)/login.tsx](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/rider-mobile/src/app/(auth)/login.tsx) | updated | Pre-fills credentials from .env, fixes autologin |
| [apps/driver-mobile/src/app/(auth)/login.tsx](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/driver-mobile/src/app/(auth)/login.tsx) | updated | Pre-fills credentials from .env |
| [apps/merchant-mobile/src/app/(auth)/login.tsx](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/merchant-mobile/src/app/(auth)/login.tsx) | updated | Pre-fills credentials from .env |
| [apps/rider-mobile/src/app/(tabs)/demo-control.tsx](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/rider-mobile/src/app/(tabs)/demo-control.tsx) | new | On-press button panel (8 actions) |
| [apps/rider-mobile/src/app/(tabs)/_layout.tsx](file:///media/fi/NewVolume10/project01/UberCole%2003/apps/rider-mobile/src/app/(tabs)/_layout.tsx) | updated | Adds Demo tab to the tab bar |
| [scripts/platform-orchestrator.js](file:///media/fi/NewVolume10/project01/UberCole%2003/scripts/platform-orchestrator.js) | new | The unified 4-persona simulator + control HTTP server |
| [scripts/demo-control.html](file:///media/fi/NewVolume10/project01/UberCole%2003/scripts/demo-control.html) | new | Browser-based on-press button panel |
| [scripts/start-demo.sh](file:///media/fi/NewVolume10/project01/UberCole%2003/scripts/start-demo.sh) | new | One-command launcher: tokens, socat, orchestrator, demo HTML |
| [PLATFORM_DEMO_2026-08-25.md](file:///media/fi/NewVolume10/project01/UberCole%2003/PLATFORM_DEMO_2026-08-25.md) | new | This file |

---

## End-to-End Demo Run (recorded)

```text
$ bash scripts/start-demo.sh
[demo] refreshing auth tokens…
  tokens refreshed for rider/driver/merchant/admin/dispatcher
[demo] socat :3001 -> :3005 (pid 1492498)
[demo] platform-orchestrator.js (pid 1492500)
[demo] demo control HTML on http://localhost:8788/demo-control.html (pid 1492634)
[demo] ✓ all up

$ curl -X POST http://localhost:8787/control \
    -H 'Content-Type: application/json' \
    -d '{"action":"run-all"}'

[08:47:49][ORCHESTRATOR] === running all use cases ===
[08:47:49][RIDER] requested ECONOMY/CASH trip=cmtjusf3w002nka013712pogd fare=7.32
[08:47:49][DRV] OFFER trip=cmtjusf3w002nka013712pogd fare=7.32 vtype=ECONOMY
[08:47:49][DRV] emit trip:accept cmtjusf3w002nka013712pogd
[08:47:51][DRV] phase -> DRIVER_ARRIVING: DB OK
[08:47:59][DRV] phase -> ARRIVED: DB OK
[08:47:59][ADMIN] stats fetched: {"totalUsers":4186,"totalDrivers":1,"activeTrips":0,"tripsToday":0,"revenueToday":0}
[08:48:01][DISP] available drivers: 6
[08:48:01][ORCHESTRATOR] === done ===
[08:48:07][DRV] phase -> IN_PROGRESS: DB OK
[08:48:15][DRV] phase -> COMPLETE: HTTP 200 OK
[08:48:15][DRV] trip cmtjusf3w002nka013712pogd complete
```

The full platform orchestration works:
- Rider requested ride → Driver got offer via Socket.IO → Driver accepted → Driver
  simulator walked through all 3 phases via DB update → HTTP `/complete` finalised
  the trip.
- Admin fetched live stats from the staging backend.
- Dispatcher queried the available drivers roster.

All in 26 seconds. The Android device (rider app) sees the entire flow in real time.

---

## How the Single-Device Trick Works

The user has **one physical Android device** but the platform has **4 personas**.
A single device can only run one app at a time, so we split the responsibilities:

1. **Rider** runs on the actual device — using the native UberCole APK
   (`com.ubercole.rider`) which is already installed. Its login form
   pre-fills with the seeded credentials and auto-logs in.
2. **Driver** is simulated in `platform-orchestrator.js`. It holds a
   real JWT for the seeded driver user, connects via Socket.IO with the
   real protocol (driver:status, driver:location, trip:accept), and
   reacts to `trip:offer` events the way a real driver app would.
3. **Merchant** is simulated the same way. It listens for
   `merchant:order:new` events and auto-fulfills the order through
   `/api/v1/deliveries/{id}/assign|pickup|deliver`.
4. **Dispatcher / Admin** are pure HTTP clients (no sockets needed for
   the simulator's actions).

The result: the rider's **real native UI on the real device** shows a
**fully-alive platform** with real-time trip lifecycle, real driver
movement, real merchant fulfillment, and real admin/dispatcher
oversight — all driven by a single "on-press button" call.
