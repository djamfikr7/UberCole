---
title: "Driver App — Screen Inventory"
tags:
  - driver-app
  - screens
  - mobile
  - ubar
created: 2026-06-21
type: spec
---

# 🚖 Driver App — Screen Inventory

> Every screen in the driver app, with generated mocks. Mocks live at `/screens/<name>.png`.

## 🗺️ Navigation Tree

```mermaid
flowchart TD
  Splash[Splash] --> Auth{Authenticated?}
  Auth -->|No| Login[Login]
  Login --> Signup[Sign Up Driver]
  Signup --> HomeOffline[Home — Offline]
  Login --> HomeOffline
  Auth -->|Yes| HomeOffline
  HomeOffline -->|tap Go| HomeOnline[Home — Online]
  HomeOnline -->|incoming ride| IncomingRide[Incoming Ride Modal]
  IncomingRide -->|Accept| AcceptedDash[Accepted Dashboard]
  IncomingRide -->|Reject / timeout| HomeOnline
  AcceptedDash -->|Start trip| EnRoute[En Route to Pickup]
  EnRoute -->|End trip| TripComplete[Trip Completed]
  TripComplete --> HomeOnline
  HomeOnline -->|Stop| HomeOffline
  HomeOffline --> Account[Account]
  Account --> Earnings[Earnings]
  Account --> Vehicle[Vehicle Info]
```

## 📋 Screen Catalog

### 1. Splash
**File:** [`/screens/driver_01_splash.png`](../../screens/driver_01_splash.png)

| Property | Value |
|---|---|
| Route | `/` |
| TTL | < 1 s; resolves auth → route next. |
| Note | "Driver" suffix under the UBAR wordmark distinguishes from rider app. |

![Splash](../../screens/driver_01_splash.png)

---

### 2. Login
**File:** [`/screens/driver_02_login.png`](../../screens/driver_02_login.png)

| Property | Value |
|---|---|
| Route | `/login` |
| Inputs | Email, password. |
| `user_type` | Hardcoded `driver`. |
| Onboard gate | Future: must have a verified vehicle row before reaching Home. |

![Login](../../screens/driver_02_login.png)

---

### 3. Driver Sign Up
**File:** [`/screens/driver_03_signup.png`](../../screens/driver_03_signup.png)

| Property | Value |
|---|---|
| Route | `/signup` |
| Inputs | Full name, email, phone, vehicle plate, password. |
| Follow-up | Out of scope MVP: document upload + KYC review. |

![Sign Up](../../screens/driver_03_signup.png)

---

### 4. Home — Offline
**File:** [`/screens/driver_04_home_offline.png`](../../screens/driver_04_home_offline.png)

| Property | Value |
|---|---|
| Route | `/` (when `drivers.is_available = false`). |
| Layout | Map with driver marker (car icon). Bottom sheet locked at peek. |
| CTAs | `≡` sidebar, `⊙` recenter, **"Go"** to go online. |
| Behavior | Sheet cannot be dragged up while offline (per [[10-product/03-functional-requirements|FR]]). |

![Home Offline](../../screens/driver_04_home_offline.png)

---

### 5. Home — Online
**File:** [`/screens/driver_05_home_online.png`](../../screens/driver_05_home_online.png)

| Property | Value |
|---|---|
| Route | `/` (when `drivers.is_available = true`). |
| Top pill | Green dot + "You're online". |
| Sheet | "Waiting for trips…" + **"Stop"** button. |
| Subscriptions | Realtime channels for current cell + 8 neighbors. |

![Home Online](../../screens/driver_05_home_online.png)

---

### 6. Incoming Ride Modal
**File:** [`/screens/driver_06_incoming_ride.png`](../../screens/driver_06_incoming_ride.png)

| Property | Value |
|---|---|
| Route | Modal over `/`. |
| Trigger | Realtime INSERT on `rides` within 5 km haversine. |
| Content | Price, ride tier, **1 min** to pickup, pickup address, destination address, rider rating + trip count. |
| Timer | 10 s countdown in a pill at the top. |
| CTAs | `Reject` (red) + `Accept` (green). |
| On timeout | Auto-dismiss; ride remains in pool for others. |

![Incoming Ride](../../screens/driver_06_incoming_ride.png)

---

### 7. Accepted Dashboard (Heading to Pickup)
**File:** [`/screens/driver_07_accepted_dashboard.png`](../../screens/driver_07_accepted_dashboard.png)

| Property | Value |
|---|---|
| Route | `/accepted` |
| Trigger | `rides.status = 'accepted'`. |
| Top chip | "Heading to pickup" + ETA. |
| Map | Driver marker + pickup pin + polyline. |
| Sheet | Rider name, rating, address + **"Start trip"** CTA. |
| Optional | "Open in OS maps" button → external navigation. |

![Accepted Dashboard](../../screens/driver_07_accepted_dashboard.png)

---

### 8. Trip Completed
**File:** [`/screens/driver_08_trip_completed.png`](../../screens/driver_08_trip_completed.png)

| Property | Value |
|---|---|
| Route | Modal over `/`. |
| Trigger | `rides.status = 'completed'`. |
| Sheet | Earnings hero (big number), fare breakdown (trip fare, tip, UBAR fee, bonus), **"Done"** CTA. |
| UX | Confetti / haptic feedback on appear. |

![Trip Completed](../../screens/driver_08_trip_completed.png)

---

### 9. Earnings
**File:** [`/screens/driver_09_earnings.png`](../../screens/driver_09_earnings.png)

| Property | Value |
|---|---|
| Route | `/earnings` |
| Hero | This-week total (black card). |
| Stat cards | Trips, hours online, tips. |
| History | Last 4 trips with date / destination / amount. |
| CTA | "Cash out" → payout provider. |

![Earnings](../../screens/driver_09_earnings.png)

---

### 10. Account
**File:** [`/screens/driver_10_account.png`](../../screens/driver_10_account.png)

| Property | Value |
|---|---|
| Route | `/account` |
| Sections | Vehicle info, Documents, Earnings, Payouts, Settings, Help center, Log out. |

![Account](../../screens/driver_10_account.png)

---

### 11. Vehicle Info
**File:** [`/screens/driver_11_vehicle.png`](../../screens/driver_11_vehicle.png)

| Property | Value |
|---|---|
| Route | `/vehicle` |
| Vehicle | Year, make, model, plate, color. |
| Status | "Approved" badge once documents clear. |
| Documents | License, insurance, registration, background check — each ✓ or ✗. |

![Vehicle](../../screens/driver_11_vehicle.png)

---

## 🧠 Background Behavior (Driver app specifics)

| Event | Action |
|---|---|
| App backgrounded while online | Foreground service notification: "UBAR — Online". GPS heartbeat continues. |
| Heartbeat missed 60 s | Server marks driver offline. |
| Battery < 15% | Toast: "Low battery — going offline soon". |
| Network change (wifi → 4G) | Realtime channel auto-reconnects. |

## 🔗 Related

- [[02-driver-flows]]
- [[03-functional-requirements]]