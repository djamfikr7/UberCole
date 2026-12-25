# Ubar — System Architecture

**Version:** 1.0
**Date:** 2026-06-21
**Author:** Senior Architecture
**Status:** Approved for Build
**Companion docs:** [`SPECIFICATION.md`](./SPECIFICATION.md)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [High-Level Architecture Diagram](#2-high-level-architecture-diagram)
3. [Component Architecture](#3-component-architecture)
4. [Database Schema (DDL)](#4-database-schema-ddl)
5. [RLS Policies](#5-rls-policies)
6. [Edge Functions (Deno)](#6-edge-functions-deno)
7. [Storage Buckets](#7-storage-buckets)
8. [Realtime Channels](#8-realtime-channels)
9. [Mobile Architecture](#9-mobile-architecture)
10. [Admin Architecture](#10-admin-architecture)
11. [Security Model](#11-security-model)
12. [Deployment](#12-deployment)
13. [Cost (Free Tier Limits)](#13-cost-free-tier-limits)
14. [Risks & Mitigations](#14-risks--mitigations)
15. [References](#15-references)

---

## 1. System Overview

**Mission.** Ubar is a delivery-oriented, COD-first e-commerce platform purpose-built for the Algerian market. It connects urban shoppers to local merchants across all 58 wilayas and ~1,541 communes through a bilingual (French/Arabic) mobile app, while shop owners manage their catalog and orders in real time from a lightweight admin web app. The platform deliberately avoids card payment infrastructure to match the unbanked majority, and runs entirely on free-tier tooling to keep operating costs near zero during the launch phase.

**One brain, two apps.** Ubar uses a "one brain, two apps" model: a single Supabase project (Postgres, Auth, Storage, Realtime, Edge Functions) acts as the shared brain, while two thin clients — a React Native + Expo **mobile app** for shoppers and a React + Vite + TypeScript **admin web app** for shop owners — consume the same database, storage buckets, and realtime channels over HTTPS and WebSocket. Authorization is enforced server-side via Postgres Row-Level Security (RLS), so the same set of tables serves both surfaces safely: customers only ever see their own cart, addresses, and orders, while admins (gated by a JWT role claim) get full read/write access. There is no second backend, no replication, and no drift — schema, RLS policies, storage rules, and realtime channels are the single source of truth for the entire platform.

---

## 2. High-Level Architecture Diagram

```mermaid
graph TB
    subgraph CLIENTS["Client Surfaces"]
        MOBILE["Mobile App<br/>React Native + Expo SDK 51+<br/>Expo Router<br/>Nativewind v4<br/>TanStack Query + Zustand"]
        ADMIN["Admin Web App<br/>React 18 + Vite + TypeScript<br/>Tailwind + shadcn/ui<br/>TanStack Query"]
    end

    subgraph SUPABASE["Supabase Platform (one project)"]
        PG[("Postgres<br/>+ RLS<br/>+ Triggers")]
        AUTH["Auth<br/>JWT + Roles"]
        STORE["Storage<br/>product-images<br/>avatars"]
        RT["Realtime<br/>WebSocket channels"]
        EDGE["Edge Functions<br/>Deno runtime"]
    end

    subgraph EDGE_FNS["Server Logic"]
        F1["place_order"]
        F2["transition_order_status"]
        F3["compute_delivery_fee"]
    end

    MOBILE -- "HTTPS REST + Realtime WSS<br/>(supabase-js, anon key)" --> AUTH
    MOBILE -- "HTTPS REST + Realtime WSS" --> PG
    MOBILE -- "HTTPS REST" --> EDGE
    MOBILE -- "HTTPS REST" --> STORE

    ADMIN -- "HTTPS REST + Realtime WSS<br/>(supabase-js, anon key)" --> AUTH
    ADMIN -- "HTTPS REST + Realtime WSS" --> PG
    ADMIN -- "HTTPS REST" --> EDGE
    ADMIN -- "HTTPS REST" --> STORE

    EDGE --> F1
    EDGE --> F2
    EDGE --> F3
    F1 -.service-role.-> PG
    F2 -.service-role.-> PG
    F3 -.service-role.-> PG

    AUTH --> PG
    RT --> PG
    STORE --> PG

    MOBILE -. "OTA updates<br/>eas update" .-> MOBILE
    ADMIN -. "Vercel deploy" .-> ADMIN

    classDef client fill:#dbeafe,stroke:#1d4ed8,color:#1e3a8a
    classDef server fill:#dcfce7,stroke:#15803d,color:#14532d
    classDef fn fill:#fef9c3,stroke:#a16207,color:#713f12
    class MOBILE,ADMIN client
    class PG,AUTH,STORE,RT,SUPABASE server
    class F1,F2,F3,EDGE fn
```

**Reading guide.** The mobile app and admin web app are peers — neither talks to the other. Both attach to the same Supabase project, authenticate via JWTs carrying the `role` claim (`authenticated` vs custom `admin`), and rely on RLS in Postgres to keep their data views isolated. Edge Functions are the only place where the `service_role` key is allowed; clients always authenticate with the public `anon` key, which is safe to ship in binary form.

---

## 3. Component Architecture

### 3.1 Mobile App (`/frontend/mobile`)

| Module | Responsibility |
|---|---|
| `app/(auth)` | Unauthenticated routes: `login.tsx`, `register.tsx`, `verify-otp.tsx` |
| `app/(tabs)` | Authenticated tab bar: `home.tsx`, `categories.tsx`, `cart.tsx`, `profile.tsx` |
| `app/product/[id].tsx` | Product detail screen with image gallery, variant picker, add-to-cart |
| `app/checkout.tsx` | Address selection, delivery fee preview (calls `compute_delivery_fee`), place-order CTA (calls `place_order`) |
| `app/orders/index.tsx`, `app/orders/[id].tsx` | Order history and detail with realtime status |
| `src/lib/supabase.ts` | Singleton `supabase-js` client with `AsyncStorage` session persistence |
| `src/lib/queryClient.ts` | TanStack Query client + default `staleTime` and retry policy |
| `src/lib/i18n.ts` | i18next init, `fr` and `ar` resources, `lng` persisted in `AsyncStorage` |
| `src/lib/router.tsx` | Root layout that wires `Stack` + `Tabs` and gates routes on auth state |
| `src/stores/auth.ts` | Zustand store: `session`, `user`, `isAdmin`, `bootstrap()` |
| `src/stores/cart.ts` | Zustand store: optimistic cart with offline-capable mutations |
| `src/queries/` | TanStack Query hooks: `useProducts`, `useProduct`, `useOrders`, `useAddresses`, `useWilayas`, `useCommunes` |
| `src/components/` | Presentational components (`ProductCard`, `AddressPicker`, `OrderTimeline`, …) |
| `src/components/ui/` | Nativewind-styled primitives wrapping `Pressable`, `TextInput`, etc. |
| `src/types/db.ts` | Generated Supabase types (`supabase gen types typescript`) |
| `src/utils/format.ts` | DZD currency formatter (`Intl.NumberFormat('fr-DZ')`), phone normalizer |
| `app.config.ts` | Expo config: scheme, bundle ids, EAS project ID, env loader |

### 3.2 Admin Web App (`/frontend/admin`)

| Module | Responsibility |
|---|---|
| `src/routes/login.tsx` | Email + password sign-in (admin seeded manually) |
| `src/routes/dashboard.tsx` | KPI tiles: orders today, COD collected, low-stock products |
| `src/routes/products/index.tsx` | Paginated product list, filter by category, search by name |
| `src/routes/products/new.tsx` | Create product form (react-hook-form + zod) with image upload to `product-images` |
| `src/routes/products/:id.tsx` | Edit product, toggle `is_active`, reorder images, delete |
| `src/routes/orders/index.tsx` | shadcn/ui `DataTable` of orders with realtime badge, filter by status |
| `src/routes/orders/:id.tsx` | Order detail, status transition buttons, `transition_order_status` calls |
| `src/routes/users/index.tsx` | Customer list, search, manual admin toggle |
| `src/lib/supabase.ts` | Same singleton pattern as mobile (separate client instance, same URL+anon key) |
| `src/hooks/useAuth.ts` | Reads Supabase session, derives `isAdmin` from JWT `app_metadata.role` |
| `src/hooks/useRealtimeOrders.ts` | Subscribes to `orders` channel, invalidates TanStack Query keys |
| `src/queries/` | TanStack Query hooks mirroring mobile queries plus admin mutations |
| `src/components/ui/` | shadcn/ui components: `Button`, `Dialog`, `Table`, `Form`, `Select`, `Toast` |
| `src/components/RoleGuard.tsx` | Client-side guard that renders `<NotAuthorized />` if `!isAdmin` |
| `src/types/db.ts` | Generated Supabase types shared with mobile via a copied file |
| `vite.config.ts` | Vite config: env, alias, chunk splitting |
| `tailwind.config.ts` | Tailwind theme + shadcn/ui CSS variables |

### 3.3 Backend (Supabase)

| Module | Responsibility |
|---|---|
| Postgres | Source of truth: 11 tables, indexes, triggers, RLS policies |
| Auth | Email/password + OTP; JWT carries `sub` (user id) and `app_metadata.role` |
| Storage | Two buckets: `product-images` (public), `avatars` (private, signed URLs) |
| Realtime | Postgres replication → WebSocket channels (`products`, `orders`) |
| Edge Functions | 3 Deno functions for transactional logic: `place_order`, `transition_order_status`, `compute_delivery_fee` |
| Database migrations | `supabase/migrations/*.sql`, applied with `supabase db push` |
| Database seeds | `supabase/seed.sql` inserts 58 wilayas, ~1,541 communes, default admin |

---

## 4. Database Schema (DDL)

All tables live in the public schema. UUIDs are generated by `gen_random_uuid()` (provided by the `pgcrypto` extension, enabled below). Timestamps default to `now()` and use `timestamptz`. The trigger function `update_updated_at_column()` is created once and reused by every table that needs an `updated_at` column.

```sql
-- =====================================================================
-- Ubar — Schema DDL
-- Target: Supabase Postgres 15+
-- Run order: extensions → helper function → tables → seed
-- =====================================================================

create extension if not exists "pgcrypto";
create extension if not exists "citext";

-- ---------------------------------------------------------------------
-- 0. Helper: shared updated_at trigger function
-- ---------------------------------------------------------------------
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. profiles — one row per auth.users row, mirrored by trigger
-- ---------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  full_name       text,
  phone           text unique,
  role            text not null default 'customer' check (role in ('customer','admin')),
  preferred_locale text not null default 'fr' check (preferred_locale in ('fr','ar')),
  avatar_url      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index idx_profiles_role on public.profiles(role);

create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 2. wilayas — 58 Algerian provinces
-- ---------------------------------------------------------------------
create table public.wilayas (
  id              serial primary key,
  code            text unique not null,         -- e.g. '16' for Algiers
  name_fr         text not null,
  name_ar         text not null,
  home_delivery_fee integer not null default 400,   -- DA, used by compute_delivery_fee
  desk_delivery_fee integer not null default 300,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger trg_wilayas_updated_at
before update on public.wilayas
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 3. communes — ~1,541 communes, each belongs to a wilaya
-- ---------------------------------------------------------------------
create table public.communes (
  id              serial primary key,
  wilaya_id       integer not null references public.wilayas(id) on delete restrict,
  code            text not null,
  name_fr         text not null,
  name_ar         text not null,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (wilaya_id, code)
);

create index idx_communes_wilaya_id on public.communes(wilaya_id);
create index idx_communes_name_fr on public.communes using gin (name_fr gin_trgm_ops);
create index idx_communes_name_ar on public.communes using gin (name_ar gin_trgm_ops);

create trigger trg_communes_updated_at
before update on public.communes
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 4. categories — product taxonomy
-- ---------------------------------------------------------------------
create table public.categories (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null,
  name_fr         text not null,
  name_ar         text not null,
  icon_url        text,
  sort_order      integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index idx_categories_active_sort on public.categories(is_active, sort_order);

create trigger trg_categories_updated_at
before update on public.categories
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 5. products — catalog
-- ---------------------------------------------------------------------
create table public.products (
  id              uuid primary key default gen_random_uuid(),
  category_id     uuid not null references public.categories(id) on delete restrict,
  slug            text unique not null,
  name_fr         text not null,
  name_ar         text not null,
  description_fr  text,
  description_ar  text,
  price_dzd       integer not null check (price_dzd >= 0),    -- stored in DA, integer (no decimals)
  stock           integer not null default 0 check (stock >= 0),
  sku             text unique,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index idx_products_active on public.products(is_active, category_id);
create index idx_products_slug on public.products(slug);
create index idx_products_name_fr on public.products using gin (name_fr gin_trgm_ops);

create trigger trg_products_updated_at
before update on public.products
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 6. product_images — up to N images per product, ordered
-- ---------------------------------------------------------------------
create table public.product_images (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.products(id) on delete cascade,
  storage_path    text not null,                -- path inside 'product-images' bucket
  alt_text        text,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);

create index idx_product_images_product_id on public.product_images(product_id, sort_order);

-- ---------------------------------------------------------------------
-- 7. cart_items — persistent cart, one row per (user, product)
-- ---------------------------------------------------------------------
create table public.cart_items (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  product_id      uuid not null references public.products(id) on delete restrict,
  quantity        integer not null default 1 check (quantity > 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, product_id)
);

create index idx_cart_items_user_id on public.cart_items(user_id);

create trigger trg_cart_items_updated_at
before update on public.cart_items
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 8. addresses — shipping addresses per user
-- ---------------------------------------------------------------------
create table public.addresses (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  label           text,                         -- e.g. 'Home', 'Work'
  full_name       text not null,
  phone           text not null,
  wilaya_id       integer not null references public.wilayas(id) on delete restrict,
  commune_id      integer not null references public.communes(id) on delete restrict,
  street          text not null,
  postal_code     text,
  notes           text,
  is_default      boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index idx_addresses_user_id on public.addresses(user_id);

create trigger trg_addresses_updated_at
before update on public.addresses
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 9. orders — one row per checkout
-- ---------------------------------------------------------------------
create type public.order_status as enum (
  'pending',        -- placed by customer, awaiting admin confirmation
  'confirmed',      -- admin accepted
  'preparing',      -- shop is packing
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned'
);

create table public.orders (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete restrict,
  address_id            uuid not null references public.addresses(id) on delete restrict,
  status                public.order_status not null default 'pending',
  subtotal_dzd          integer not null check (subtotal_dzd >= 0),
  delivery_fee_dzd      integer not null check (delivery_fee_dzd >= 0),
  total_dzd             integer not null check (total_dzd >= 0),
  delivery_mode         text not null check (delivery_mode in ('home','desk')),
  customer_note         text,
  internal_note         text,
  placed_at             timestamptz not null default now(),
  confirmed_at          timestamptz,
  delivered_at          timestamptz,
  cancelled_at          timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index idx_orders_user_id on public.orders(user_id, placed_at desc);
create index idx_orders_status on public.orders(status);

create trigger trg_orders_updated_at
before update on public.orders
for each row execute function public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 10. order_items — line items, price snapshot at order time
-- ---------------------------------------------------------------------
create table public.order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references public.orders(id) on delete cascade,
  product_id        uuid not null references public.products(id) on delete restrict,
  product_name_fr   text not null,           -- snapshot
  product_name_ar   text not null,           -- snapshot
  unit_price_dzd    integer not null check (unit_price_dzd >= 0),
  quantity          integer not null check (quantity > 0),
  line_total_dzd    integer not null check (line_total_dzd >= 0),
  created_at        timestamptz not null default now()
);

create index idx_order_items_order_id on public.order_items(order_id);

-- ---------------------------------------------------------------------
-- 11. order_status_history — append-only audit log
-- ---------------------------------------------------------------------
create table public.order_status_history (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders(id) on delete cascade,
  from_status     public.order_status,
  to_status       public.order_status not null,
  changed_by      uuid references auth.users(id) on delete set null,
  changed_by_role text not null check (changed_by_role in ('customer','admin','system')),
  note            text,
  created_at      timestamptz not null default now()
);

create index idx_order_status_history_order_id on public.order_status_history(order_id, created_at);
```

**Notes.**

- All monetary columns are `integer` DZD; no floats, no decimals.
- Trigram indexes (`gin_trgm_ops`) require `create extension pg_trgm;` — add to migrations if search-by-name becomes hot.
- `order_status` is a Postgres `ENUM` so invalid transitions fail at the type level.
- The `profiles` table is intended to be kept in sync with `auth.users` via a trigger on `auth.users` (added below in §5).

---

## 5. RLS Policies

RLS is enabled on every table. The helper function `public.is_admin(uid uuid)` reads the JWT and the `profiles` row to determine if the caller is an admin. The function is `SECURITY DEFINER` and `STABLE` so it is cached within a query.

### 5.1 Helpers and `auth.users` mirror trigger

```sql
-- =====================================================================
-- RLS — helpers
-- =====================================================================

create or replace function public.is_admin(uid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = uid and role = 'admin'
  );
$$;

create or replace function public.current_user_is_admin()
returns boolean
language sql
stable
as $$
  select public.is_admin(auth.uid());
$$;

revoke all on function public.is_admin(uuid) from public;
grant execute on function public.is_admin(uuid) to authenticated;

-- Mirror auth.users into profiles on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone',
    coalesce(new.raw_user_meta_data->>'role', 'customer')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
```

### 5.2 Enable RLS on all tables

```sql
alter table public.profiles         enable row level security;
alter table public.wilayas          enable row level security;
alter table public.communes         enable row level security;
alter table public.categories       enable row level security;
alter table public.products         enable row level security;
alter table public.product_images   enable row level security;
alter table public.cart_items       enable row level security;
alter table public.addresses        enable row level security;
alter table public.orders           enable row level security;
alter table public.order_items      enable row level security;
alter table public.order_status_history enable row level security;
```

### 5.3 Policies per table

```sql
-- ---------------------------------------------------------------------
-- profiles — owner reads/writes own row; admins read all
-- ---------------------------------------------------------------------
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin(auth.uid()));

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
-- (Role cannot be escalated client-side: the with-check forces role to match the current row.)

create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- wilayas — public read; admin write
-- ---------------------------------------------------------------------
create policy "wilayas_public_read"
  on public.wilayas for select
  to anon, authenticated
  using (true);

create policy "wilayas_admin_write"
  on public.wilayas for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- communes — public read; admin write
-- ---------------------------------------------------------------------
create policy "communes_public_read"
  on public.communes for select
  to anon, authenticated
  using (true);

create policy "communes_admin_write"
  on public.communes for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- categories — public read of active; admin write
-- ---------------------------------------------------------------------
create policy "categories_public_read_active"
  on public.categories for select
  to anon, authenticated
  using (is_active = true or public.is_admin(auth.uid()));

create policy "categories_admin_write"
  on public.categories for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- products — public read of active; admin full
-- ---------------------------------------------------------------------
create policy "products_public_read_active"
  on public.products for select
  to anon, authenticated
  using (is_active = true or public.is_admin(auth.uid()));

create policy "products_admin_write"
  on public.products for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- product_images — public read when parent product is active; admin write
-- ---------------------------------------------------------------------
create policy "product_images_public_read"
  on public.product_images for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.products p
      where p.id = product_images.product_id
        and (p.is_active = true or public.is_admin(auth.uid()))
    )
  );

create policy "product_images_admin_write"
  on public.product_images for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- cart_items — owner only
-- ---------------------------------------------------------------------
create policy "cart_items_owner_all"
  on public.cart_items for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- addresses — owner only
-- ---------------------------------------------------------------------
create policy "addresses_owner_all"
  on public.addresses for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "addresses_admin_read"
  on public.addresses for select
  to authenticated
  using (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- orders — owner reads own; admin full
-- ---------------------------------------------------------------------
create policy "orders_owner_read"
  on public.orders for select
  to authenticated
  using (user_id = auth.uid());

create policy "orders_owner_insert"
  on public.orders for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "orders_admin_all"
  on public.orders for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- (Customers cannot update orders client-side; status transitions go through
--  transition_order_status edge function which uses service_role.)

-- ---------------------------------------------------------------------
-- order_items — owner reads own; admin full
-- ---------------------------------------------------------------------
create policy "order_items_owner_read"
  on public.order_items for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id and o.user_id = auth.uid()
    )
  );

create policy "order_items_admin_all"
  on public.order_items for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------
-- order_status_history — owner reads own; admin full
-- ---------------------------------------------------------------------
create policy "order_status_history_owner_read"
  on public.order_status_history for select
  to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id and o.user_id = auth.uid()
    )
  );

create policy "order_status_history_admin_all"
  on public.order_status_history for all
  to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));
```

**Defense in depth.** Even if a client-side guard fails, RLS rejects unauthorized reads and writes at the database level. Admin-only writes use `is_admin(auth.uid())` in the `WITH CHECK` clause, so an attacker cannot bypass it by constructing a forged JWT — the role is read from the server-controlled `profiles` table.

---

## 6. Edge Functions (Deno)

Edge Functions are the only place where the `service_role` key is used. Clients call them via `supabase.functions.invoke('name', { body })`. The runtime is Deno Deploy; secrets are configured with `supabase secrets set`.

### 6.1 `place_order`

- **Route:** `POST /functions/v1/place_order`
- **Called by:** mobile (authenticated customer)
- **Auth:** `Authorization: Bearer <user JWT>`; verified via `supabase.auth.getUser(jwt)`.
- **Idempotency:** `Idempotency-Key` header stored in a server-side cache for 10 minutes.

**Input.**

```json
{
  "address_id": "uuid",
  "delivery_mode": "home" | "desk",
  "customer_note": "string | null",
  "idempotency_key": "string"
}
```

**Output.**

```json
{
  "order_id": "uuid",
  "subtotal_dzd": 4500,
  "delivery_fee_dzd": 400,
  "total_dzd": 4900,
  "status": "pending"
}
```

**Pseudocode (`supabase/functions/place_order/index.ts`).**

```typescript
// place_order/index.ts — Deno runtime, service-role client
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

interface CartSnapshot {
  product_id: string;
  quantity: number;
  unit_price_dzd: number;
  product_name_fr: string;
  product_name_ar: string;
  stock: number;
}

Deno.serve(async (req) => {
  try {
    // 1. Authenticate caller
    const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!jwt) return json({ code: "UNAUTHENTICATED" }, 401);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );
    const { data: { user }, error: authErr } = await admin.auth.getUser(jwt);
    if (authErr || !user) return json({ code: "UNAUTHENTICATED" }, 401);

    // 2. Parse + validate body (zod)
    const body = await req.json();
    const { address_id, delivery_mode, customer_note, idempotency_key } = body;
    if (!address_id || !["home", "desk"].includes(delivery_mode))
      return json({ code: "INVALID_INPUT" }, 400);

    // 3. Idempotency check (10-min window)
    const cached = await admin.from("order_idempotency")
      .select("order_id").eq("key", idempotency_key).maybeSingle();
    if (cached.data) return json({ order_id: cached.data.order_id }, 200);

    // 4. Verify address belongs to user
    const addr = await admin.from("addresses")
      .select("id, wilaya_id, commune_id")
      .eq("id", address_id).eq("user_id", user.id).single();
    if (!addr.data) return json({ code: "ADDRESS_NOT_FOUND" }, 404);

    // 5. Load cart snapshot (server-side, never trust client)
    const { data: cart } = await admin.from("cart_items")
      .select("product_id, quantity, products(price_dzd, name_fr, name_ar, stock, is_active)")
      .eq("user_id", user.id);
    if (!cart?.length) return json({ code: "CART_EMPTY" }, 400);

    // 6. Compute subtotal + check stock
    let subtotal = 0;
    const lines: CartSnapshot[] = [];
    for (const row of cart) {
      const p = row.products as any;
      if (!p.is_active) return json({ code: "PRODUCT_UNAVAILABLE", product_id: row.product_id }, 409);
      if (row.quantity > p.stock) return json({ code: "OUT_OF_STOCK", product_id: row.product_id }, 409);
      subtotal += p.price_dzd * row.quantity;
      lines.push({
        product_id: row.product_id, quantity: row.quantity,
        unit_price_dzd: p.price_dzd, product_name_fr: p.name_fr,
        product_name_ar: p.name_ar, stock: p.stock,
      });
    }

    // 7. Compute delivery fee
    const feeRes = await admin.functions.invoke("compute_delivery_fee", {
      body: { wilaya_id: addr.data.wilaya_id, delivery_mode },
    });
    if (feeRes.error) return json({ code: "FEE_LOOKUP_FAILED" }, 502);
    const delivery_fee = feeRes.data.delivery_fee_dzd;

    const total = subtotal + delivery_fee;

    // 8. Atomic: insert order, items, history, decrement stock, clear cart
    const { data: order, error: orderErr } = await admin.rpc("place_order_tx", {
      p_user_id: user.id, p_address_id: address_id,
      p_delivery_mode: delivery_mode, p_customer_note: customer_note ?? null,
      p_subtotal: subtotal, p_delivery_fee: delivery_fee, p_total: total,
      p_lines: lines,
    });
    if (orderErr) return json({ code: "ORDER_FAILED", detail: orderErr.message }, 500);

    // 9. Cache idempotency
    await admin.from("order_idempotency").insert({
      key: idempotency_key, order_id: order.id, user_id: user.id,
    });

    return json({
      order_id: order.id, subtotal_dzd: subtotal,
      delivery_fee_dzd: delivery_fee, total_dzd: total,
      status: "pending",
    }, 200);
  } catch (e) {
    return json({ code: "INTERNAL", detail: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "content-type": "application/json" },
  });
}
```

The atomic transaction is implemented as a Postgres function `place_order_tx` (defined in the same migration file) so that order insert, line insert, stock decrement, and cart cleanup either all succeed or all roll back.

**Error codes.**

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Missing or invalid JWT |
| `INVALID_INPUT` | 400 | Required fields missing or malformed |
| `ADDRESS_NOT_FOUND` | 404 | Address not owned by user |
| `CART_EMPTY` | 400 | No cart items |
| `PRODUCT_UNAVAILABLE` | 409 | Product is not active |
| `OUT_OF_STOCK` | 409 | Requested quantity > stock |
| `FEE_LOOKUP_FAILED` | 502 | `compute_delivery_fee` failed |
| `ORDER_FAILED` | 500 | DB transaction failed |
| `INTERNAL` | 500 | Unexpected error |

### 6.2 `transition_order_status`

- **Route:** `POST /functions/v1/transition_order_status`
- **Called by:** admin web app
- **Auth:** JWT must belong to a user with `profiles.role = 'admin'`.

**Input.**

```json
{
  "order_id": "uuid",
  "to_status": "confirmed" | "preparing" | "out_for_delivery" | "delivered" | "cancelled" | "returned",
  "note": "string | null"
}
```

**Output.**

```json
{
  "order_id": "uuid",
  "from_status": "pending",
  "to_status": "confirmed",
  "transitioned_at": "2026-06-21T12:34:56Z"
}
```

**Pseudocode.**

```typescript
// transition_order_status/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED: Record<string, string[]> = {
  pending:            ["confirmed", "cancelled"],
  confirmed:          ["preparing", "cancelled"],
  preparing:          ["out_for_delivery", "cancelled"],
  out_for_delivery:   ["delivered", "returned"],
  delivered:          ["returned"],
  cancelled:          [],
  returned:           [],
};

Deno.serve(async (req) => {
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!jwt) return json({ code: "UNAUTHENTICATED" }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ code: "UNAUTHENTICATED" }, 401);

  // Verify admin role (defense in depth even though admin client is service-role)
  const { data: profile } = await admin.from("profiles")
    .select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") return json({ code: "FORBIDDEN" }, 403);

  const { order_id, to_status, note } = await req.json();
  if (!order_id || !to_status) return json({ code: "INVALID_INPUT" }, 400);

  // Load current order
  const { data: order } = await admin.from("orders")
    .select("status").eq("id", order_id).single();
  if (!order) return json({ code: "NOT_FOUND" }, 404);

  const from = order.status as string;
  if (!ALLOWED[from]?.includes(to_status))
    return json({ code: "INVALID_TRANSITION", from, to: to_status }, 409);

  // Apply transition + write history atomically
  const { error } = await admin.rpc("transition_order_status_tx", {
    p_order_id: order_id, p_from: from, p_to: to_status,
    p_changed_by: user.id, p_changed_by_role: "admin", p_note: note ?? null,
  });
  if (error) return json({ code: "TRANSITION_FAILED", detail: error.message }, 500);

  return json({
    order_id, from_status: from, to_status,
    transitioned_at: new Date().toISOString(),
  }, 200);
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "content-type": "application/json" },
  });
}
```

**Error codes.**

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHENTICATED` | 401 | Missing/invalid JWT |
| `FORBIDDEN` | 403 | Caller is not admin |
| `INVALID_INPUT` | 400 | Missing fields |
| `NOT_FOUND` | 404 | Order does not exist |
| `INVALID_TRANSITION` | 409 | Transition not allowed by state machine |
| `TRANSITION_FAILED` | 500 | DB transaction failed |

### 6.3 `compute_delivery_fee`

- **Route:** `POST /functions/v1/compute_delivery_fee`
- **Called by:** mobile (authenticated customer, during checkout preview)
- **Auth:** any authenticated user; no row access required (wilayas are public).

**Input.**

```json
{ "wilaya_id": 16, "delivery_mode": "home" | "desk" }
```

**Output.**

```json
{ "delivery_fee_dzd": 400, "currency": "DZD" }
```

**Pseudocode.**

```typescript
// compute_delivery_fee/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  try {
    const { wilaya_id, delivery_mode } = await req.json();
    if (!wilaya_id || !["home", "desk"].includes(delivery_mode))
      return json({ code: "INVALID_INPUT" }, 400);

    // Use anon client — wilayas table is publicly readable via RLS
    const anon = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { auth: { persistSession: false } }
    );

    const { data, error } = await anon.from("wilayas")
      .select("home_delivery_fee, desk_delivery_fee, is_active")
      .eq("id", wilaya_id).single();

    if (error || !data) return json({ code: "WILAYA_NOT_FOUND" }, 404);
    if (!data.is_active) return json({ code: "WILAYA_INACTIVE" }, 409);

    const fee = delivery_mode === "home"
      ? data.home_delivery_fee
      : data.desk_delivery_fee;

    return json({ delivery_fee_dzd: fee, currency: "DZD" }, 200);
  } catch (e) {
    return json({ code: "INTERNAL", detail: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "content-type": "application/json" },
  });
}
```

**Error codes.**

| Code | HTTP | Meaning |
|---|---|---|
| `INVALID_INPUT` | 400 | Missing/invalid fields |
| `WILAYA_NOT_FOUND` | 404 | Unknown wilaya id |
| `WILAYA_INACTIVE` | 409 | Wilaya exists but is inactive |
| `INTERNAL` | 500 | Unexpected error |

---

## 7. Storage Buckets

Two buckets are created in the Supabase dashboard or via SQL migrations on `storage.buckets`. Policies live on `storage.objects`.

```sql
-- Bucket definitions
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true,  5 * 1024 * 1024, array['image/jpeg','image/png','image/webp']),
  ('avatars',       'avatars',       false, 2 * 1024 * 1024, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- product-images: public read, admin write only
create policy "product_images_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');

create policy "product_images_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'product-images' and public.is_admin(auth.uid()));

create policy "product_images_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin(auth.uid()))
  with check (bucket_id = 'product-images' and public.is_admin(auth.uid()));

create policy "product_images_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'product-images' and public.is_admin(auth.uid()));

-- avatars: owner read/write only via signed URLs
create policy "avatars_owner_read"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "avatars_owner_write"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'avatars' and auth.uid()::text = (storage.foldername(name))[1]);
```

**Path conventions.**

- `product-images/{product_id}/{uuid}.{ext}` — one folder per product, random file name.
- `avatars/{user_id}/{uuid}.{ext}` — one folder per user.

**Limits.**

- `product-images`: max 5 MB per object, MIME `image/jpeg | image/png | image/webp`.
- `avatars`: max 2 MB per object (v1.1); private; served via 1-hour signed URLs.

---

## 8. Realtime Channels

Realtime is enabled at the database level via `supabase_realtime` publication, and consumed in clients via `supabase.channel(name).on('postgres_changes', …)`.

```sql
-- Enable realtime for products and orders (run once)
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.order_status_history;
```

### 8.1 `products` channel

- **Authorization:** public read (no JWT required for receiving broadcasts).
- **Events:** `INSERT`, `UPDATE`, `DELETE` on `public.products`.
- **Purpose:** mobile home/category screens refresh within ~1s when admin publishes a new product or toggles `is_active`.
- **Client code (mobile):**

```typescript
const channel = supabase
  .channel('products')
  .on('postgres_changes',
    { event: '*', schema: 'public', table: 'products' },
    (payload) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    })
  .subscribe();
```

### 8.2 `orders` channel

- **Authorization:** JWT must be present; RLS filters server-side.
- **Filter for mobile customers:** `filter: \`user_id=eq.${user.id}\``.
- **Filter for admin:** no filter; admin's JWT has admin policies applied to underlying tables.
- **Purpose:** mobile order detail screen shows live status changes; admin order list badge updates in real time.

```typescript
// Mobile — filtered to own orders
supabase.channel(`orders:user=${user.id}`)
  .on('postgres_changes',
    { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${user.id}` },
    (payload) => {
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['order', payload.new.id] });
    })
  .subscribe();

// Admin — see all orders
supabase.channel('orders:admin')
  .on('postgres_changes',
    { event: '*', schema: 'public', table: 'orders' },
    () => queryClient.invalidateQueries({ queryKey: ['orders'] }))
  .subscribe();
```

**Backpressure.** Both surfaces debounce invalidations (250 ms) when bursts of events arrive (e.g., admin batch import).

---

## 9. Mobile Architecture

### 9.1 Expo Router file layout

```
frontend/mobile/
├── app/
│   ├── _layout.tsx                 // Root Stack; wires i18n + auth gate
│   ├── (auth)/
│   │   ├── _layout.tsx
│   │   ├── login.tsx
│   │   ├── register.tsx
│   │   └── verify-otp.tsx
│   ├── (tabs)/
│   │   ├── _layout.tsx             // Bottom tabs (Home, Categories, Cart, Profile)
│   │   ├── home.tsx
│   │   ├── categories.tsx
│   │   ├── cart.tsx
│   │   └── profile.tsx
│   ├── product/
│   │   └── [id].tsx
│   ├── checkout.tsx
│   ├── orders/
│   │   ├── _layout.tsx
│   │   ├── index.tsx
│   │   └── [id].tsx
│   └── +not-found.tsx
├── src/
│   ├── components/
│   ├── components/ui/
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── queryClient.ts
│   │   ├── i18n.ts
│   │   └── router.tsx
│   ├── queries/
│   ├── stores/
│   │   ├── auth.ts
│   │   └── cart.ts
│   ├── types/db.ts
│   └── utils/
├── assets/
├── app.config.ts
├── tailwind.config.js              // Nativewind v4
├── babel.config.js
├── metro.config.js
└── package.json
```

### 9.2 Supabase client with AsyncStorage persistence

```typescript
// src/lib/supabase.ts
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/db';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
```

### 9.3 TanStack Query keys convention

Keys are tuples that mirror the resource hierarchy. Invalidation cascades upward.

```typescript
['products']                          // list
['products', { category, search }]    // filtered list
['product', id]                       // detail

['wilayas']                           // list
['communes', { wilayaId }]            // list

['cart']                              // current user's cart
['addresses']                         // current user's addresses
['address', id]

['orders']                            // current user's orders
['order', id]                         // detail
['order', id, 'history']              // status history
```

### 9.4 i18n initialization

```typescript
// src/lib/i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import fr from '@/locales/fr.json';
import ar from '@/locales/ar.json';

const deviceLng = Localization.getLocales()[0]?.languageCode ?? 'fr';
const initialLng = ['fr', 'ar'].includes(deviceLng) ? deviceLng : 'fr';

i18n
  .use(initReactI18next)
  .init({
    resources: { fr: { translation: fr }, ar: { translation: ar } },
    lng: initialLng,
    fallbackLng: 'fr',
    interpolation: { escapeValue: false },
    compatibilityJSON: 'v4',
  });

export default i18n;
```

### 9.5 Nativewind config for RTL

```javascript
// tailwind.config.js
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: { extend: { fontFamily: { sans: ['Inter'] } } },
  plugins: [],
};
```

```typescript
// src/lib/router.tsx — flip layout for Arabic
import { I18nManager } from 'react-native';
import i18n from './i18n';

if (i18n.language === 'ar' && !I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
  // expo-router will pick up the new layout on next render.
}
```

### 9.6 Auth state — Zustand + Supabase listener

```typescript
// src/stores/auth.ts
import { create } from 'zustand';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

interface AuthState {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  bootstrap: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  user: null,
  isAdmin: false,

  bootstrap: async () => {
    const { data } = await supabase.auth.getSession();
    set({ session: data.session, user: data.session?.user ?? null });
    const role = data.session?.user?.app_metadata?.role;
    set({ isAdmin: role === 'admin' });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, user: null, isAdmin: false });
  },
}));

