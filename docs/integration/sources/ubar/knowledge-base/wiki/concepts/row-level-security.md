---
tags: [concept, security, postgres, rls, supabase, is_admin, auth]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Row-Level Security (RLS)

The single most important security concept in [[Ubar]]. RLS is a Postgres feature that Supabase exposes cleanly: every table has SQL policies that restrict which rows a given user can SELECT, INSERT, UPDATE, or DELETE. Because [[Ubar]] has no custom API server, **RLS is the only access-control layer**. Get it wrong and a customer can read another customer's orders.

See also: [[Supabase]], [[Ubar]] (NFR-03, NFR-04, NFR-05), ADR-001 + ADR-006 in [[Decisions]], [[SPECIFICATION]] §6.1.

## What RLS is

Postgres Row-Level Security lets you attach policies like `USING (user_id = auth.uid())` to a table. Once RLS is enabled on a table, the policy is enforced for every query — including from the Supabase client SDK, from PostgREST, and from Realtime.

In Supabase specifically, the calling user's JWT is parsed and `auth.uid()` resolves to the user's UUID inside RLS expressions. This means policies can branch on `auth.uid()` (the user) and on `is_admin()` (the role, looked up from `profiles`).

## Why Ubar relies on it

[[Ubar]] has no Node/Express backend. Both clients (mobile app and admin web app) call [[Supabase]] directly via PostgREST. That choice (ADR-001 in [[Decisions]]) is great for velocity — but it means there is **no application-layer authorization**. If a customer can construct an HTTP request, they can hit any table. RLS is the wall.

Three NFRs depend on this:

- **NFR-03** — "RLS on all Supabase tables; customers read only public data; mutate only their own rows."
- **NFR-04** — "Passwords via Supabase Auth (bcrypt + JWT). Storage RLS." (No card data, no card auth.)
- **NFR-05** — "Admin routes guarded client + server (RLS)."

## The `is_admin()` helper

A single SQL function is the linchpin of every admin policy. It looks up the calling user's role in `profiles` and returns true iff the user is an active admin:

```sql
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and is_active = true
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
```

Notes:

- `stable` — same answer within a transaction; lets the planner cache.
- `security definer` — runs as the function owner, so the caller does not need direct SELECT on `profiles` to be evaluated.
- `set search_path = public` — defends against search-path hijacking.
- `revoke ... from public; grant ... to authenticated` — only logged-in users may invoke it.

## Policy table

Summarised from [[SPECIFICATION]] §6.1. `auth` = any authenticated user. `customer` = any authenticated user whose role is `customer`. `admin` = any user where `is_admin()` returns true.

| Table | Role | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| `profiles` | customer | own row (`id = auth.uid()`) | — | own row (cannot change `role` / `is_active`) | — |
| `profiles` | admin | all | — | all (can change role/is_active) | — |
| `wilayas` | auth | all | — | — | — |
| `communes` | auth | all | — | — | — |
| `categories` | auth | all | admin | admin | admin |
| `products` | auth | `is_active = true` | admin | admin | admin |
| `product_images` | auth | parent product visible | admin | admin | admin |
| `cart_items` | customer | own (`user_id = auth.uid()`) | own | own | own |
| `cart_items` | admin | all | — | — | — |
| `addresses` | customer | own | own | own | own (if not used by non-cancelled order) |
| `addresses` | admin | all | — | — | — |
| `orders`, `order_items` | customer | own | — (via `place_order` Edge Function) | — | — |
| `orders`, `order_items` | admin | all | — | via `transition_order_status` | — |
| `order_status_history` | customer | own (join through `orders`) | via function | — | — |
| `order_status_history` | admin | all | via function | — | — |

The order-mutating Edge Functions use `service_role` (server-only) to bypass RLS and then re-enforce state-machine invariants in code.

## Worked example: customer reading their own cart

```sql
create policy "cart_items_select_own"
on public.cart_items for select
to authenticated
using (user_id = auth.uid());
```

A customer with JWT `uid=A` issues `GET /cart_items`. Postgres rewrites the query to `select * from cart_items where user_id = 'A'`. They cannot see another user's rows even if they try `?user_id=eq.B` — the `using` clause is AND-ed, not OR-ed.

## Worked example: admin updating any product

```sql
create policy "products_admin_all"
on public.products for all
to authenticated
using (is_admin())
with check (is_admin());
```

A user whose `profiles.role = 'admin'` (and `is_active = true`) can SELECT/INSERT/UPDATE/DELETE any product. A customer can SELECT only `is_active = true` rows.

## How policies are tested

- **Migration tests** — every `supabase/migrations/*.sql` file that enables RLS is paired with a `supabase/tests/*.test.sql` pgTAP test that asserts a customer cannot read another customer's rows.
- **Local dev** — `supabase db reset` runs migrations + seeds + tests in CI.
- **Manual** — the mobile app is run with a customer JWT and an admin JWT in two browsers/phones to confirm the admin sees more rows than the customer.

## What RLS does NOT do

- **It does not validate input shape** — use Postgres CHECK constraints or Edge Function validation for that (e.g. `phone ~ '^0[5-7]\d{8}$'`).
- **It does not enforce state-machine transitions on `orders.status`** — that is the job of the `transition_order_status` Edge Function (see [[Order State Machine]]).
- **It does not rate-limit** — Supabase has separate rate-limiting on Auth and PostgREST.

## Related

- [[Supabase]] — the platform that surfaces RLS.
- [[Ubar]] — NFR-03/04/05 depend on this.
- [[Order State Machine]] — the other half of order security; policies gate access, the state machine gates transitions.
- [[Decisions]] — ADR-001 (Supabase → no API server → RLS is the wall), ADR-006 (role field on `profiles` → `is_admin()` is possible).
- [[SPECIFICATION]] §6.1.
