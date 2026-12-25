---
title: "System Overview"
tags:
  - architecture
  - system-design
  - ubar
created: 2026-06-21
type: architecture
---

# 🏛️ System Overview — UBAR

> One picture, six flows. This is the 30,000-foot view that ties every other document in the vault together.

## 🖼️ High-Level Diagram

```mermaid
flowchart LR
  subgraph Clients
    RA[Rider App<br/>React Native + Expo]
    DA[Driver App<br/>React Native + Expo]
  end

  subgraph Google
    GMP[Google Maps Platform<br/>Places · Directions · Distance Matrix · Geocoding]
  end

  subgraph Supabase
    PG[(Postgres<br/>users · drivers · rides)]
    AUTH[GoTrue Auth<br/>JWT + refresh]
    RT[Realtime<br/>Postgres CDC → WS]
    STG[Storage<br/>avatars · KYC docs]
    FN[Edge Functions<br/>pricing · surge · geo]
  end

  subgraph Observability
    LOG[Logs · Sentry]
    MET[Metrics · PostHog]
  end

  RA -- "sign in / sign up" --> AUTH
  DA -- "sign in / sign up" --> AUTH
  RA -- "place autocomplete<br/>route polyline<br/>distance + ETA" --> GMP
  DA -- "reverse-geocode pickup<br/>distance to rider" --> GMP

  RA -- "INSERT ride (status=searching)" --> PG
  PG -- "CDC notify" --> RT
  RT -- "ws broadcast" --> DA
  DA -- "UPDATE ride (status=accepted)" --> PG
  PG -- "CDC notify" --> RT
  RT -- "ws broadcast" --> RA

  RA -- "fetch drivers.is_available" --> PG
  DA -- "UPDATE drivers.is_available" --> PG

  PG -- "surge events" --> FN
  FN -- "write surge_multiplier" --> PG

  RA -.-> LOG
  DA -.-> LOG
  AUTH -.-> LOG
  PG -.-> MET
```

## 🎭 Actors

| Actor | Description | Tech |
|---|---|---|
| **Rider (Ada)** | Books rides, tracks driver, pays. | iOS + Android via React Native. |
| **Driver (Tunde)** | Goes online, accepts trips, navigates. | iOS + Android via React Native. |
| **Dispatch (system)** | Matches riders to drivers, computes prices, enforces surge. | Supabase Postgres + Edge Functions. |
| **Map provider (Google)** | Source of truth for routing, ETA, places. | Google Maps Platform. |

## 🔁 Core Flows

### Flow 1 — Authentication
```
[Rider App]  ──email/pw──▶ Supabase Auth ──▶ JWT issued & persisted
                                              │
                                  [Driver App]──email/pw──┘
```
Both apps share **one Supabase project** but use a `user_type` column to distinguish roles. See [[50-backend/01-supabase-schema]].

### Flow 2 — Rider books a ride
```
[Rider] tap "Choose Priority"
   ↓ INSERT rides (status='searching', rider_id, pickup, dest, price, distance)
[Postgres]
   ↓ CDC trigger
[Realtime channel: rides]
   ↓ broadcast to all subscribed drivers
[Driver] receives incoming ride modal within < 1.5 s
   ↓ tap "Accept" within 10 s
[Driver] UPDATE rides (status='accepted', driver_id)
   ↓ CDC
[Rider] sees "Driver on the way"
```

### Flow 3 — Driver goes online
```
[Driver] tap "Go"
   ↓ INSERT drivers (user_id, lat, lng, is_available=true, updated_at=now())
[Postgres] row created
   ↓ if driver returns after kill:
   SELECT drivers.is_available WHERE user_id = auth.uid()
   ↓ render Go or Stop button accordingly
```

### Flow 4 — Surge pricing
```
[Edge Function: surge-tick]
   ↓ every 60 s per city:
     count rides inserted in last 5 min where status='searching'
     count drivers with is_available=true within city bbox
     multiplier = clamp(demand/supply, 1.0, 3.0)
   ↓ UPSERT city_surge (city, multiplier, computed_at)
[Rider app] reads multiplier before computing price
```

### Flow 5 — Trip completion & rating
```
[Driver] tap "End trip"
   ↓ UPDATE rides (status='completed', completed_at=now())
[Rider] receives event → rating modal appears
   ↓ rider submits rating (1–5 stars, tip, comment)
   INSERT ride_ratings (ride_id, stars, tip, comment)
```

### Flow 6 — Cancellation
- **Rider cancels** (any time before `accepted`): UPDATE `rides.status = 'canceled'`. Driver app removes the modal.
- **Driver cancels** (before `accepted`): equivalent; rider sees "Try again" CTA.
- **Either cancels** (after `accepted`): penalty logic + notification flow (out of scope MVP).

## 🧩 Service Boundaries

| Service | Owned by | Responsibilities | Does NOT do |
|---|---|---|---|
| **Rider App** | UBAR FE | UI, GPS read, price display, ride request | Surge math, driver matching |
| **Driver App** | UBAR FE | UI, GPS read, online toggle, accept UI | Routing, navigation |
| **Supabase Auth** | Supabase | Sign-up, sign-in, JWT issuance | App-specific profile data |
| **Supabase Postgres** | UBAR BE | Source of truth, RLS enforcement | Geospatial heavy lifting (use Edge Fns) |
| **Supabase Realtime** | Supabase | CDC broadcast | Business logic |
| **Edge Functions** | UBAR BE | Surge, geofence, scheduled jobs | UI rendering |
| **Google Maps** | Google | Places, routing, ETA, geocoding | Driver dispatch |

## 🌐 External Interfaces

| Interface | Spec | Auth |
|---|---|---|
| `https://*.supabase.co/rest/v1/*` | PostgREST | `apikey` header (anon) + `Authorization: Bearer <jwt>` |
| `wss://*.supabase.co/realtime/v1/websocket` | Phoenix Channels | JWT |
| `https://maps.googleapis.com/maps/api/*` | JSON REST | API key in query string |
| `https://*.supabase.co/functions/v1/*` | Edge Functions | JWT or service_role |

## 🚧 Failure Modes

| Failure | User-visible impact | Mitigation |
|---|---|---|
| Google Distance Matrix timeout | "Estimating…" forever | 3 s client-side timeout + cached estimate |
| Supabase Realtime disconnect | Stale "Searching…" state | Auto-reconnect with exponential backoff |
| Driver kills app mid-trip | Trip stuck in "started" | Server-side timeout: 5 min no UPDATE → auto-complete |
| Auth JWT expired | User silently logged out | Refresh token + silent re-auth |

## 🔗 Related

- [[02-tech-stack]]
- [[03-realtime-architecture]]
- [[50-backend/01-supabase-schema]]
- [[50-backend/03-realtime-setup]]