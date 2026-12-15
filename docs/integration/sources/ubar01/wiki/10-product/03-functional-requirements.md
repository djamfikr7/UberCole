---
title: "Functional Requirements"
tags:
  - product
  - requirements
  - functional
  - ubar
created: 2026-06-21
type: requirements
---

# ✅ Functional Requirements — UBAR

> **FR-IDs are stable.** Never reuse an ID. Deprecate by adding a new doc under `90-appendix/`.

Format: **FR-NN — Title.** *Actor · Acceptance · Priority · Source.*

Priority codes: **M** = Must (MVP), **S** = Should, **C** = Could, **W** = Won't (this release).

---

## 🔐 Authentication & Account

### FR-01 — Email/Password Sign Up
- **Actor:** Rider or Driver
- **Acceptance:** New user provides email + password (+ full name + user_type for driver) → account created → session persisted locally.
- **Priority:** M
- **Source:** Video 2, 03:30–05:20

### FR-02 — Email/Password Sign In
- **Actor:** Rider or Driver
- **Acceptance:** Returning user signs in; if `AsyncStorage` holds a valid JWT, session is restored without UI prompts.
- **Priority:** M
- **Source:** Video 2, 08:45–09:20

### FR-03 — Session Persistence
- **Actor:** Both
- **Acceptance:** Killing the app does not log the user out. AsyncStorage + React Context.
- **Priority:** M

### FR-04 — Sign Out
- **Actor:** Both
- **Acceptance:** Account screen → "Log out" → AsyncStorage cleared, navigated to login.
- **Priority:** M

### FR-05 — Account Screen
- **Actor:** Both
- **Acceptance:** Shows email, display name, and a sign-out button.
- **Priority:** M
- **Source:** Video 2, 11:50

---

## 📍 Location & Maps

### FR-10 — Get Current GPS Location
- **Actor:** Both
- **Acceptance:** App requests foreground location permission; reads `expo-location` coords and renders them on the map.
- **Priority:** M
- **Source:** Video 1, 04:35

### FR-11 — Render Map
- **Actor:** Both
- **Acceptance:** `react-native-maps` shows the user's position with a custom marker. Panning, zooming, and recentering work.
- **Priority:** M

### FR-12 — Center on User ("Recenter")
- **Actor:** Both
- **Acceptance:** Tap the recenter button → map animates back to user's current position.
- **Priority:** M
- **Source:** Video 2, 10:40

### FR-13 — Destination Autocomplete
- **Actor:** Rider
- **Acceptance:** As the rider types in the destination field, Google Places returns ≥ 1 result in < 800 ms for typical Lagos queries.
- **Priority:** M
- **Source:** Video 1, 06:00

### FR-14 — Draw Route Polyline
- **Actor:** Rider
- **Acceptance:** After a destination is picked, the map draws a blue polyline from pickup → destination using Google Directions.
- **Priority:** M
- **Source:** Video 1, 08:10

### FR-15 — Compute Distance & ETA
- **Actor:** Rider
- **Acceptance:** Distance in km + ETA in minutes are returned by Google Distance Matrix and displayed in the "Choose a ride" sheet.
- **Priority:** M
- **Source:** Video 1, 09:00

### FR-16 — Reverse-Geocode Lat/Lng to Address
- **Actor:** Driver
- **Acceptance:** When a ride request arrives, the pickup and destination lat/lng are converted to readable addresses via Google Geocoding and rendered in the driver UI.
- **Priority:** M
- **Source:** Video 2, 36:20

---

## 🚖 Ride Booking (Rider)

### FR-20 — View Saved Places
- **Actor:** Rider
- **Acceptance:** Home screen shows Home, Work, and 2 most recent destinations as tappable shortcuts.
- **Priority:** M
- **Source:** Video 1, 03:50

### FR-21 — Choose Ride Tier
- **Actor:** Rider
- **Acceptance:** Bottom sheet displays ≥ 3 tiers (UberX, Priority, Korra) with price, ETA, and capacity.
- **Priority:** M
- **Source:** Video 1, 08:40

### FR-22 — Compute Price
- **Actor:** System
- **Acceptance:** `price = base + distance * per_km + duration * per_min` × surge multiplier.
- **Priority:** M
- **Source:** Video 1, 09:20

### FR-23 — Request Ride
- **Actor:** Rider
- **Acceptance:** Tapping a tier → INSERT into `rides` with `status='searching'`, `rider_id = auth.uid()`, pickup/destination lat/lng, price, distance.
- **Priority:** M
- **Source:** Video 2, 20:30

### FR-24 — Show "Searching for Drivers" State
- **Actor:** Rider
- **Acceptance:** Bottom sheet replaces the choose-ride sheet; shows animated spinner + "Cancel request" button.
- **Priority:** M
- **Source:** Video 2, 22:30

### FR-25 — Cancel Ride (Rider)
- **Actor:** Rider
- **Acceptance:** "Cancel request" → UPDATE ride `status='canceled'`. Loading spinner shown until write completes.
- **Priority:** M
- **Source:** Video 2, 23:40

