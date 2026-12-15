---
title: "Realtime Architecture"
tags:
  - architecture
  - realtime
  - supabase
  - websocket
  - ubar
created: 2026-06-21
type: architecture
---

# 📡 Realtime Architecture — UBAR

> The single most important capability in a ride-sharing app is **how fast a rider request reaches a nearby driver**. This document is the *only* place where the realtime design is canonical.

## 🎯 Goal

> Insert a row in `rides` → every driver within 5 km sees an incoming ride modal with a 10-second countdown — in **< 1.5 s p95**.

## 🏗️ Layered View

```
┌──────────────────────────────────────────────────────────────────────┐
│ Layer 5 — Driver App                                                │
│   • Subscribes to channel "rides:lagos_ikeja"                        │
│   • Filters by haversine distance ≤ 5 km                             │
│   • Renders modal if match                                           │
├──────────────────────────────────────────────────────────────────────┤
│ Layer 4 — Supabase Realtime Gateway (Phoenix Channels)              │
│   • Receives CDC events from Postgres                                │
│   • Broadcasts to subscribed clients                                 │
├──────────────────────────────────────────────────────────────────────┤
│ Layer 3 — Postgres CDC + Trigger                                     │
│   • Trigger emits Realtime event on INSERT/UPDATE of rides           │
├──────────────────────────────────────────────────────────────────────┤
│ Layer 2 — Supabase Edge Function: "ride-fanout"                     │
│   • Receives INSERT, computes affected cells, writes to channel meta │
│   • Optional: persists denormalized "ride_broadcast" row             │
├──────────────────────────────────────────────────────────────────────┤
│ Layer 1 — Supabase Postgres                                          │
│   • Source of truth; rides table; RLS enforces visibility            │
└──────────────────────────────────────────────────────────────────────┘
```

## 🧭 Channel Topology

We **do not** subscribe every driver to a global `rides` channel. That would saturate 5 K clients with every insert.

Instead we **partition** by geo-cell. Lagos MVP uses a 6 × 6 grid (≈ 5 km cells).

```
rides:lagos:cell_3_4
rides:lagos:cell_3_5
rides:lagos:cell_4_4
rides:lagos:cell_4_5
...
```

- Each driver subscribes to its **current cell + 8 neighbors** (3×3 area).
- Each ride is broadcast only to the cell that contains its pickup location.
- Drivers re-evaluate cell subscriptions whenever they cross a cell boundary (heartbeat event).

## 🔌 Subscription Lifecycle

```ts
// Pseudocode — driver app
const subscribeDriverToCells = async (driverCell: Cell) => {
  const cells = neighborCells(driverCell, 1); // 3x3
  channels.forEach(ch => ch.unsubscribe());
  channels = cells.map(cell =>
    supabase
      .channel(`rides:lagos:${cell}`)
      .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'rides' },
          handleNewRide)
      .subscribe()
  );
};

const handleNewRide = (payload) => {
  if (payload.new.status !== 'searching') return;
  const km = haversine(driver.coords, pickupCoords(payload.new));
  if (km > 5) return;
  showIncomingModal(payload.new);
};
```

## 🛡️ Authorization (Defense in Depth)

| Layer | Guard |
|---|---|
| Realtime channel | Authenticated connection only (`apikey` + JWT validated). |
| Row-level | RLS policy: drivers can SELECT `rides` rows whose cell matches their subscribed cells. |
| App filter | Client-side haversine ≤ 5 km. (Server-side check still authoritative.) |
| Rate limit | Edge Function rejects INSERT if same rider already has a non-terminal ride. |

## ⏱️ Latency Budget

| Hop | Budget |
|---|---|
| Rider → Postgres INSERT | 50 ms |
| CDC → Realtime | 100 ms |
| Realtime → Driver socket | 50 ms |
| Driver filter + render | 150 ms |
| **Total p95** | **350 ms** |

Leaves ~7 s of human-reaction slack inside the 10 s window.

## 🧪 Failure Modes

| Mode | Symptom | Mitigation |
|---|---|---|
| Realtime disconnect | Driver stops receiving rides | Client reconnect with exp. backoff; on reconnect, requery `rides WHERE status='searching' AND cell = me` and re-render any pending modal. |
| Postgres lag | Multi-second delay | `pg_cron` health check pings `rides` every 30 s; alert if `pg_stat_activity.wait_event` shows replication lag. |
| Storm of inserts (event spike) | Realtime gateway saturates | Partition + limit concurrent channels per driver to ≤ 9. |
| Driver app killed mid-trip | Trip stuck in `started` | `pg_cron` runs `UPDATE rides SET status='completed' WHERE status='started' AND updated_at < now() - interval '5 min'` every 60 s. |

## 🔁 Server-Side Heartbeats

Drivers send a heartbeat (lat/lng + `is_available`) every **15 s**. A scheduled job:
- Marks `is_available = false` after **60 s** without heartbeat.
- Recomputes which cell the driver belongs to.
- Migrates the driver to the new channel set if the cell changed.

## 📊 Capacity Numbers (MVP target)

| Metric | Target |
|---|---|
| Active drivers online | 5,000 |
| Channels per driver | 9 |
| Active subscribers total | 45,000 |
| Rides inserted / minute (peak) | 200 |
| Realtime gateway p99 latency | 500 ms |

## 🛠️ Tooling

| Tool | Use |
|---|---|
| `supabase-js` `channel()` | Client subscription |
| `postgres_changes` event | CDC capture |
| `pg_notify` (optional) | Custom notifications not tied to row changes |
| Edge Functions | Pre-filter before broadcasting |

## 🔗 Related

- [[01-system-overview]]
- [[50-backend/03-realtime-setup]]
- [[60-data/01-state-machines]]