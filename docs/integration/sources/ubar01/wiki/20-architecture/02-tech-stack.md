---
title: "Tech Stack"
tags:
  - architecture
  - tech-stack
  - ubar
created: 2026-06-21
type: architecture
---

# 🧰 Tech Stack — UBAR

> What we use, why we use it, and what we explicitly **don't** use (yet).

## 📱 Mobile (Two Apps)

| Layer | Choice | Why |
|---|---|---|
| **Framework** | React Native (Expo) | Single TS codebase → iOS + Android. Expo = managed workflow, OTA updates, instant dev experience. |
| **Language** | TypeScript | Type safety across apps and against the generated Supabase types. |
| **Navigation** | `expo-router` | File-based routing; removes 90% of stack boilerplate. |
| **State (local)** | React `useState` / `useReducer` | Most flows are simple enough that lifting state up suffices. |
| **State (global)** | React Context + `AsyncStorage` for persistence | Avoids Redux ceremony for an MVP. Zustand is a fine swap-in if needed. |
| **Map** | `react-native-maps` | De facto RN map; backed by Apple Maps / Google Maps native renderers. |
| **Geolocation** | `expo-location` | Foreground permission flow, battery-friendly updates. |
| **HTTP** | `fetch` + small typed client | Avoid axios until needed. |
| **Forms** | `react-hook-form` + Zod | Cheap validation, plays well with TS. |
| **Icons** | SF Symbols (iOS) / Material Symbols (Android) via Expo | No asset pipeline to maintain. |

### Why two apps, not one with roles?
- Different navigation trees, different background behaviors (driver app wants to keep the map hot).
- Different app-store binaries (different icons, different listings).
- Different testing & release cadences.

But **one** Supabase project, **one** database, **one** realtime channel — see [[01-system-overview]].

## 🗄️ Backend

| Layer | Choice | Why |
|---|---|---|
| **Database** | Supabase Postgres | Managed, RLS, change-data-capture for free. |
| **Auth** | Supabase GoTrue | Email/password, magic links, OAuth, MFA — all batteries-included. |
| **Realtime** | Supabase Realtime (Phoenix Channels + Postgres CDC) | Sub-second fan-out without running your own pub/sub. |
| **Storage** | Supabase Storage (S3-backed) | KYC docs, avatars. |
| **Serverless** | Supabase Edge Functions (Deno) | Surge pricing, geofencing, scheduled jobs. |
| **Scheduled jobs** | `pg_cron` extension + Edge Functions | Surge tick, driver-heartbeat timeout, retention purge. |

### What we don't use (yet)
- **No** standalone Node/Express backend — Supabase is enough for MVP.
- **No** GraphQL — PostgREST is good enough.
- **No** Redis — we keep hot state in Postgres + Realtime; revisit when ≥ 100 K drivers online.
- **No** Kafka / SQS — same reason.

## 🗺️ Maps & Geospatial

| API | Use |
|---|---|
| **Places Autocomplete** | Destination search-as-you-type. |
| **Place Details** | Resolve a place_id to a lat/lng + formatted address. |
| **Directions** | Polyline from pickup to destination; render via `react-native-maps`. |
| **Distance Matrix** | Distance + ETA for ride pricing & ETA-to-pickup. |
| **Geocoding** | Reverse a lat/lng to a readable address for driver UI. |
| **Geolocation API** | Server-side: snap a driver coords to the nearest road. |

### Cost guard-rails
- Cache Place Details for 24 h (UUID + lat/lng key).
- Cache Distance Matrix for 60 s (origin+dest key).
- Batch Distance Matrix: up to 25 origins × 25 destinations per request.

## 🤖 AI-Assisted Development

| Tool | Used for |
|---|---|
| **Google Antigravity** | Primary coding agent (Gemini Flash for UI, Claude Sonnet for debug). |
| **Cursor** | Drop-in alternative. |
| **Whisper + yt-dlp** | Transcribing reference videos (used to bootstrap this wiki). |

> **Policy:** the human reviews every AI-written patch. No autonomous merges.

## 🔭 Observability

| Tool | Use |
|---|---|
| **Sentry** | Error tracking, performance. |
| **PostHog** | Product analytics (events, funnels). |
| **Supabase Logs** | Postgres slow query log, auth events. |
| **Logflare** | Edge Function logs + structured event shipping. |

## 🧪 Testing

| Layer | Tool |
|---|---|
| **Unit** | Vitest + React Native Testing Library |
| **E2E** | Maestro (preferred) or Detox |
| **DB** | `pgTAP` + ephemeral Postgres via Supabase branching |
| **Visual regression** | (Out of scope MVP) |

## 🚀 Deployment

| Surface | Pipeline |
|---|---|
| **Rider app** | Expo EAS Build → TestFlight + Play Internal → phased OTA via `expo publish`. |
| **Driver app** | Same as rider, separate EAS project. |
| **Supabase** | Branching for previews; `supabase db push` for migrations. |
| **Edge Functions** | `supabase functions deploy`. |
| **Wiki** | Git-tracked Markdown; Raindrop ingest, Obsidian open. |

## 🔗 Related

- [[01-system-overview]]
- [[03-realtime-architecture]]
- [[04-decision-records]]