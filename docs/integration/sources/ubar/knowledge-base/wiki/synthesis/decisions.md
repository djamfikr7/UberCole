---
tags: [synthesis, adr, decisions, architecture, rationale]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Architectural Decision Records

Running log of significant decisions made for [[Ubar]] v1.0. Each ADR captures the **Context** (what we were choosing between and why), the **Decision** (what we chose), the **Consequences** (what follows, both good and bad), and the **Status** (Accepted / Superseded / Deprecated).

New ADRs are appended; old ones are not edited. Superseded ADRs are marked.

See also: [[Architecture Overview]], [[Tech Stack]], [[Supabase]], [[Cash on Delivery in Algeria]], [[Bilingual UI]].

---

## ADR-001 — Use Supabase as the backend (vs custom Node/Express API)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Architecture

### Context

[[Ubar]] needs a backend that provides authentication, persistent CRUD over ~10 tables, file storage for product images, real-time push for orders and catalog updates, and a place to host the few server-only orchestration calls (place order, transition status, compute delivery fee). The two realistic options for v1.0 were:

1. **Supabase** — managed Postgres + Auth + Storage + Realtime + Edge Functions (Deno). One vendor, one dashboard, free tier that covers v1.0's expected usage ([[Free Tier Architecture]]).
2. **Custom Node/Express + Postgres + S3 + Socket.io + cron** — more code, more deploys, more operational surface, but full control.

The Yumya tutorial ([[youtube-tutorial-yumya]]) demonstrated option 1 carrying a complete e-commerce system end-to-end.

### Decision

Adopt [[Supabase]] as the single backend. Both the mobile app and the admin web app consume it directly via the supabase-js client (PostgREST + Realtime + Auth + Storage + Edge Functions). No custom API server.

### Consequences

- **Velocity.** No API server to build, deploy, or operate. Both clients start querying the database on day one.
- **Security model is RLS.** Because there is no API server, [[Row Level Security]] is the only access-control layer. The whole security model depends on getting `is_admin()` + per-table policies right (covered in [[Row Level Security]]).
- **Free tier is the budget ceiling.** [[Free Tier Architecture]] documents the limits. First real constraint is Realtime concurrent connections at 200; upgrade path is Supabase Pro ($25/mo), not a rewrite.
- **Edge Functions cover the few server-only concerns.** Stock decrement, status transitions, delivery-fee computation. Everything else is PostgREST.
- **Vendor coupling.** Lock-in to Supabase's flavor of Postgres features (Auth schema, Realtime channel format, Edge Function runtime). Acceptable because the upgrade path is to Supabase Pro, not away from Postgres.

---

## ADR-002 — Cash on Delivery only in v1.0 (vs integrate CIB/EDAHABIA online)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Product + Architecture

### Context

[[Ubar]] is targeting Algerian consumers ([[SPECIFICATION]] §1.2). The two realistic online payment options in Algeria are:

1. **Cash on Delivery (*Paiement à la livraison*)** — the dominant payment method. No PCI surface, no payment-processor fees, lowest customer friction.
2. **CIB / EDAHABIA via SATIM** — the local interbank switch. Requires merchant onboarding, contracts, and a PCI-adjacent integration. Higher customer friction, lower conversion at v1.0.

The Yumya tutorial ([[youtube-tutorial-yumya]]) used Stripe; we deliberately chose not to.

### Decision

v1.0 is **COD-only**. The mobile checkout has a single payment option: "Paiement à la livraison" / "الدفع عند الاستلام". No card form anywhere. See [[Cash on Delivery in Algeria]].

### Consequences

- **No PCI scope.** NFR-04 holds: Ubar never touches card data. No PCI-DSS obligations, no Stripe (or any PSP) keys, no payment SDK in the mobile app.
- **Cash reconciliation is an admin workflow.** Admins confirm `delivered` only after cash is collected (FR-ADM-O-005).
- **Failed-delivery flow is real.** If a customer refuses the package, the admin cancels, stock restores, `cancel_reason` records the reason. (OQ-01 explores partner couriers absorbing this risk in v1.1.)
- **Conversion at v1.0 should be high** because the dominant Algerian payment norm is COD, not card.
- **Schema is forward-compatible.** `orders.payment_method` is an enum, currently `{cod}`. A v1.1+ that adds `cib` or `edahabia` is a non-breaking change.
- **No payment-processor fees.** Helps the [[Free Tier Architecture]] cost ceiling.

---

## ADR-003 — React Native + Expo (vs Flutter)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Mobile + Architecture

### Context

[[Ubar]]'s mobile app has to ship to both iOS and Android with one team. The two realistic cross-platform options were:

1. **React Native + Expo** — JavaScript/TypeScript, large ecosystem, Expo's managed workflow + EAS Build + OTA updates. The team already knows React from the admin web app ([[Tech Stack]]).
2. **Flutter** — Dart, single codebase, excellent performance and UI fidelity, growing ecosystem. Requires learning Dart and a different mental model from the web admin.

### Decision

Adopt **React Native + Expo** + Expo Router for file-based routing + Expo SDK 51+ for managed workflow.

### Consequences

