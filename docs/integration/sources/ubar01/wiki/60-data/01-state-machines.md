---
title: "State Machines"
tags:
  - data
  - state-machine
  - lifecycle
  - ubar
created: 2026-06-21
type: spec
---

# 🔂 State Machines — UBAR

> The single source of truth for "what can happen next". Every state transition is guarded by a Postgres trigger; the clients only render.

## 🎫 Ride Lifecycle

```mermaid
stateDiagram-v2
  [*] --> searching: rider requests\nINSERT rides

  searching --> accepted: first driver wins\nUPDATE status='accepted'\ndriver_id=auth.uid()
  searching --> canceled: rider cancels\nor all drivers timeout

  accepted --> arrived: driver on site\nUPDATE status='arrived'
  accepted --> started: driver taps Start\n(skip 'arrived' allowed)
  accepted --> canceled: either party cancels\n(within free window)

  arrived --> started: rider boards\nUPDATE status='started'

  started --> completed: driver taps End\nUPDATE status='completed'\ncompleted_at=now()
  started --> canceled: rare — rider/driver emergency

  completed --> [*]
  canceled --> [*]
```

### Transition Rules (enforced in DB)

| From | To | Allowed by | Trigger check |
|---|---|---|---|
| `searching` | `accepted` | driver | `WHERE status='searching'` atomic UPDATE |
| `searching` | `canceled` | rider, system | `rider_id = auth.uid()` |
| `accepted` | `arrived` | driver | `driver_id = auth.uid()` |
| `accepted` | `started` | driver | `driver_id = auth.uid()` |
| `accepted` | `canceled` | rider, driver | within 60 s of accept → free |
| `arrived` | `started` | driver | `driver_id = auth.uid()` |
| `started` | `completed` | driver | `driver_id = auth.uid()` |
| `started` | `canceled` | system | only on emergency flag |

```sql
create or replace function public.guard_ride_transition()
returns trigger language plpgsql as $$
begin
  -- Whitelist of valid transitions
  if not (
    (old.status = 'searching' and new.status in ('accepted','canceled')) or
    (old.status = 'accepted'  and new.status in ('arrived','started','canceled')) or
    (old.status = 'arrived'   and new.status in ('started','canceled')) or
    (old.status = 'started'   and new.status in ('completed','canceled'))
  ) then
    raise exception 'Invalid ride transition: % → %', old.status, new.status
      using errcode = 'check_violation';
  end if;

  -- On accept: set accepted_at, lock to driver
  if (old.status = 'searching' and new.status = 'accepted') then
    new.accepted_at := now();
    if new.driver_id is null then
      raise exception 'driver_id required on accept';
    end if;
  end if;

  if (new.status = 'started' and old.status <> 'started') then
    new.started_at := now();
  end if;

  if (new.status = 'completed') then
    new.completed_at := now();
  end if;

  if (new.status = 'canceled' and old.status <> 'canceled') then
    new.canceled_at := now();
  end if;

  return new;
end; $$;

create trigger rides_guard_transition
  before update on public.rides
  for each row execute function public.guard_ride_transition();
```

## 🚖 Driver Lifecycle

```mermaid
stateDiagram-v2
  [*] --> unregistered: new auth user
  unregistered --> offline: profile created (user_type='driver')

  offline --> online: tap "Go"\nUPSERT drivers (is_available=true)
  online --> offline: tap "Stop"\nor 60 s heartbeat miss

  online --> on_trip: ride status = 'accepted|arrived|started'
  on_trip --> online: ride status in ('completed','canceled')

  online --> [*]: sign out
  offline --> [*]: sign out
```

### Side Effects

| Transition | Effect |
|---|---|
| `offline → online` | Subscribe to 9 geo-cell channels; start 15 s heartbeat; start foreground service. |
| `online → offline` | Unsubscribe; stop heartbeat; stop foreground service. |
| `online → on_trip` | Stop accepting new modal requests; subscribe to current ride's channel. |
| `on_trip → online` | Re-subscribe to geo-cell channels. |

## 💳 Payment Lifecycle (MVP)

```mermaid
stateDiagram-v2
  [*] --> pending: ride completed
  pending --> authorized: provider authorizes card
  authorized --> captured: provider captures\n(synchronous on completion)
  captured --> refunded: rider disputes\n(out of scope MVP)
  pending --> failed: card declined
  failed --> [*]
  captured --> [*]
  refunded --> [*]
```

For MVP, payment is **stubbed**: `rides.price` is logged at completion; no provider call.

## 🌊 Surge Lifecycle

```mermaid
stateDiagram-v2
  [*] --> dormant: city launched\nmultiplier = 1.0
  dormant --> active: demand/supply > 1.2\n(multiplier > 1.0)
  active --> dormant: demand/supply ≤ 1.0\nfor 5 min
  active --> peak: demand/supply > 2.0\n(multiplier capped at 3.0)
  peak --> active: demand/supply < 2.0
```

Computed by a `pg_cron` job every 60 s. See [[60-data/02-pricing-engine]].

## 🧭 Profile Lifecycle

```mermaid
stateDiagram-v2
  [*] --> provisioned: signup
  provisioned --> active: email verified (optional in MVP)
  active --> suspended: admin action / fraud
  suspended --> active: appeal granted
  active --> deleted: GDPR erasure request
  deleted --> [*]
```

## 🔁 Reconciliation Rules

When state is ambiguous (client crashed, network lost):

| Situation | Server action |
|---|---|
| Ride in `started` > 5 min without heartbeat | Auto → `completed` with `meta={'reason':'heartbeat_timeout'}` |
| Ride in `searching` > 10 min | Auto → `canceled` with `canceled_by='system'` |
| Driver `online` but no heartbeat 60 s | `is_available = false` |

## 🧪 Test Matrix

For each ride transition we have a pgTAP test:

```sql
-- tests/transitions.sql
select throws_ok(
  $$ update rides set status='completed' where id=? and status='searching' $$,
  'Invalid ride transition'
);
select lives_ok(
  $$ update rides set status='accepted', driver_id=? where id=? and status='searching' $$,
  'Valid accept'
);
```

## 🔗 Related

- [[50-backend/01-supabase-schema]]
- [[60-data/02-pricing-engine]]
- [[20-architecture/03-realtime-architecture]]