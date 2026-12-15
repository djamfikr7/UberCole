---
tags: [concept, geography, algeria, wilaya, commune, address, delivery]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Wilaya / Commune

Algerian administrative geography, and the reason [[Ubar]]'s address model looks the way it does. The mobile app asks for a wilaya + commune pair before it asks for a street, because delivery pricing and ETA depend on it.

See also: [[Cash on Delivery in Algeria]] (delivery is the final leg), [[SPECIFICATION]] §6 (data model for `wilayas`, `communes`, `addresses`), [[Bilingual UI]] (bilingual place names).

## What a wilaya is

A **wilaya** (ولاية) is an Algerian administrative province. There are **58 wilayas** as of the post-2019 split (the count rose from 48). Each wilaya has:

- A numeric code `01`–`58` (e.g. `16` = Alger, `31` = Oran, `09` = Blida).
- An official name in Arabic and French (e.g. Alger / الجزائر, Oran / وهران).
- A chef-lieu (capital commune).
- Multiple daïras (districts), each containing multiple communes.

For Ubar purposes, the wilaya is the **first** field in the address. It determines the broad delivery zone.

## What a commune is

A **commune** (بلدية / commune) is the smallest administrative subdivision — a city, town, or village. There are roughly **1,541 communes** in Algeria (post-2019). Each commune belongs to exactly one wilaya.

For Ubar purposes, the commune is the **second** field. It is the unit at which delivery fee is calculated (FR-CHK-003) and the unit the courier navigates to. A wilaya with 30+ communes can have very different delivery realities between the chef-lieu and a remote commune in the south of the wilaya.

## Why Ubar needs both

The original Yumya tutorial ([[youtube-tutorial-yumya]]) used free-form shipping addresses (street, building, notes). Ubar replaces that with a structured address because:

1. **Delivery fee is address-aware.** Different communes have different courier rates. Rather than charge a flat fee, Ubar looks up `(wilaya_id, commune_id)` in the `communes` table (`communes.delivery_fee_dzd`). The lookup happens server-side in the `compute_delivery_fee` Edge Function so the client cannot tamper with it.
2. **ETA depends on commune.** Even within one wilaya, an inner-city commune delivers same-day; a remote commune takes 2–3 days. The commune is the operational unit the courier plans around. (FRs in v1.1; v1 displays a fixed ETA per commune.)
3. **Validation.** Constraining to the 58 × ~1,541 grid eliminates misspellings ("Algeirs", "Orann"), missing fields, and ambiguous addresses. The mobile UI is a wilaya picker → commune picker → free-form street, not a single free-form textarea.
4. **Bilingual place names.** Every wilaya and every commune row has `name_fr` and `name_ar` ([[Bilingual UI]]). French and Arabic users see the official name in their language.

## The data model

Two seeded tables ([[SPECIFICATION]] §6):

```text
wilayas
  id            uuid pk
  code          text  unique   -- "01".."58"
  name_fr       text  not null -- "Alger"
  name_ar       text  not null -- "الجزائر"

communes
  id            uuid pk
  wilaya_id     uuid fk -> wilayas(id)
  name_fr       text  not null -- "Kouba"
  name_ar       text  not null -- "القبة"
  delivery_fee_dzd integer not null -- lookup target
```

The cascade in the mobile UI is a wilaya picker (`<Picker>`) that, on change, queries `communes where wilaya_id = X`. The mobile keeps `wilayas` + `communes` in TanStack Query with a long stale time (they change yearly, not hourly).

## Sourcing the data

Open question OQ-06 in [[SPECIFICATION]] tracks which dataset to seed from. Candidates:

- **ONS** (Office National des Statistiques, Algeria) — official source.
- **OPGG** — open-data mirrors.
- **GitHub lists** — community-maintained JSON/CSV (faster to ingest, may be stale after the 2019 split).

v1.0 will accept a single vetted source and seed it via `supabase/seed.sql`. Updating later is a migration + reseed, not a schema change.

## Delivery fee policy

Each commune has its own `delivery_fee_dzd`. Three policies are possible:

1. **Per-commune fixed fee** (current spec) — simple, transparent, but operationally rigid.
2. **Zone-based** — group communes into 3–4 zones; each zone has a fee. Smoother for cross-commune negotiations.
3. **Distance- or weight-based** — most realistic, but requires geocoding.

OQ-06 defers the final choice. v1.0 ships with (1).

## Address cascade in the UI

```mermaid
flowchart LR
  A[Wilaya picker<br/>58 options] --> B[Commune picker<br/>~30 options per wilaya]
  B --> C[Street<br/>free text]
  C --> D[Building / floor<br/>free text]
  D --> E[Notes<br/>free text, optional]
  E --> F[Phone<br/>+213 validation]
```

Every step is bilingual; the place-name pickers show the name in the user's selected locale (FR-AR-N-08 in [[SPECIFICATION]]).

## Related

- [[Ubar]] — what the address model serves.
- [[Bilingual UI]] — how place names render.
- [[Cash on Delivery in Algeria]] — the courier who actually delivers to the commune.
- [[SPECIFICATION]] §6 (data model), §4.7 (address book FRs), OQ-06 (open question).
