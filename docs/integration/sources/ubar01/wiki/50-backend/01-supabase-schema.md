---
title: "Supabase Schema"
tags:
  - backend
  - supabase
  - database
  - schema
  - postgres
  - ubar
created: 2026-06-21
type: spec
---

# 🗄️ Supabase Schema — UBAR

> Production-ready DDL for the UBAR database. Each migration lives in `supabase/migrations/` of the UBAR repo. This document is the canonical reference.

## 📐 Conventions

- All PKs are `uuid` with `gen_random_uuid()` default.
- All timestamps are `timestamptz`.
- All geo columns are stored as `numeric` (lat/lng). For queries we use the `earthdistance` + `cube` extensions.
- Every table has RLS enabled. See [[02-rls-policies]].
- All inserts/updates are audited via triggers into an `_audit` schema.

## 🧩 Entity Relationship

```mermaid
erDiagram
  users ||--o| drivers : "may be"
  users ||--o{ rides : "rider_id"
  users ||--o{ rides : "driver_id"
  rides ||--o{ ride_ratings : "1"
  rides ||--o{ ride_events : "many"
  drivers ||--o{ driver_heartbeats : "many"
  rides }o--|| ride_tiers : "tier_id"

  users {
    uuid id PK
    text email
    text full_name
    text user_type
    timestamptz created_at
  }
  drivers {
    uuid id PK
    uuid user_id FK
    numeric latitude
    numeric longitude
    bool is_available
    timestamptz updated_at
  }
  rides {
    uuid id PK
    uuid rider_id FK
    uuid driver_id FK
    uuid tier_id FK
    numeric pickup_lat
    numeric pickup_lng
    numeric dest_lat
    numeric dest_lng
    numeric price
    numeric distance_km
    numeric duration_min
    text status
    timestamptz created_at
    timestamptz completed_at
  }
```

## 🏗️ Extensions

```sql
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";        -- gen_random_uuid()
create extension if not exists "earthdistance";   -- geo helpers
create extension if not exists "cube";             -- required by earthdistance
create extension if not exists "pg_cron";          -- scheduled jobs
create extension if not exists "pg_net";           -- HTTP from SQL
```

## 👤 Profiles (mirrors `auth.users`)

```sql
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  full_name    text,
  phone        text,
  user_type    text not null check (user_type in ('rider','driver')),
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Auto-create a profile when an auth user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, email, full_name, user_type)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'user_type', 'rider')
  );
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

## 🚖 Drivers

```sql
create table public.drivers (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  latitude      numeric(9,6),
  longitude     numeric(9,6),
  is_available  boolean not null default false,
  updated_at    timestamptz not null default now()
);

create index drivers_user_id_idx        on public.drivers(user_id);
create index drivers_available_idx      on public.drivers(is_available) where is_available = true;
create index drivers_geo_idx            on public.drivers using gist (
  earth_box(ll_to_earth(latitude, longitude), 5000)  -- 5 km radius
);
```

## 🚗 Ride Tiers (seed data)

```sql
create table public.ride_tiers (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,    -- 'uberx' | 'priority' | 'korra'
  display_name  text not null,
  capacity      int not null default 4,
  base_fare     numeric not null,
  per_km        numeric not null,
  per_min       numeric not null,
  multiplier    numeric not null default 1.0,  -- tier-specific premium
  sort_order    int not null default 0,
  is_active     boolean not null default true
);

insert into public.ride_tiers (slug, display_name, base_fare, per_km, per_min, multiplier, sort_order) values
  ('uberx',    'UberX',    500, 100, 20, 1.0, 10),
  ('priority', 'Priority', 500, 100, 20, 1.3, 20),
  ('korra',    'Korra',    500, 100, 20, 1.6, 30);