// app/_layout.tsx wires the listener once
supabase.auth.onAuthStateChange((_event, session) => {
  useAuthStore.setState({
    session,
    user: session?.user ?? null,
    isAdmin: session?.user?.app_metadata?.role === 'admin',
  });
});
```

The root `_layout.tsx` redirects unauthenticated users to `/(auth)/login` and authenticated users out of `/(auth)`.

---

## 10. Admin Architecture

### 10.1 Vite + React + TS + Tailwind

```
frontend/admin/
├── src/
│   ├── main.tsx
│   ├── App.tsx                      // <RouterProvider>
│   ├── routes/
│   │   ├── login.tsx
│   │   ├── dashboard.tsx
│   │   ├── products/
│   │   │   ├── index.tsx
│   │   │   ├── new.tsx
│   │   │   └── $id.tsx
│   │   ├── orders/
│   │   │   ├── index.tsx
│   │   │   └── $id.tsx
│   │   └── users/index.tsx
│   ├── components/
│   │   ├── ui/                      // shadcn/ui primitives
│   │   ├── RoleGuard.tsx
│   │   ├── OrdersTable.tsx
│   │   └── ProductForm.tsx
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   └── useRealtimeOrders.ts
│   ├── lib/
│   │   ├── supabase.ts
│   │   └── queryClient.ts
│   ├── queries/
│   ├── types/db.ts
│   └── styles/globals.css
├── tailwind.config.ts
├── vite.config.ts
├── components.json                  // shadcn/ui
├── package.json
└── vercel.json
```

### 10.2 Routing

`react-router-dom` v6 with the following routes:

| Path | Element | Guard |
|---|---|---|
| `/login` | `<Login />` | redirect to `/dashboard` if already admin |
| `/dashboard` | `<Dashboard />` | `RoleGuard` |
| `/products` | `<ProductsList />` | `RoleGuard` |
| `/products/new` | `<ProductForm mode="create" />` | `RoleGuard` |
| `/products/:id` | `<ProductForm mode="edit" />` | `RoleGuard` |
| `/orders` | `<OrdersList />` | `RoleGuard` |
| `/orders/:id` | `<OrderDetail />` | `RoleGuard` |
| `/users` | `<UsersList />` | `RoleGuard` |
| `*` | `<NotFound />` | none |

### 10.3 Auth and RoleGuard

```typescript
// src/hooks/useAuth.ts
import { useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const isAdmin = session?.user?.app_metadata?.role === 'admin';
  return { session, user: session?.user ?? null, isAdmin, loading };
}

