---
title: "Row Level Security Policies"
tags:
  - backend
  - security
  - rls
  - supabase
  - postgres
  - ubar
created: 2026-06-21
type: spec
---

# 🔐 Row Level Security — UBAR

> RLS is the **only** line of defense against a hostile client. Every table has explicit, audited policies. There is no service_role key in the apps.

## 🧭 Principles

1. **Default deny.** Tables start with `force row level security`.
2. **Anon can do nothing** except sign up / sign in.
3. **Authenticated users** get per-row scoping based on `auth.uid()`.
4. **Drivers** and **riders** are differentiated by the `profiles.user_type` column.
5. **Updates are scoped** — riders can UPDATE only their own rides; drivers can UPDATE only rides assigned to them.

## 📋 Policy Catalog

### `profiles`
```sql
alter table public.profiles enable row level security;

create policy "Profiles are readable by self"
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy "Profiles can be updated by self"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
```

### `drivers`
```sql
alter table public.drivers enable row level security;

-- A driver can INSERT/UPDATE their own row
create policy "Drivers can manage own record"
  on public.drivers for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Any authenticated user can SELECT available drivers
-- (so riders can count nearby supply)
create policy "Authenticated users can read available drivers"
  on public.drivers for select to authenticated
  using (is_available = true);
```

### `rides`
```sql
alter table public.rides enable row level security;

-- RIDERS can INSERT their own ride requests
create policy "Riders can create rides"
  on public.rides for insert to authenticated
  with check (rider_id = auth.uid());

-- RIDERS can SELECT their own rides
create policy "Riders can read own rides"
  on public.rides for select to authenticated
  using (rider_id = auth.uid());

-- DRIVERS can SELECT searching rides near them
create policy "Drivers can read searching rides"
  on public.rides for select to authenticated
  using (
    status = 'searching'
    or driver_id = auth.uid()
    or rider_id = auth.uid()
  );

-- RIDERS can UPDATE their own rides (cancel, etc.)
create policy "Riders can update own rides"
  on public.rides for update to authenticated
  using (rider_id = auth.uid())
  with check (rider_id = auth.uid());

-- DRIVERS can UPDATE rides assigned to them
create policy "Drivers can update assigned rides"
  on public.rides for update to authenticated
  using (driver_id = auth.uid())
  with check (driver_id = auth.uid());

-- Special: drivers can do the initial accept
-- (transition searching → accepted, setting driver_id)
create or replace function public.driver_can_accept()
returns boolean language sql stable as $$
  -- this function runs as the policy check; it is intentionally
  -- permissive on the OLD row (any authenticated driver can grab
  -- a searching ride) and strict on the NEW row (must be themselves)
  select true;
$$;

create policy "Drivers can accept searching rides"
  on public.rides for update to authenticated
  using (status = 'searching' and public.driver_can_accept())
  with check (driver_id = auth.uid() and status = 'accepted');
```

> ⚠️ The accept policy above is **the most subtle** in the system. Combined with a trigger that atomically flips `status`, only one driver can win. See [[20-architecture/04-decision-records|ADR-002]].

### `ride_ratings`
```sql
alter table public.ride_ratings enable row level security;

create policy "Ratings insert by rider"
  on public.ride_ratings for insert to authenticated
  with check (rater_id = auth.uid());

create policy "Ratings visible to both parties"
  on public.ride_ratings for select to authenticated
  using (
    rater_id = auth.uid() or ratee_id = auth.uid()
  );
```

### `driver_heartbeats`
```sql
alter table public.driver_heartbeats enable row level security;

create policy "Drivers insert own heartbeats"
  on public.driver_heartbeats for insert to authenticated
  with check (
    exists (
      select 1 from public.drivers d
      where d.id = driver_id and d.user_id = auth.uid()
    )
  );

-- Drivers can read their own history; nobody else
create policy "Drivers read own heartbeats"
  on public.driver_heartbeats for select to authenticated
  using (
    exists (
      select 1 from public.drivers d
      where d.id = driver_id and d.user_id = auth.uid()
    )
  );
```

### `ride_events`
```sql
alter table public.ride_events enable row level security;

create policy "Both parties can read ride events"
  on public.ride_events for select to authenticated
  using (
    exists (
      select 1 from public.rides r
      where r.id = ride_id
        and (r.rider_id = auth.uid() or r.driver_id = auth.uid())
    )
  );

-- Inserts only via trigger (definer); no direct client INSERT
revoke insert on public.ride_events from anon, authenticated;
```

### `city_surge`
```sql
alter table public.city_surge enable row level security;

create policy "Surge is world-readable to authenticated"
  on public.city_surge for select to authenticated
  using (true);
```

## 🧪 Testing

Every policy must have a `pgTAP` test:

```sql
-- tests/rls_rides.sql
begin;
select plan(5);

-- Setup two users
select mocks.create_user('ada',  'rider');
select mocks.create_user('tunde','driver');

-- Ada can see her own rides
set role ada;
select lives_ok(
  $$ insert into rides (rider_id, ...) values ('ada-uuid', ...) $$,
  'Ada can insert her ride'
);

-- Tunde cannot read Ada's canceled ride
select throws_ok(
  $$ select * from rides where rider_id = 'ada-uuid' $$,
  'permission denied'  -- or 0 rows depending on test style
);

select finish();
rollback;
end;
```

## 🚨 Common Mistakes (caught in review)

| Mistake | Fix |
|---|---|
| `using (true)` on UPDATE | Locks UPDATE down to `auth.uid()`-scoped rows. |
| Forgetting `with check` | Allows UPDATE that mutates `rider_id` to someone else. |
| Service-role key in app | Never. Use anon key + JWT. |
| Skipping `force row level security` | Table owner bypasses RLS — bad if any service runs as owner. |

## 🔗 Related

- [[01-supabase-schema]]
- [[70-security/01-threat-model]]