```

## 🎫 Rides

```sql
create table public.rides (
  id              uuid primary key default gen_random_uuid(),
  rider_id        uuid not null references public.profiles(id),
  driver_id       uuid references public.profiles(id),
  tier_id         uuid not null references public.ride_tiers(id),
  pickup_lat      numeric(9,6) not null,
  pickup_lng      numeric(9,6) not null,
  dest_lat        numeric(9,6) not null,
  dest_lng        numeric(9,6) not null,
  pickup_address  text,
  dest_address    text,
  distance_km     numeric not null,
  duration_min    numeric not null,
  price           numeric not null,
  surge_multiplier numeric not null default 1.0,
  status          text not null default 'searching'
                  check (status in ('searching','accepted','arrived','started','completed','canceled')),
  payment_method_id uuid,
  created_at      timestamptz not null default now(),
  accepted_at     timestamptz,
  started_at      timestamptz,
  completed_at    timestamptz,
  canceled_at     timestamptz,
  canceled_by     text check (canceled_by in ('rider','driver','system'))
);

create index rides_rider_idx   on public.rides(rider_id);
create index rides_driver_idx  on public.rides(driver_id);
create index rides_status_idx  on public.rides(status);
create index rides_geo_idx     on public.rides using gist (
  earth_box(ll_to_earth(pickup_lat, pickup_lng), 5000)
);
create index rides_searching_idx on public.rides(created_at) where status = 'searching';
```

## ⭐ Ratings

```sql
create table public.ride_ratings (
  id          uuid primary key default gen_random_uuid(),
  ride_id     uuid not null references public.rides(id) on delete cascade,
  rater_id    uuid not null references public.profiles(id),
  ratee_id    uuid not null references public.profiles(id),
  stars       smallint not null check (stars between 1 and 5),
  tip         numeric not null default 0,
  comment     text,
  created_at  timestamptz not null default now()
);

create index ratings_ratee_idx on public.ride_ratings(ratee_id);
```

## 💓 Driver Heartbeats

```sql
create table public.driver_heartbeats (
  id          bigint generated always as identity primary key,
  driver_id   uuid not null references public.drivers(id) on delete cascade,
  latitude    numeric(9,6) not null,
  longitude   numeric(9,6) not null,
  speed_kmh   numeric,
  heading_deg numeric,
  battery_pct smallint,
  received_at timestamptz not null default now()
);

-- Partition by month to keep table slim
create index hb_driver_time_idx on public.driver_heartbeats(driver_id, received_at desc);
```

## 📝 Ride Events (audit log)

```sql
create table public.ride_events (
  id          bigint generated always as identity primary key,
  ride_id     uuid not null references public.rides(id) on delete cascade,
  actor_id    uuid references public.profiles(id),
  event       text not null,    -- 'requested','accepted','started','completed','canceled'
  meta        jsonb,
  created_at  timestamptz not null default now()
);

create index events_ride_idx on public.ride_events(ride_id, created_at);
```

## 🌊 Surge

```sql
create table public.city_surge (
  city           text primary key,
  cell           text not null,           -- e.g. 'lagos_ikeja_3_4'
  multiplier     numeric not null default 1.0,
  computed_at    timestamptz not null default now()
);

create index surge_cell_idx on public.city_surge(cell);
```

## 🛠️ Trigger — Insert ride event on every ride transition

```sql
create or replace function public.ride_event_logger()
returns trigger language plpgsql as $$
begin
  if (tg_op = 'INSERT') then
    insert into public.ride_events (ride_id, actor_id, event)
    values (new.id, new.rider_id, 'requested');
  elsif (tg_op = 'UPDATE' and old.status <> new.status) then
    insert into public.ride_events (ride_id, actor_id, event)
    values (new.id, auth.uid(), new.status);
  end if;
  return new;
end; $$;

create trigger rides_event_logger
  after insert or update on public.rides
  for each row execute function public.ride_event_logger();
```

## 🧮 Useful Views

### `nearby_drivers` — drivers online within a 5 km radius of a point
```sql
create view public.nearby_drivers as
select
  d.user_id,
  d.latitude,
  d.longitude,
  earth_distance(ll_to_earth(d.latitude, d.longitude),
                 ll_to_earth(r.pickup_lat, r.pickup_lng)) / 1000 as km_to_pickup
from public.drivers d
cross join public.rides r
where d.is_available = true
  and r.status = 'searching'
  and earth_distance(ll_to_earth(d.latitude, d.longitude),
                     ll_to_earth(r.pickup_lat, r.pickup_lng)) <= 5000;
```

## 🔗 Related

- [[02-rls-policies]]
- [[03-realtime-setup]]
- [[60-data/01-state-machines]]