### FR-26 — See Driver Matched
- **Actor:** Rider
- **Acceptance:** Realtime channel receives `status='accepted'` → rider UI swaps to "Driver on the way" with photo, name, ETA, license plate, call/chat actions.
- **Priority:** M

### FR-27 — In-Trip View
- **Actor:** Rider
- **Acceptance:** Map shows driver + rider + route; ETA updates; "Share trip status" button.
- **Priority:** M

### FR-28 — Rate & Tip Driver
- **Actor:** Rider
- **Acceptance:** After trip completion, modal asks for 1–5 stars + optional tip + comment.
- **Priority:** M

---

## 🛻 Driver Online & Dispatch

### FR-30 — Go Online
- **Actor:** Driver
- **Acceptance:** Tap "Go" → INSERT/UPSERT into `drivers` with `user_id = auth.uid()`, current lat/lng, `is_available = true`.
- **Priority:** M
- **Source:** Video 2, 12:30

### FR-31 — Stop / Go Offline
- **Actor:** Driver
- **Acceptance:** Tap "Stop" → UPDATE `drivers.is_available = false`. Driver no longer receives requests.
- **Priority:** M

### FR-32 — Persist Online State
- **Actor:** Driver
- **Acceptance:** On launch, the app reads `drivers.is_available` and renders Go or Stop accordingly. Re-entering the app while online keeps the driver online.
- **Priority:** M
- **Source:** Video 2, 13:55

### FR-33 — Loading State for Toggle
- **Actor:** Driver
- **Acceptance:** Go/Stop button shows a spinner until the DB write resolves; button is disabled during write.
- **Priority:** M

### FR-34 — Listen for Nearby Rides (3–5 km)
- **Actor:** Driver
- **Acceptance:** While online, the app subscribes to Supabase realtime channel `rides` and filters to `status='searching'` entries where the haversine distance from driver coords to pickup coords ≤ 5 km.
- **Priority:** M
- **Source:** Video 2, 28:40

### FR-35 — Show Incoming Ride Modal
- **Actor:** Driver
- **Acceptance:** Modal/bottom sheet appears with: price, ride tier, distance to pickup, pickup address, destination address, ETA to pickup, 10-second countdown.
- **Priority:** M
- **Source:** Video 2, 32:30

### FR-36 — 10-Second Accept Window
- **Actor:** Driver
- **Acceptance:** Countdown timer ticks from 10 → 0. On 0 the modal auto-dismisses and the request is treated as missed.
- **Priority:** M
- **Source:** Video 2, 05:00 (explanation), 32:30 (UI)

### FR-37 — Accept Ride (Driver)
- **Actor:** Driver
- **Acceptance:** UPDATE ride `status='accepted'`, `driver_id = auth.uid()`. Other drivers' channels stop seeing the ride.
- **Priority:** M

### FR-38 — Reject Ride (Driver)
- **Actor:** Driver
- **Acceptance:** UPDATE ride `status='canceled'` (or remove from in-app queue) — driver stays online.
- **Priority:** M

### FR-39 — Navigate to Rider
- **Actor:** Driver
- **Acceptance:** Driver dashboard shows map with driver position → pickup pin; tapping opens OS-maps navigation.
- **Priority:** M
- **Source:** Video 2, 35:30

### FR-40 — Start Trip
- **Actor:** Driver
- **Acceptance:** "Start trip" button → UPDATE ride `status='started'`.
- **Priority:** M

### FR-41 — End Trip
- **Actor:** Driver
- **Acceptance:** "End trip" button → UPDATE ride `status='completed'`. Both apps transition to rating/payout views.
- **Priority:** M

### FR-42 — See Earnings
- **Actor:** Driver
- **Acceptance:** Earnings tab shows: this-week total, trip count, hours online, recent trips list, "Cash out" CTA.
- **Priority:** M
- **Source:** Video 2, 40:30

---

## 🔔 Realtime & Notifications

### FR-50 — Realtime Ride Broadcast
- **Actor:** System
- **Acceptance:** Every INSERT/UPDATE on `rides` triggers a Postgres notification → Supabase Realtime channel → driver apps.
- **Priority:** M

### FR-51 — Push Notifications (out-of-scope MVP, future)
- Push via FCM/APNs when app is backgrounded.
- **Priority:** W

---

## 💸 Payments (stub for MVP)

### FR-60 — Mock Payment Provider
- **Actor:** Rider
- **Acceptance:** On ride completion, fare is logged in `rides.price`. Real Stripe/Paystack integration deferred.
- **Priority:** M

### FR-61 — Saved Payment Methods
- **Actor:** Rider
- **Acceptance:** Account → Payment shows a list (mocked).
- **Priority:** M

---

## 🔗 Related

- [[04-non-functional-requirements]]
- [[05-acceptance-criteria]]
- [[30-rider-app/02-rider-flows]]
- [[40-driver-app/02-driver-flows]]