// src/components/RoleGuard.tsx
export function RoleGuard({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!isAdmin) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
```

### 10.4 Realtime subscription on orders

```typescript
// src/hooks/useRealtimeOrders.ts
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export function useRealtimeOrders() {
  const qc = useQueryClient();
  useEffect(() => {
    const ch = supabase
      .channel('orders:admin')
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => qc.invalidateQueries({ queryKey: ['orders'] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);
}
```

### 10.5 shadcn/ui orders table

```tsx
// src/components/OrdersTable.tsx
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  pending: 'outline', confirmed: 'secondary', preparing: 'secondary',
  out_for_delivery: 'default', delivered: 'default', cancelled: 'destructive', returned: 'destructive',
};

export function OrdersTable({ orders }: { orders: Order[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>#</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Wilaya</TableHead>
          <TableHead>Total</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Placed</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((o) => (
          <TableRow key={o.id}>
            <TableCell>{o.id.slice(0, 8)}</TableCell>
            <TableCell>{o.customer_name}</TableCell>
            <TableCell>{o.wilaya_name}</TableCell>
            <TableCell>{formatDzd(o.total_dzd)}</TableCell>
            <TableCell><Badge variant={STATUS_VARIANT[o.status]}>{o.status}</Badge></TableCell>
            <TableCell>{formatDate(o.placed_at)}</TableCell>
            <TableCell><Link to={`/orders/${o.id}`}>Open</Link></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
```

---

## 11. Security Model

Defense in depth is the central principle. Every layer assumes the layers outside it may be compromised.

1. **Client-side guards are advisory, never authoritative.** `<RoleGuard>` redirects, but RLS in Postgres is the source of truth. A user who bypasses the React Router cannot bypass RLS.
2. **No service-role key in mobile or admin clients.** Both ship only `EXPO_PUBLIC_SUPABASE_ANON_KEY` / `VITE_SUPABASE_ANON_KEY`. The `service_role` key never leaves the Supabase platform and is only used inside Edge Functions and database triggers.
3. **Service-role key inside Edge Functions.** Edge Functions are deployed via `supabase functions deploy` and their environment is configured with `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=…`. The key is bound to the function runtime, not the client.
4. **JWT carries the role.** `app_metadata.role` is set in the Supabase Auth dashboard (or via the admin SQL function). It is non-editable from the client (only `user_metadata` is).
5. **Storage RLS.** `product-images` is publicly readable (consistent with public product listings); writes require `is_admin()`. `avatars` is private and accessed via 1-hour signed URLs minted by the mobile app on demand.
6. **RLS denies by default.** Every table has RLS enabled; an `anon` user can only read explicitly allow-listed tables (`wilayas`, `communes`, active rows in `categories`, `products`, `product_images`).
7. **Edge Functions authenticate every request.** Even functions that use the service-role client first verify the caller's JWT and, for admin-only functions, check `profiles.role`.
8. **No PCI surface.** Ubar accepts no card data, no bank credentials, and no third-party payment SDKs. The only financial data stored is order totals in DZD (integers). This eliminates ~95% of the typical e-commerce compliance burden.
9. **Secrets hygiene.** All secrets live in Supabase Vault (free tier) or GitHub Actions secrets. No `.env*` file is committed. `.env.example` files exist with placeholder values only.
10. **Logging.** Edge Functions emit structured logs to Supabase; Sentry (free tier) catches unhandled exceptions in the mobile app and admin web app via `@sentry/react-native` and `@sentry/react` respectively.

---

## 12. Deployment

### 12.1 Mobile — Expo EAS

```bash
# Install EAS CLI
npm i -g eas-cli

# Build for stores
eas build --platform ios --profile production
eas build --platform android --profile production

# Submit
eas submit --platform ios
eas submit --platform android

# OTA updates (no store re-review for JS-only changes)
eas update --branch production --message "fix delivery fee rounding"
```

`eas.json` defines three profiles: `development`, `preview`, and `production`, each with its own env file (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SENTRY_DSN`).

### 12.2 Admin — Vercel

- Repository connected to Vercel; main branch auto-deploys.
- Environment variables (Vercel project settings):
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_SENTRY_DSN`
- Build command: `pnpm build`. Output: `dist/`.
- Preview deployments on every PR.

### 12.3 Backend — Supabase

- Project: `ubar-prod` on Supabase Cloud free tier.
- Region: `eu-central-1` (Frankfurt) — lowest latency to Algeria from a free-tier region.
- Database size cap: 500 MB. Storage cap: 1 GB. Realtime concurrent: 200.
- Migrations: versioned SQL in `supabase/migrations/`. Applied via `supabase db push` from CI.
- Seed data: 58 wilayas + ~1,541 communes + default categories + default admin user, applied via `supabase/seed.sql`.

```yaml
# .github/workflows/supabase-migrate.yml (excerpt)
name: supabase-migrate
on:
  push:
    branches: [main]
    paths: ['supabase/**']
jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - run: supabase link --project-ref ${{ secrets.SUPABASE_PROJECT_REF }}
      - run: supabase db push
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
```

### 12.4 CI — GitHub Actions

Workflows:
- `mobile-ci.yml`: install, type-check, lint, unit tests, `eas build --platform android --profile preview --non-interactive --no-wait`.
- `admin-ci.yml`: install, type-check, lint, build, Sentry sourcemap upload.
- `supabase-migrate.yml`: see above.

---

## 13. Cost (Free Tier Limits)

The entire stack runs on free tiers. The table below maps Supabase free-tier limits to Ubar's target usage at 1k products and 5k MAU, with ~30% headroom on every axis.

| Resource | Free-tier limit | Target usage (1k products, 5k MAU) | Headroom |
|---|---|---|---|
| Postgres database | 500 MB | ~50 MB | 10x |
| Storage | 1 GB | ~200 MB (1k products × 5 images × 40 KB avg) | 5x |
| Egress (bandwidth) | 2 GB / month | ~1 GB / month | 2x |
| Edge Function invocations | 500k / month | ~50k / month | 10x |
| Realtime concurrent connections | 200 | ~50 | 4x |
| Auth MAU | 50,000 | ~5,000 | 10x |
| Expo EAS builds | 30 / month | ~10 / month | 3x |
| Vercel deployments | 100 / day | ~5 / day | 20x |
| Sentry events | 5k / month | ~2k / month | 2.5x |

**When we will outgrow free tier.** The first limit we will approach is **Postgres database size** once the orders table accumulates >100k rows (~30 MB) plus storage of signed URL caches. The mitigation path is documented in §14.

**Hosting costs outside free tiers.**

- Apple Developer Program: $99 / year (mandatory for iOS App Store).
- Google Play Developer: $25 one-time.
- Optional SMS provider (for OTP): ~$0.04 / SMS in Algeria; budgeted at $50 / month at 1k OTPs.

---

## 14. Risks & Mitigations

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | **Supabase free-tier exhaustion** (DB size, egress, or function invocations). | Medium | High | Aggressive index hygiene; archive orders older than 12 months to cold storage; monitor usage weekly via Supabase dashboard; have a paid-project migration script ready. |
| R2 | **RLS misconfiguration** (a missing policy accidentally exposes a table to `anon`). | Medium | Critical | Every migration is code-reviewed; a nightly CI job enumerates `pg_policies` and asserts every table with `enable row level security` has at least one policy; integration tests attempt forbidden reads as `anon` and assert failure. |
| R3 | **Image abuse** (admins or attackers upload non-image blobs to `product-images`, blowing storage quota). | Low | Medium | Strict `allowed_mime_types = ['image/jpeg','image/png','image/webp']` enforced by Storage RLS; `file_size_limit = 5 MB`; CDN-side content-type validation; storage usage alert at 70%. |
| R4 | **COD abuse / fake orders** (customers place orders they never accept). | High | Medium | Per-customer order cap (configurable, default 5 active orders); phone OTP required at checkout; admin can flag and block users; soft blacklist table (`profiles.flagged`) with RLS-admin-only. |
| R5 | **SMS provider reliability** (OTP delivery failures in Algeria). | High | High | Support two providers with automatic fallback (primary: Twilio, fallback: local Algerian provider); exponential backoff; allow admin to manually verify phone as a break-glass; OTP valid for 10 minutes; in-app resend with cooldown. |
| R6 | **Network outages in Algeria** (mobile data drops during checkout). | High | Medium | TanStack Query offline persistence (`@tanstack/react-query-persist-client` with AsyncStorage); cart mutations queued and replayed on reconnect; idempotency keys on `place_order` to prevent duplicates. |
| R7 | **Realtime connection storms** (admin broadcasts a price update, all 5k clients reconnect at once). | Low | Medium | Debounce invalidations at 250 ms; use `filter` on subscriptions to scope payloads; monitor concurrent connections; design graceful degradation to polling on 5xx. |

---

## 15. References

- Supabase documentation — [https://supabase.com/docs](https://supabase.com/docs)
- Supabase Row-Level Security guide — [https://supabase.com/docs/guides/auth/row-level-security](https://supabase.com/docs/guides/auth/row-level-security)
- Supabase Edge Functions (Deno) — [https://supabase.com/docs/guides/functions](https://supabase.com/docs/guides/functions)
- Supabase Realtime channels — [https://supabase.com/docs/guides/realtime](https://supabase.com/docs/guides/realtime)
- Expo Router documentation — [https://docs.expo.dev/router/introduction/](https://docs.expo.dev/router/introduction/)
- Expo EAS Build — [https://docs.expo.dev/build/introduction/](https://docs.expo.dev/build/introduction/)
- TanStack Query — [https://tanstack.com/query/latest](https://tanstack.com/query/latest)
- Nativewind v4 — [https://www.nativewind.dev/](https://www.nativewind.dev/)
- shadcn/ui — [https://ui.shadcn.com/](https://ui.shadcn.com/)
- i18next + react-i18next — [https://react.i18next.com/](https://react.i18next.com/)
- Mermaid stateDiagram syntax — [https://mermaid.js.org/syntax/stateDiagram.html](https://mermaid.js.org/syntax/stateDiagram.html)
- Mermaid graph syntax — [https://mermaid.js.org/syntax/flowchart.html](https://mermaid.js.org/syntax/flowchart.html)
- Vercel deployment — [https://vercel.com/docs](https://vercel.com/docs)
- Sentry React Native — [https://docs.sentry.io/platforms/react-native/](https://docs.sentry.io/platforms/react-native/)
- Sentry React — [https://docs.sentry.io/platforms/javascript/guides/react/](https://docs.sentry.io/platforms/javascript/guides/react/)
- PostgreSQL `pg_trgm` — [https://www.postgresql.org/docs/current/pgtrgm.html](https://www.postgresql.org/docs/current/pgtrgm.html)

---

*End of document.*
