---
title: "Pricing Engine"
tags:
  - data
  - pricing
  - surge
  - ubar
created: 2026-06-21
type: spec
---

# 💰 Pricing Engine — UBAR

> How a price is computed for a ride request, how surge is determined, and how it's surfaced to the rider. The **only** place the formula lives.

## 🧮 Base Formula

```
price = ( base_fare
        + (distance_km × per_km)
        + (duration_min × per_min) )
        × tier_multiplier
        × surge_multiplier
```

Round to nearest 10 in local currency for display.

### Defaults (Lagos MVP, NGN)

| Tier | `base_fare` | `per_km` | `per_min` | `tier_multiplier` |
|---|---|---|---|---|
| UberX | 500 | 100 | 20 | 1.0 |
| Priority | 500 | 100 | 20 | 1.3 |
| Korra | 500 | 100 | 20 | 1.6 |

### Worked example

Distance 18.7 km, duration 54 min, surge 1.0:

- **UberX** = (500 + 18.7·100 + 54·20) · 1.0 · 1.0 = (500 + 1870 + 1080) = **₦3,450** → rounded to **₦3,450**
- **Priority** = 3450 · 1.3 = ₦4,485 → **₦4,490**
- **Korra** = 3450 · 1.6 = ₦5,520 → **₦5,520**

## 🌊 Surge Multiplier

Surge is **server-computed** and stored in `city_surge`. The client reads it; it never computes it.

### Inputs

| Input | Source |
|---|---|
| `demand` | count of `rides` in `searching` in the cell over last 5 min |
| `supply` | count of `drivers` with `is_available=true` in the cell |
| `weather` | (future) Open-Meteo rain flag |
| `events` | (future) city events feed |

### Formula

```
ratio = demand / max(supply, 1)
surge_multiplier = clamp(1.0 + (ratio - 1.0) × 0.5, 1.0, 3.0)
```

- `ratio = 1` → surge 1.0 (balanced)
- `ratio = 2` → surge 1.5
- `ratio = 3` → surge 2.0
- `ratio ≥ 5` → surge 3.0 (cap)

### Scheduled computation

A Supabase Edge Function (`surge-tick`) runs every 60 s per cell:

```ts
// supabase/functions/surge-tick/index.ts
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async () => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  // Count demand + supply per cell
  const { data: cells } = await supabase.rpc('cell_demand_supply');
  for (const c of cells ?? []) {
    const ratio = c.demand / Math.max(c.supply, 1);
    const mult = Math.min(3.0, Math.max(1.0, 1 + (ratio - 1) * 0.5));
    await supabase.from('city_surge').upsert({
      cell: c.cell,
      city: 'lagos',
      multiplier: mult,
      computed_at: new Date().toISOString(),
    });
  }
  return new Response('ok');
});
```

```sql
-- Compute demand/supply per cell
create or replace function cell_demand_supply()
returns table (cell text, demand bigint, supply bigint)
language sql stable as $$
  with
    d as (
      select 'lagos_' || floor(pickup_lat / 0.05)::text
            || '_' || floor(pickup_lng / 0.05)::text as cell,
             count(*)::bigint as demand
      from public.rides
      where status = 'searching'
        and created_at > now() - interval '5 minutes'
      group by 1
    ),
    s as (
      select 'lagos_' || floor(latitude / 0.05)::text
            || '_' || floor(longitude / 0.05)::text as cell,
             count(*)::bigint as supply
      from public.drivers
      where is_available = true
      group by 1
    )
  select coalesce(d.cell, s.cell) as cell,
         coalesce(d.demand, 0) as demand,
         coalesce(s.supply, 0) as supply
  from d full outer join s using (cell);
$$;
```

## 🧾 Client-side price build

```ts
// app/pricing/compute.ts
type Tier = { base_fare: number; per_km: number; per_min: number; multiplier: number };

export function computePrice(
  tier: Tier,
  distanceKm: number,
  durationMin: number,
  surge: number,
): number {
  const base = tier.base_fare + distanceKm * tier.per_km + durationMin * tier.per_min;
  const raw = base * tier.multiplier * surge;
  return Math.round(raw / 10) * 10; // round to nearest 10
}
```

## 🛡️ Guard-rails

| Rule | Why |
|---|---|
| Min price = `base_fare` | Even a 0 km ride costs the flag drop. |
| Max price = `base_fare × 50` | Sanity check against bad Distance Matrix data. |
| Surge ≤ 3.0 | Cap to avoid PR disasters. |
| Surge ≥ 1.0 | Never go below base (would lose drivers). |

## 🔁 Refunds & Adjustments

- **Rider cancels before accept:** no charge.
- **Rider cancels after accept, before pickup:** small fee (₦200 in MVP).
- **Driver cancels after accept:** no rider charge; driver may see acceptance-rate hit (future).
- **Trip auto-completed by timeout:** full price, with `meta.reason='heartbeat_timeout'`.

## 📊 Analytics Events

Every price shown to a rider is logged:

```sql
insert into price_quotes
  (ride_id_null, tier_id, distance_km, duration_min, surge, price, shown_at)
values (null, ?, 18.7, 54, 1.0, 3450, now());
```

When the rider picks a tier, the matching quote is upgraded to a ride.

## 🔗 Related

- [[01-state-machines]]
- [[50-backend/01-supabase-schema]]
- [[50-backend/04-google-maps-integration]]