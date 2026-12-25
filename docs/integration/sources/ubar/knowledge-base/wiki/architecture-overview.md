---
tags: [synthesis, architecture, mermaid, diagram, system-design]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Architecture Overview

[[Ubar]] is built on the **"one brain, two apps"** model demonstrated in [[youtube-tutorial-yumya]]: a single [[Supabase]] backend holds all persistent state and is consumed directly by two clients — a React Native mobile app for customers and a React web admin for shop owners. No custom API server sits between them.

This page is the single diagram-and-narrative overview. Component details live in the linked pages.

See also: [[Tech Stack]], [[Supabase]], [[Ubar]], [[Row Level Security]], [[Order State Machine]], [[Free Tier Architecture]], [[Bilingual UI]], [[Cash on Delivery in Algeria]].

## High-level diagram

```mermaid
flowchart TB
  subgraph Customers["Customers (Chahinez, Kouba)"]
    MA["Mobile app<br/>React Native + Expo + Expo Router<br/>i18n: fr + ar (RTL)"]
  end

  subgraph Admins["Shop admins (Karim, Oran)"]
    AA["Admin web app<br/>React + Vite + TypeScript"]
  end

  subgraph Supabase["Supabase — one brain"]
    DB[("Postgres<br/>profiles, products, orders,<br/>wilayas, communes, …")]
    AUTH["Auth<br/>email + JWT"]
    STORE["Storage<br/>product-images, avatars"]
    RT["Realtime<br/>postgres_changes channels"]
    EF["Edge Functions (Deno)<br/>place_order · transition_order_status · compute_delivery_fee"]
  end

  Courier["Courier<br/>(SMS / link in v1;<br/>native app post-v1)"]

  MA -- "Auth, PostgREST, Realtime,<br/>Storage (read), Edge Function calls" --> Supabase
  AA -- "Auth, PostgREST, Realtime,<br/>Storage (write), Edge Function calls" --> Supabase
  Supabase -- "Realtime push<br/>(order placed, status changed)" --> MA
  Supabase -- "Realtime push<br/>(new order, catalog change)" --> AA
  AA -- "handoff (manual in v1)" --> Courier
  Courier -- "delivery + COD cash" --> Customers
```

## The "one brain, two apps" model

The shape is exactly what the Yumya tutorial built and what we adopted:

- **One database** — Postgres, with [[Row Level Security]] policies on every table.
- **One auth** — Supabase Auth issues JWTs for both surfaces; role is read from `profiles.role` via the `is_admin()` helper.
- **One storage** — Supabase Storage buckets (`product-images`, `avatars`) shared by both clients.
- **One realtime** — `postgres_changes` channels broadcast to whichever clients subscribe (mobile: own orders; admin: all orders).
- **One set of edge functions** — `place_order`, `transition_order_status`, `compute_delivery_fee` are server-only, called from both clients where needed.
- **Two clients** — Mobile (customers) and Admin (shop owners). They never call each other. They never need to.

Concretely:

- A product added in the admin web app is **written** to Postgres, and the mobile home screen sees it via Realtime within 2 seconds (G-01).
- An order placed in the mobile app is **written** by the `place_order` Edge Function, and the admin queue sees it via Realtime.
- An admin transitions `confirmed → out_for_delivery`; the customer's order detail page sees it on next open (Realtime push in v1.1; polling OK in v1, FR-ORD-004).

## Component pages

| Component | Page | Notes |
|---|---|---|
| Mobile app | [[Screens Index]] (mobile section) | React Native + Expo + Expo Router + Nativewind + TanStack Query |
| Admin web app | [[Screens Index]] (admin section) | React + Vite + TypeScript + shadcn/ui + TanStack Query |
| Backend | [[Supabase]] | Postgres, Auth, Storage, Realtime, Edge Functions |
| Backend security | [[Row Level Security]] | Per-table policies + `is_admin()` helper |
| Order lifecycle | [[Order State Machine]] | 5 states, server-enforced transitions |
| Payment model | [[Cash on Delivery in Algeria]] | COD-only; no Stripe, no PCI |
| Address model | [[Wilaya-Commune]] | 58 wilayas × ~1,541 communes, structured address |
| UI layer | [[Bilingual UI]] | fr + ar, RTL, DZD `1 200 DA` |
| Cost ceiling | [[Free Tier Architecture]] | All free tiers; Supabase Pro is a config change |

## Data flow: an order end-to-end

```mermaid
sequenceDiagram
    autonumber
    participant U as Customer (mobile)
    participant M as Mobile app
    participant SB as Supabase
    participant A as Admin (web)
    participant C as Courier

    U->>M: Browse products (Realtime channel)
    M->>SB: SELECT products WHERE is_active
    SB-->>M: products + images
    U->>M: Add to cart
    M->>SB: INSERT cart_items (RLS: own row)
    U->>M: Checkout
    M->>SB: POST /functions/v1/compute_delivery_fee
    SB-->>M: delivery_fee_dzd
    M->>SB: POST /functions/v1/place_order
    SB->>SB: txn: validate, decrement stock, insert orders+items, clear cart
    SB-->>M: order_id, status=pending
    SB-->>A: Realtime push (new order)
    A->>SB: transition_order_status -> confirmed
    A->>C: Hand off package
    A->>SB: transition_order_status -> out_for_delivery
    SB-->>M: Realtime push (status update)
    C->>U: Deliver + collect DZD cash
    A->>SB: transition_order_status -> delivered (cod_amount)
    SB-->>M: Realtime push (delivered)
```

Every numbered arrow corresponds to a documented API surface in [[SPECIFICATION]] §8.

## Why no custom backend

We considered and rejected a Node/Express API server (see ADR-001 in [[Decisions]]):

- Adds latency, deploy surface, and a place where RLS can be bypassed.
- Doubles the team surface area (frontend + backend) for what is essentially CRUD + 3 orchestration calls.
- Free-tier Supabase covers everything we need at v1.0 scale ([[Free Tier Architecture]]).
- Migration path to a custom backend is open if v1.1 needs heavy business logic that does not belong in Edge Functions.

## Why no third-party payment gateway

See [[Cash on Delivery in Algeria]] and ADR-002. No PCI surface, no payment-processor fees, aligned with the dominant Algerian consumer payment norm.

## What lives where

| Concern | Lives in |
|---|---|
| Auth (signup, login, JWT) | Supabase Auth |
| Authorization (who can read/write what) | Postgres RLS policies + `is_admin()` |
| CRUD on tables | PostgREST (auto-generated) |
| Stock decrement + order creation | Edge Function `place_order` |
| Status transitions + stock restore on cancel | Edge Function `transition_order_status` |
| Delivery fee lookup | Edge Function `compute_delivery_fee` |
| Catalog / orders live updates | Supabase Realtime channels |
| Image storage | Supabase Storage (`product-images`) |
| Mobile UI | React Native + Expo + Expo Router + Nativewind |
| Admin UI | React + Vite + TypeScript |
| Server state in clients | TanStack Query |
| Bilingual strings | i18next + JSON in `locales/` |
| Error monitoring | Sentry (free tier) |
| Hosting of admin web | Vercel or Netlify (free tier) |
| Mobile build / OTA | Expo EAS (free tier) |

## See also

- [[Tech Stack]] — every tool with one-line justification.
- [[Ubar]] — the product this architecture serves.
- [[Decisions]] — ADRs that shaped this shape.
- [[Requirements Traceability]] — every FR mapped to a component and file.
- [[Screens Index]] — every screen in both apps.
- [[SPECIFICATION]] §6 (data model), §7 (state machine), §8 (API surface).
