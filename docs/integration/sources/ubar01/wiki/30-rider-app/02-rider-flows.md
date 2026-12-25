---
title: "Rider App — Flows"
tags:
  - rider-app
  - flows
  - mobile
  - ubar
created: 2026-06-21
type: spec
---

# 🔁 Rider App — Flows

> Detailed end-to-end flows for the rider persona. Each flow has a happy path, edge cases, and error paths. Maps directly to [[10-product/05-acceptance-criteria]].

## 🌊 Primary Flow — Book & Complete a Trip

```mermaid
sequenceDiagram
  participant R as Rider App
  participant DB as Supabase Postgres
  participant RT as Realtime
  participant D as Driver App
  participant G as Google Maps

  R->>G: Places Autocomplete (Ikeja City Mall)
  G-->>R: place_id + lat/lng + formatted address

  R->>G: Distance Matrix(pickup, dest)
  G-->>R: distance_km, duration_min

  R->>R: Compute price (surge × formula)

  Note over R: User taps "Priority"
  R->>DB: INSERT rides (status='searching', pickup, dest, price, distance)
  DB->>RT: CDC event
  RT->>D: broadcast to nearby drivers
  D-->>R: (driver taps Accept within 10 s)

  D->>DB: UPDATE rides SET status='accepted', driver_id=...
  DB->>RT: CDC event
  RT->>R: notify matched
  R->>R: render "Driver on the way"

  D->>DB: UPDATE rides SET status='started'
  RT->>R: notify started
  R->>R: render "Ride in progress"

  D->>DB: UPDATE rides SET status='completed'
  RT->>R: notify completed
  R->>R: show rating modal
  R->>DB: INSERT ride_ratings (stars, tip, comment)
```

## 🚫 Cancel-before-match Flow

```mermaid
stateDiagram-v2
  [*] --> searching
  searching --> canceled: rider taps "Cancel request"\nUPDATE rides SET status='canceled'
  searching --> accepted: a driver accepts\n(see primary flow)
  canceled --> [*]
  accepted --> [*]
```

**Notes:**
- The cancel button has a spinner until the UPDATE confirms.
- If a driver simultaneously taps accept, server-side trigger resolves the race (see [[20-architecture/04-decision-records|ADR-002]]).
- Cancel is **free** before `accepted`; after `accepted` a warning modal is shown.

## 💳 Payment Selection Flow

```
Choose a Ride → tap payment chip (top right)
   ↓
Payment screen (modal)
   ↓ user picks method
   ↓ method saved to rides.payment_method_id
   ↓ back to Choose a Ride
```

## 📞 Contact Driver Flow

```
Ride Accepted → tap "Call"
   ↓ expo-linking opens tel:<driver_phone>
   OR
Ride Accepted → tap "Chat"
   ↓ opens in-app chat screen (uses Supabase Realtime `messages` channel)
```

> Phone numbers are **masked** in production — Twilio proxy or Vonage number-pool. Out of scope for MVP.

## 🆘 Edge Cases

### Edge — Pickup ≠ current location
- User drags the pin in "Confirm Pickup".
- New lat/lng is reverse-geocoded → address shown.
- If new pickup is far from driver pool, ETA recalc may show longer wait.

### Edge — No drivers within 5 km
- Rider stays in `Searching` indefinitely.
- After 30 s, a "No drivers nearby — try again?" CTA appears.

### Edge — Realtime disconnect mid-flow
- App uses `expo-network` to detect loss.
- Reconnect with exponential backoff (250 ms → 16 s).
- On reconnect, re-fetch `rides WHERE id = ?` to reconcile state.

### Edge — Rider kills app mid-trip
- Re-launch detects `rides.status IN ('accepted','started','completed')` for the current user.
- Routes directly to the matching screen (no map → confirm → choose detour).

## 🧭 State → Screen Mapping

| `rides.status` | Screen |
|---|---|
| `searching` | `/searching` |
| `accepted` | `/ride-accepted` |
| `started` | `/ride-in-progress` |
| `completed` | Rating modal over `/` |
| `canceled` | `/` (with toast "Trip canceled") |

## 🎯 KPIs per Flow

| Flow | KPI | Target |
|---|---|---|
| Book | Time from "Where to?" tap to ride INSERT | < 30 s median |
| Match | Time from INSERT to accepted | < 60 s median |
| Trip | Time from accepted to completed | equals estimated ETA ± 10% |
| Rate | % trips with a rating | ≥ 60% |

## 🔗 Related

- [[01-screen-inventory]]
- [[40-driver-app/02-driver-flows]]
- [[60-data/01-state-machines]]