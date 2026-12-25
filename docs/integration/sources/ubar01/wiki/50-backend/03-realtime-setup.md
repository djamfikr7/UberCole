---
title: "Realtime Setup"
tags:
  - backend
  - realtime
  - supabase
  - triggers
  - ubar
created: 2026-06-21
type: spec
---

# 📡 Realtime Setup — UBAR

> The how-to companion to [[20-architecture/03-realtime-architecture]]. Every command you need to run, in order.

## 🧰 Step 1 — Enable Realtime for our tables

By default Supabase Realtime only broadcasts tables that have been **added to the publication**.

```sql
alter publication supabase_realtime add table public.rides;
alter publication supabase_realtime add table public.drivers;
alter publication supabase_realtime add table public.ride_events;
```

## 🧰 Step 2 — Allow authenticated users to broadcast / receive

```sql
-- Allow authenticated users to send & receive realtime messages
-- (this is the standard Supabase policy)
create policy "Authenticated realtime"
  on public.realtime.messages for all
  to authenticated
  using (true)
  with check (true);
```

## 🧰 Step 3 — Create a "broadcast" trigger for new rides

Sometimes you need a *custom* payload (smaller than the full row) sent to clients. We use a function + trigger:

```sql
create or replace function public.notify_new_ride()
returns trigger language plpgsql as $$
declare
  cell text;
begin
  -- Compute a coarse cell key from pickup coords.
  -- Lagos MVP: cells are ~5 km wide. floor(lat/0.05) gives ~5.5 km cells.
  cell := 'lagos_' || floor(new.pickup_lat / 0.05)::text
                || '_' || floor(new.pickup_lng / 0.05)::text;

  perform pg_notify(
    'rides',
    json_build_object(
      'type',    'INSERT',
      'cell',    cell,
      'ride_id', new.id,
      'pickup',  json_build_array(new.pickup_lat, new.pickup_lng),
      'price',   new.price,
      'tier',    new.tier_id,
      'status',  new.status
    )::text
  );
  return new;
end; $$;

create trigger rides_notify
  after insert on public.rides
  for each row execute function public.notify_new_ride();
```

## 🧰 Step 4 — Driver-side subscription (TypeScript)

```ts
// app/realtime/useNearbyRides.ts
import { supabase } from '@/lib/supabase';
import { useEffect, useState } from 'react';

type Ride = {
  id: string;
  pickup_lat: number;
  pickup_lng: number;
  price: number;
  status: 'searching' | 'accepted';
};

export function useNearbyRides(driverCoords: { lat: number; lng: number }) {
  const [rides, setRides] = useState<Ride[]>([]);

  useEffect(() => {
    const cells = neighborCells(driverCoords, 1); // 3x3 grid

    const channels = cells.map(cell =>
      supabase
        .channel(`rides:${cell}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'rides' },
          payload => {
            if (payload.new.status !== 'searching') return;
            const km = haversine(driverCoords, {
              lat: payload.new.pickup_lat,
              lng: payload.new.pickup_lng,
            });
            if (km > 5) return;
            setRides(prev => [...prev, payload.new as Ride]);
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'rides' },
          payload => {
            setRides(prev =>
              prev.filter(r => r.id !== payload.new.id)
            );
          }
        )
        .subscribe()
    );

    return () => channels.forEach(ch => supabase.removeChannel(ch));
  }, [driverCoords.lat, driverCoords.lng]);

  return rides;
}
```

## 🧰 Step 5 — Rider-side subscription (wait for accept)

```ts
// After INSERT ride
const channel = supabase
  .channel(`ride:${rideId}`)
  .on(
    'postgres_changes',
    {
      event: 'UPDATE',
      schema: 'public',
      table: 'rides',
      filter: `id=eq.${rideId}`,
    },
    payload => {
      if (payload.new.status === 'accepted') {
        navigate('RideAccepted', { ride: payload.new });
      } else if (payload.new.status === 'canceled') {
        navigate('Home', { toast: 'Trip canceled' });
      }
    }
  )
  .subscribe();
```

## 🧰 Step 6 — Heartbeat (driver → server)

Drivers push a row to `driver_heartbeats` every 15 s via REST:

```ts
async function pushHeartbeat(coords: Coords) {
  await supabase.from('driver_heartbeats').insert({
    driver_id: driverRow.id,
    latitude:  coords.lat,
    longitude: coords.lng,
    speed_kmh: coords.speed,
    battery_pct: await Battery.getLevelAsync(),
  });
}
```

A `pg_cron` job marks drivers offline after 60 s of silence:

```sql
select cron.schedule(
  'driver-heartbeat-timeout',
  '* * * * *',
  $$
    update public.drivers
    set is_available = false
    where is_available = true
      and updated_at < now() - interval '60 seconds';
  $$
);
```

## 🧰 Step 7 — Cleanup stale channels

If a driver closes the app, the server eventually times out the WS. Supabase handles this automatically (default 60 s) but you can shorten it via the dashboard.

## 🧰 Step 8 — Cost guard

- Cap the number of `postgres_changes` subscriptions per client to **9** (3×3 cell area).
- Do not subscribe to whole-table events; always use `filter:`.
- Use broadcast channels (`type: 'broadcast'`) for ephemeral messages (driver typing indicator, etc.).

## 🧪 Smoke Test

```bash
# Insert a ride via PostgREST and watch the driver app receive it
curl -X POST "$SUPABASE_URL/rest/v1/rides" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{ "rider_id": "...", "tier_id": "...", "pickup_lat": 6.45, "pickup_lng": 3.40, ... }'
```

Expected: every driver subscribed to the affected cell receives the INSERT event within 1.5 s.

## 🔗 Related

- [[01-supabase-schema]]
- [[02-rls-policies]]
- [[20-architecture/03-realtime-architecture]]