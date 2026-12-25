---
title: "Driver App — Flows"
tags:
  - driver-app
  - flows
  - mobile
  - ubar
created: 2026-06-21
type: spec
---

# 🔁 Driver App — Flows

> End-to-end driver flows. Mirrors [[30-rider-app/02-rider-flows]] so the two sides line up at every state transition.

## 🌊 Primary Flow — Go Online → Accept → Complete

```mermaid
sequenceDiagram
  participant D as Driver App
  participant DB as Postgres
  participant RT as Realtime
  participant R as Rider App
  participant G as Google Maps

  D->>D: tap "Go"
  D->>DB: UPSERT drivers (is_available=true, lat, lng, updated_at=now())
  D->>RT: subscribe to 9 geo cells

  Note over R: rider inserts a ride
  R->>DB: INSERT rides (status='searching', pickup_cell=...)
  DB->>RT: CDC
  RT->>D: broadcast
  D->>D: filter by haversine ≤ 5 km
  D->>G: Distance Matrix(driver, pickup)
  G-->>D: 1 min
  D->>D: show incoming modal + 10 s timer

  D->>DB: UPDATE rides SET status='accepted', driver_id=auth.uid()
  DB->>RT: CDC
  RT->>R: matched

  D->>D: navigate to pickup
  D->>D: arrive → tap "Start trip"
  D->>DB: UPDATE rides SET status='started'

  D->>D: navigate to destination
  D->>D: arrive → tap "End trip"
  D->>DB: UPDATE rides SET status='completed'
  DB->>RT: CDC
  RT->>R: trip completed
  D->>D: show earnings modal
```

## ⏱️ 10-Second Window Flow

```
incoming ride received at T=0
   ↓ modal appears with 10 s countdown
   ↓ if user taps Accept at T=k:
       UPDATE rides SET status='accepted'
       WHERE id=? AND status='searching'
       ↓ if affected rows = 1 → success, modal closes
       ↓ if affected rows = 0 → "Another driver got this one" toast
   ↓ if 10 s elapse:
       modal auto-dismisses
       no DB write (ride remains available to others)
```

> **Server-side trigger** (see [[20-architecture/04-decision-records|ADR-002]]) guarantees only one driver can flip `searching → accepted`. The conditional UPDATE is race-free.

## 🛑 Stop / Go Offline Flow

```
Home Online → tap "Stop"
   ↓ UPDATE drivers SET is_available=false
   ↓ unsubscribe from realtime channels
   ↓ GPS foreground service stops
   ↓ sheet collapses to peek, "Go" button reappears
```

## 🚫 Reject Ride Flow

```
Incoming Modal → tap "Reject"
   ↓ (optional) INSERT driver_rejections (driver_id, ride_id) to suppress re-show for 60 s
   ↓ modal dismisses
   ↓ driver stays online
```

## 📞 Pickup → Trip Lifecycle

| Action | DB write | UI |
|---|---|---|
| Arrived at pickup | UPDATE `status='arrived'` (optional) | "Start trip" enabled |
| Start trip | UPDATE `status='started'` | Rider UI → "Ride in progress" |
| Arrived at destination | (no DB write yet) | "End trip" enabled |
| End trip | UPDATE `status='completed'`, `completed_at=now()` | Both UIs → completion/rating |

## 🧭 State → Screen Mapping

| `rides.status` | Driver screen |
|---|---|
| `searching` | (no driver matched yet — stays on Home Online) |
| `accepted` | `/accepted` (heading to pickup) |
| `started` | En route to destination (full-screen map) |
| `completed` | Trip Completed modal |
| `canceled` | (if accepted & then canceled) Home Online with toast |

## 🆘 Edge Cases

### Edge — Driver kills app mid-trip
- Server-side timeout (5 min) auto-completes the ride based on last known location.
- Driver re-launch → routes back to En Route.
- Rider sees a warning if no heartbeat for > 60 s.

### Edge — Driver crosses cell boundary
- Heartbeat detects cell change → unsubscribe from old 9 cells, subscribe to new 9.
- Brief (~200 ms) window where driver may miss a ride.

### Edge — Multiple concurrent incoming rides
- One modal at a time (queue). Accepting or rejecting dequeues the next.
- Realistically rare in MVP given 5 km radius and few drivers.

### Edge — Driver accepts, then rider cancels
- Realtime notifies driver: "Rider canceled". Modal dismisses; driver back to Home Online.

### Edge — Driver rejects every ride
- No penalty in MVP. Future: "Acceptance rate" stat shown.

## 🎯 KPIs per Flow

| Flow | KPI | Target |
|---|---|---|
| Go Online | Time from tap Go to `is_available=true` | < 500 ms |
| Accept | Time from modal appear to Accept tap | < 8 s (p90) |
| Pickup | Time from accepted → arrived | < ETA × 1.2 |
| Earn | Driver trips / week | ≥ 30 |

## 🔗 Related

- [[01-screen-inventory]]
- [[30-rider-app/02-rider-flows]]
- [[60-data/01-state-machines]]