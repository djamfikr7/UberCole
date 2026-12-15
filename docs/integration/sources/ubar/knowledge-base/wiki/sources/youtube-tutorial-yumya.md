---
tags: [source, youtube, tutorial, inspiration, supabase, react-native, stripe]
sources: []
created: 2026-06-21
updated: 2026-06-21
---

# YouTube Tutorial — Yumya e-commerce build (Omashala Dev)

Raw source: [[Omashala Dev]] video on YouTube.
Video id: `Y4iiYie0ajM`
Title: **Building an e-commerce app (Yumya) — Supabase + React Native + Admin Dashboard**
Channel: Omashala Dev
Local artifact: `.transcripts/Y4iiYie0ajM.txt` (plain transcript) and `.transcripts/Y4iiYie0ajM.srt` (timed captions).

## Why this source matters

This tutorial is the **architectural inspiration** for [[Ubar]]. The video walks through building a complete e-commerce system end-to-end — customer app plus admin dashboard plus backend — and articulates the "**one brain, two apps**" model that Ubar adopts almost verbatim: a single Supabase Postgres database with realtime channels, consumed by a React Native mobile client and a React web admin.

Ubar takes this proven shape and re-skins it for the Algerian market, replacing the bits that do not transfer.

## Key claims from the tutorial

The video establishes the following as the core of the Yumya build:

1. **Scope** — full e-commerce system: customer mobile app + admin web dashboard + a shared backend that holds products, users, orders, and delivery updates.
2. **Stack** — React Native + Expo for the customer app, React (web) for the admin dashboard, Supabase (Postgres + Auth + Storage + Realtime + Edge Functions) as the single backend.
3. **Role-based auth** — Supabase Auth with a role distinction between regular users and admins; admins get access to the web dashboard, customers get the mobile app.
4. **Product CRUD** — admins can add, edit, delete products and upload images; products and categories are persisted in Postgres with images in Supabase Storage.
5. **Cart + checkout** — persistent server-side cart; checkout flow places an order in the database.
6. **Stripe payments** — Stripe is wired into checkout using Stripe's test card `4242 4242 4242 4242`; payment confirmation is the gating step before the order is marked confirmed.
7. **Real-time updates** — orders inserted by the mobile app appear in the admin dashboard in real time via Supabase Realtime; status updates from the admin reflect in the mobile app without manual refresh.

The video also frames the architecture explicitly: Supabase is the "brain / control warehouse"; the mobile app and admin dashboard are two clients talking to the same live system; one writes data, the other reads it, both stay in sync.

## How Ubar ADAPTS this

Ubar is not a clone of Yumya. The architecture transfers cleanly; the commerce primitives transfer with modification; the payment primitives are replaced.

| Yumya (tutorial) | Ubar (adaptation) | Rationale |
|---|---|---|
| Stripe online card payment | **Cash on Delivery only** (Paiement à la livraison) | See [[Cash on Delivery in Algeria]]. Card penetration (CIB / EDAHABIA) is low; COD is the default in DZ. |
| USD prices | **DZD prices** (`price_dzd`, displayed `1 200 DA`) | Single currency, Algerian Dinar; see [[Bilingual UI]]. |
| Single-locale strings | **French + Arabic, RTL-aware** | Algerian users are bilingual; Arabic requires RTL layout. See [[Bilingual UI]]. |
| Free-form shipping address | **Wilaya (58) + commune (~1500) lookup** | Address-aware delivery fees and realistic delivery ETAs. See [[Wilaya-Commune]]. |
| Single role distinction | **`role` enum (`customer` / `admin`) on `profiles`** with RLS helper `is_admin()` | See [[Row Level Security]] and ADR-006. |
| "Yumya" brand | **Ubar** (working name) | Brand pending confirmation; see [[Ubar]]. |
| Stripe webhook for confirmation | **Edge Function `transition_order_status`** with state-machine guards | Server-side enforcement of [[Order State Machine]]. |

## What we are NOT taking from the tutorial

- The specific React Native component composition (we will use Expo Router file-based routing; the tutorial used a different navigation pattern).
- The exact data-model column names. Ubar uses a richer schema — wilayas/communes, address book, order status history, COD fields (`cod_amount`, `cod_collected_at`) — none of which the tutorial needed.
- The Stripe SDK and any card-capture UI.

## Reliability notes

- The video is a **build tutorial**, not a written spec. Specific business claims (e.g. "you can sell anything") are aspirational, not contractual.
- The "vibe coding" framing in the video (AI writes most code) is a workflow preference, not an architecture commitment. Ubar treats AI assistance as one tool among many.
- The test card `4242…` is shown for Stripe demo purposes and is **not** relevant to Ubar (no card payments).

## Related

- [[Ubar]] — the project this inspires.
- [[Supabase]] — the backend choice the tutorial crystallised.
- [[Omashala Dev]] — author of the tutorial.
- [[Architecture Overview]] — how this maps onto Ubar.
- [[Tech Stack]] — full list of technologies.

## Raw source paths

- `/media/fi/NewVolume10/project01/Ubar/.transcripts/Y4iiYie0ajM.txt` — full transcript used to extract the claims above.
- `/media/fi/NewVolume10/project01/Ubar/.transcripts/Y4iiYie0ajM.srt` — timed captions.