- **One language (TypeScript) across mobile, admin, and Edge Functions.** Shared types via `packages/shared-types/`.
- **No Xcode/Android Studio required day-to-day.** Expo handles builds via EAS; CI is a single config file.
- **OTA updates** via `expo-updater` for non-native changes; full EAS Build for native module changes. Free tier covers v1.0 volume ([[Free Tier Architecture]]).
- **RTL support is good but not perfect.** Nativewind (ADR-005) and `I18nManager.forceRTL` cover the layout; a few platform-specific gotchas remain (see [[Bilingual UI]]).
- **No Flutter** means no Skia-based UI advantages, but for a content-heavy e-commerce app the rendering gap is irrelevant.
- **Team velocity preserved.** The team is productive in React on day one.

---

## ADR-004 — TanStack Query for server state (vs Redux Toolkit Query, SWR)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Frontend + Architecture

### Context

Both clients (mobile and admin) need a server-state library that handles caching, refetching, mutations, optimistic updates, and invalidation. The contenders:

1. **TanStack Query (React Query)** — framework-agnostic, mature, batteries-included; has a `useMutation` and a `queryClient` that fit cleanly with supabase-js.
2. **Redux Toolkit Query (RTK Query)** — tightly integrated with Redux; heavier; would force a Redux store on us.
3. **SWR** — smaller and simpler; less ergonomic for complex mutations and optimistic updates; no native React Native story as strong as TanStack Query.

### Decision

Adopt **TanStack Query** in both clients. One shared `queryClient` pattern (`staleTime`, `retry`, query keys) and a shared set of typed hooks for `useProducts`, `useCart`, `useOrders`, etc.

### Consequences

- **Same mental model in mobile and admin.** Reduces cognitive load and bug surface.
- **Optimistic updates for cart and stock.** `useMutation({ onMutate, onError, onSettled })` is the right primitive.
- **Realtime invalidation.** `supabase.channel(...).on('postgres_changes', () => queryClient.invalidateQueries(['products']))` is one line per channel.
- **No Redux store.** Removes a whole category of state-management decisions.
- **Bundle cost.** ~13 KB gzipped. Acceptable.

---

## ADR-005 — Nativewind for mobile styling (vs StyleSheet, Tamagui)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Mobile + Architecture

### Context

The mobile app needs a styling layer. Three contenders:

1. **StyleSheet (RN core)** — built-in, zero dependencies, verbose; no shared design tokens with the admin web app's Tailwind setup.
2. **Nativewind (Tailwind for RN)** — utility classes that compile to RN StyleSheet at build time; **logical-property classes** (`ms-2`, `ps-4`) that flip cleanly for RTL (critical for [[Bilingual UI]]); shares `tailwind.config.ts` design tokens with the admin.
3. **Tamagui** — full design-system framework with a runtime; more opinionated; another mental model beyond Tailwind.

### Decision

Adopt **Nativewind v4** in the mobile app. Share `tailwind.config.ts` design tokens (colors, spacing, typography, radius) with the admin web app's Tailwind setup.

### Consequences

- **RTL flips for free.** Logical-property classes (`ms-2`, `me-2`, `ps-4`, `pe-4`) automatically become the right side in Arabic. See [[Bilingual UI]].
- **Single design system across mobile and admin.** A change to brand color happens once.
- **Utility-class syntax is familiar** to anyone who has used Tailwind on web.
- **No runtime cost.** Nativewind compiles to StyleSheet at build time.
- **Some Tailwind features are unavailable on RN** (e.g. `hover:` is flaky; `:focus` works but needs care). We document the supported subset in the mobile README.

---

## ADR-006 — Role field on profiles table (vs separate admins table)

- **Status:** Accepted
- **Date:** 2026-06-21
- **Deciders:** Architecture + Security

### Context

We need a way to distinguish customers from admins for [[Row Level Security]]. Two designs:

1. **`role` column on `profiles`** — `enum('customer','admin')` on the same row that already extends `auth.users`. The `is_admin()` helper reads it.
2. **Separate `admins` table** — `admins(user_id PK FK profiles.id)`; `is_admin()` becomes `exists (select 1 from admins where user_id = auth.uid())`.

### Decision

Adopt **`role` column on `profiles`**. Default `'customer'`. Admin promotion is an UPDATE on `profiles.role`.

### Consequences

- **One read for `is_admin()`.** Single-row lookup on `profiles` by primary key; fast and stable.
- **No second table to keep in sync** with `auth.users`. A trigger on `auth.users` insert creates a `profiles` row with `role='customer'`; promoting to admin is a one-column UPDATE.
- **`role` is mutable in code; RLS policies must guard it.** The RLS policy on `profiles` for customer UPDATE explicitly disallows changing `role` and `is_active`; only admins can. See [[Row Level Security]].
- **Future-proofing.** A `role` column generalises to more roles (`courier`, `support`) without schema change. A separate `admins` table does not.
- **Auditability.** Promotion to admin is logged via a Postgres trigger that writes to a `profile_role_history` table (FR-ADM-U-002, P2 in v1.0).

---

## How to add a new ADR

Append below this line. Use the same format. Do not edit existing ADRs; if one is reversed, mark it **Superseded by ADR-NNN** and add a new ADR that supersedes it.

