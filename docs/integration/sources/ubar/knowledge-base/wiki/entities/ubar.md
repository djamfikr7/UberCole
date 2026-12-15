---
tags: [entity, product, app, mobile, admin, algeria]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Ubar

> **Working name** — final brand pending confirmation.

Ubar is a COD-first (Cash on Delivery / *Paiement à la livraison*) delivery-oriented e-commerce application built specifically for the Algerian market. It connects local customers to nearby shops, with a wilaya/commune-aware delivery model and a lightweight admin dashboard for shop owners.

See also: [[Cash on Delivery in Algeria]], [[Wilaya-Commune]], [[Architecture Overview]].

## Mission

Make it possible for an Algerian shopper to discover local shops, browse a curated catalog, place an order in their own commune, and pay cash at the door — without needing a bank card, an international payment app, or a working knowledge of English.

## Target users

Ubar serves three segments defined in [[SPECIFICATION]] §1.2:

| Segment | Surface | Primary need |
|---|---|---|
| Algerian consumers (e.g. **Chahinez**, Wilaya 16) | [[Screens Index]] — Mobile | A trustworthy way to shop online without a card, in French or Arabic, with delivery to her commune. |
| Shop owners / admins (e.g. **Karim**, Wilaya 31) | [[Screens Index]] — Admin Web | A real-time catalog, order, and inventory tool accessible from any browser. |
| Delivery couriers (read-only, v1) | Shared SMS / link (v1) | Receive order details; future dedicated app (post-v1). |

Persona definitions live in the [[SPECIFICATION]] (§3). Chahinez and Karim are the primary personas whose jobs-to-be-done shape every screen.

## Product surfaces

Ubar is **one product with two clients** (the "one brain, two apps" model from [[youtube-tutorial-yumya]]).

| Surface | Stack | Audience |
|---|---|---|
| **Mobile app** | React Native + Expo + Expo Router | Customers |
| **Admin web app** | React + Vite + TypeScript | Shop owners / staff |
| **Backend** | Supabase (Postgres + Auth + Storage + Realtime + Edge Functions) | Shared by both |

The backend is shared so that:
- A product added in the admin web app appears in the mobile app within 2 seconds (Realtime, see [[SPECIFICATION]] G-01).
- An order placed in the mobile app appears in the admin queue in real time.
- The same database, RLS policies, and storage buckets back both clients.

## Goals (v1.0)

Drawn from [[SPECIFICATION]] §2.1:

- **G-01** Realtime catalog (mobile < 2 s lag from admin publish).
- **G-02** 100% of v1 orders are COD — no card capture anywhere.
- **G-03** Wilaya/commune-aware delivery fees.
- **G-04** Full bilingual UI (French + Arabic) with RTL for Arabic.
- **G-05** Role-based access via Supabase Auth + RLS.
- **G-06** End-to-end order lifecycle ([[Order State Machine]]).
- **G-07** Entire stack runs on free tiers (see [[Free Tier Architecture]]).

## Non-goals (v1.0)

Card payments, international shipping, multi-currency, vendor self-onboarding, native courier app, loyalty/coupons, push notifications (in-app banners only). Full list in [[SPECIFICATION]] §2.2 and §9.

## Why this app exists

Three structural reasons ([[SPECIFICATION]] §1.3):

1. **Low card penetration** — CIB / EDAHABIA adoption is concentrated in salaried urban users. The majority of consumers are unbanked/underbanked.
2. **Geographic fragmentation** — delivery is wilaya/commune-bound; national aggregators don't cover the long tail of communes.
3. **Trust deficit** — consumers want local-language support, +213 phone identity, DZD display, and a familiar COD checkout.

Ubar is the smallest product that credibly addresses all three.

## Adaptation lineage

Ubar is **adapted from** the Yumya build in [[youtube-tutorial-yumya]]. The "one brain, two apps" model is preserved; Stripe is replaced with COD; English/USD is replaced with French+Arabic/DZD; free-form shipping is replaced with wilaya/commune lookup.

## Open questions

See [[SPECIFICATION]] §10 for the seven open questions tracked against the build (courier integration, SMS provider, push notifications, return flow, fiscal invoice, wilaya data source, image moderation).

## Related

- [[Architecture Overview]] — how the surfaces fit together.
- [[Tech Stack]] — the tools behind each surface.
- [[Requirements Traceability]] — FRs → components → files.
- [[Screens Index]] — every screen in both apps.
- [[Decisions]] — ADRs that shaped this product.
- [[SPECIFICATION]] — the source of truth for goals, requirements, and personas.
