---
tags: [entity, backend, saas, supabase, postgres, auth, realtime, storage]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Supabase

The backend platform that powers [[Ubar]]. Provides Postgres, Auth, Storage, Realtime, and Edge Functions as a managed service, replacing what would otherwise be a custom Node/Express + Postgres + Redis + S3 + WebSocket stack.

See also: [[Architecture Overview]], [[Free Tier Architecture]], [[Row Level Security]], ADR-001 in [[Decisions]].

## What it is

Supabase is an open-source Firebase alternative built on PostgreSQL. Each Supabase project ships with:

| Capability | What it gives Ubar |
|---|---|
| **Postgres database** | The single source of truth for [[Ubar]] data: products, orders, profiles, addresses, wilayas, communes, etc. (See [[SPECIFICATION]] §6.) |
| **Supabase Auth** | Email + password auth, JWT sessions, password reset, OAuth hooks. Backed by GoTrue; integrates with Postgres via the `auth.users` schema. |
| **PostgREST** | Auto-generated typed REST API over the database. The mobile and admin apps talk to tables directly without writing server code. |
| **Supabase Storage** | S3-compatible object storage. Used for `product-images` (public read, admin write) and `avatars` (signed URLs, v1.1). |
| **Supabase Realtime** | WebSocket channels over Postgres changes (logical replication). Used for live catalog updates and live order queue. |
| **Edge Functions** | Deno-based serverless functions for orchestration that needs server-only logic (`place_order`, `transition_order_status`, `compute_delivery_fee`). |
| **Dashboard** | UI for managing tables, RLS policies, users, logs. Used by the platform operator (not the shop admins). |

## Why we chose it

The Yumya tutorial in [[youtube-tutorial-yumya]] demonstrated that Supabase can carry the full weight of a multi-surface e-commerce product without a custom backend. For [[Ubar]] specifically:

1. **Free tier sustainability** — Supabase's free tier covers Postgres (500 MB), Auth (50k MAU), Storage (1 GB), Realtime (200 concurrent, 2M messages/mo), Edge Functions (500k invocations/mo). [[SPECIFICATION]] NFR-11 requires the stack to handle 5 000 MAU and 500 orders/day on the free tier. See [[Free Tier Architecture]].
2. **Postgres + RLS = a security model we can reason about** — [[Row Level Security]] policies are SQL, version-controlled in migrations, and applied at the database. No API server means no API server to forget to enforce on.
3. **Realtime is built-in** — Live catalog (G-01) and live order queue (FR-ADM-O-001) are first-class, not a sidecar service.
4. **TypeScript client SDK** — `supabase-js` generates typed clients from the schema, which fits cleanly with the React Native + React + TS codebases.
5. **Edge Functions for the few things that need a server** — Stock decrement, status transitions, delivery-fee computation. Everything else is PostgREST.

## Free tier limits relevant to Ubar

(Taken from Supabase's published free-tier plan. See [[Free Tier Architecture]] for how Ubar stays within these.)

| Resource | Free limit | Ubar expected usage |
|---|---|---|
| Database size | 500 MB | ~50 MB in v1 (seeded wilayas/communes dominate); ~200 MB at 50k orders |
| Auth MAU | 50,000 | Up to 5,000 (NFR-11) |
| Storage | 1 GB | ~500 MB for ~2k product images @ ~250 KB each |
| Realtime concurrent | 200 connections | ~50 admin + ~150 mobile at peak |
| Realtime messages | 2 M / month | Well under at 500 orders/day |
| Edge Function invocations | 500,000 / month | ~15k / month at 500 orders/day |
| Edge Function CPU | 10 s / invocation (free) | Sub-second per call |
| Egress | 5 GB / month | ~3 GB / month with image delivery |

If Ubar exceeds any of these, the migration path is to a Supabase Pro plan ($25/mo) — not a rewrite.

## RLS and the `is_admin()` helper

Every table has [[Row Level Security]] enabled. The shared helper `is_admin()` reads `profiles.role` for the calling `auth.uid()` and is referenced from every admin-only policy. Defined as:

```sql
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;
```

Full policy table lives in [[SPECIFICATION]] §6.1 and is discussed in [[Row Level Security]].

## How Ubar uses Supabase

- **Database** — schema and migrations under `supabase/migrations/`, seeded with wilayas/communes/categories via `supabase/seed.sql`.
- **Auth** — `supabase.auth.signUp / signInWithPassword / signOut / resetPasswordForEmail` from both clients.
- **Realtime** — `supabase.channel('products').on('postgres_changes', ...)` in the mobile home screen; `supabase.channel('orders').on('postgres_changes', ...)` in the admin queue.
- **Storage** — `supabase.storage.from('product-images').upload(...)` from the admin product form; `getPublicUrl(...)` from the mobile product card.
- **Edge Functions** — `supabase.functions.invoke('place_order', { body: {...} })` from the mobile checkout button.

## What Supabase does NOT do for us

- **No card payments** — see [[Cash on Delivery in Algeria]]. No PCI surface is needed and none is provisioned.
- **No image transformation** — `product-images` are served as-uploaded. CDN resizing/optimization is a v1.1 candidate.
- **No cron in free tier** — the 90-day soft-delete purge (NFR-10) will be implemented via Edge Function on a manual or external scheduler (see [[Free Tier Architecture]]).

## Related

- [[Ubar]] — the product.
- [[youtube-tutorial-yumya]] — the tutorial that established Supabase as the backend.
- [[Free Tier Architecture]] — limits and how Ubar stays within them.
- [[Row Level Security]] — RLS policies on every table.
- [[Architecture Overview]] — where Supabase sits in the system.
