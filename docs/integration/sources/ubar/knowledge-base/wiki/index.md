# Wiki Index

Master catalog of every wiki page for the Ubar delivery app project (Algeria, COD).

## Project state (2026-06-21, v1.0 final)

**185 files, 107 TypeScript files**, all brace-balanced. Every P0 functional requirement is implemented; the only remaining items are deferred to v1.1 (see log).

| Layer | Files | Key paths |
|---|---|---|
| Backend | 15 | `supabase/migrations/0001_init_schema.sql` + Edge Functions in `supabase/functions/*` |
| Mobile | 47 | `mobile/app/`, `mobile/src/{components,hooks,lib,store,data,theme}`, `mobile/locales/{fr,ar}.json` |
| Admin | 52 | `admin/src/{pages,components,hooks,lib}`, `admin/src/components/ui/*` (14 primitives) |
| Docs | 3 | `docs/SPECIFICATION.md`, `docs/ARCHITECTURE.md`, `docs/SCREENS.md` |
| Images | 15 SVG | `images/*.svg` |
| Knowledge base | 14 wiki pages | `knowledge-base/wiki/...` |
| Root | README + package.json | `/` |

## How to use this wiki

1. New to the project? Read in this order:
   - [[Architecture Overview]] — the "one brain, two apps" model
   - [[Tech Stack]] — every tool and why
   - [[Synthesis|Decisions]] — the ADRs (locked)
   - [[Cash on Delivery in Algeria]] — why COD is the only payment method
2. Working on a screen? Check [[Screens Index]] → it links to `docs/SCREENS.md` and the SVG mockups in `images/`.
3. Implementing a requirement? Check [[Requirements Traceability]] — every FR/NFR is mapped to its implementing file with a status icon.
4. Stuck on a concept? Each concept page has a worked example and links to the SQL/RLS/TypeScript that realizes it.

## Sources

- [[YouTube Tutorial — Yumya e-commerce build]] — architecture inspiration. Stripe replaced by COD.

## Entities

- [[Ubar]] — the app itself: mission, surfaces, target users, goals/non-goals
- [[Supabase]] — why we chose it, free-tier limits relevant to us
- [[Omashala Dev]] — the YouTube creator whose tutorial seeded the architecture

## Concepts

- [[Cash on Delivery in Algeria]] — why COD is the default, no PCI surface
- [[Wilaya and Commune]] — Algerian admin geography and how we use it
- [[Row-Level Security]] — `is_admin()` helper and per-table policies
- [[Order State Machine]] — 5 states, transitions, who can do what
- [[Bilingual UI]] — i18next + Nativewind + RTL + `fr-DZ` formatting
- [[Free-Tier Architecture]] — limits vs expected usage

## Synthesis

- [[Architecture Overview]] — high-level diagram + "what lives where"
- [[Tech Stack]] — full inventory by layer
- [[Synthesis|Decisions]] — 6 ADRs (Supabase, COD-only, RN/Expo, TanStack Query, Nativewind, role on profiles)
- [[Requirements Traceability]] — every FR/NFR → implementing file, with status
- [[Screens Index]] — 15 screens → file, route, FR coverage
