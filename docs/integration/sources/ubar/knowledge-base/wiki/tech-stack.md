---
tags: [synthesis, tech-stack, dependencies, react-native, expo, react, vite, supabase]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Tech Stack

Full inventory of the technologies used by [[Ubar]] v1.0, grouped by layer. Each tool gets a one-line justification and links to the concept/decision page that motivated the choice.

See also: [[Architecture Overview]], [[Decisions]], [[Free Tier Architecture]], [[Bilingual UI]], [[Row Level Security]].

## Mobile (customer app)

| Tool | Why |
|---|---|
| **React Native** | Single TypeScript codebase ships to iOS and Android; aligns with web team skills. (ADR-003.) |
| **Expo SDK 51+** | Managed workflow, OTA updates, EAS Build for CI, no native Xcode/Android Studio required day-to-day. |
| **Expo Router** | File-based routing in `app/`; pairs cleanly with Nativewind and the Expo runtime. |
| **TypeScript** | Type safety across the supabase-js client and TanStack Query; the team's default. |
| **Nativewind (Tailwind for RN)** | Logical-property classes (`ms-2`, `ps-4`) flip cleanly for Arabic RTL. (ADR-005.) |
| **TanStack Query (React Query)** | Server-state caching, mutations, invalidation, optimistic updates — for both mobile and admin. (ADR-004.) |
| **i18next + react-i18next** | Mature i18n with namespace splitting, JSON resource files; supports our fr/ar locales. (See [[Bilingual UI]].) |
| **Zod** | Runtime validation for forms and Supabase responses; same schemas reused in Edge Functions. |
| **React Hook Form** | Performant form state for address book, profile, login. |
| **expo-secure-store / AsyncStorage** | Session token and locale preference persistence. |
| **expo-image** | Better image component than RN core; placeholder + cache + progressive. |
| **react-native-reanimated** | Smooth transitions for cart, status changes. |
| **Sentry (`@sentry/react-native`)** | Mobile error monitoring, free tier. (See [[Free Tier Architecture]].) |

## Admin web app

| Tool | Why |
|---|---|
| **React 18** | Component model the team already knows. |
| **Vite** | Sub-second dev server, instant HMR; aligns with the no-friction mobile dev loop. |
| **TypeScript** | Same types as the mobile app via shared `packages/shared-types/`. |
| **TanStack Query** | Shared patterns with mobile. (ADR-004.) |
| **shadcn/ui + Radix** | Accessible primitives + Tailwind styling; ships unstyled components we own. |
| **Tailwind CSS** | Same authoring model as Nativewind; mobile and admin share design tokens. |
| **react-router-dom** | Routing for `/login`, `/dashboard`, `/products`, `/orders`, `/users`. |
| **react-hook-form + Zod** | Same forms stack as mobile; admin forms are larger so the investment pays off. |
| **i18next + react-i18next** | Same locale files as mobile, loaded from `admin/src/i18n/`. |
| **Supabase JS (`@supabase/supabase-js`)** | Typed client to Auth, PostgREST, Realtime, Storage, Edge Functions. |
| **Recharts** | Lightweight charts for the dashboard (monthly sales, orders by status). |
| **Vercel / Netlify** | Free-tier hosting of the built static bundle. (See [[Free Tier Architecture]].) |
| **Sentry (`@sentry/react`)** | Web error monitoring. |

## Backend (Supabase platform)

| Tool | Why |
|---|---|
| **Postgres 15** | The single source of truth. (See [[Supabase]].) |
| **Row-Level Security** | Per-table policies; the only access-control layer. (See [[Row Level Security]].) |
| **Supabase Auth (GoTrue)** | Email + password + JWT; bcrypt-hashed credentials; built-in password reset. |
| **PostgREST** | Auto-generated typed REST over Postgres; both clients consume it directly. |
| **Supabase Storage** | S3-compatible buckets for `product-images` (public read, admin write) and `avatars` (v1.1). |
| **Supabase Realtime** | WebSocket channels over `postgres_changes`; powers G-01 and FR-ADM-O-001. |
| **Supabase Edge Functions (Deno)** | Server-only orchestration: `place_order`, `transition_order_status`, `compute_delivery_fee`. (See [[Order State Machine]].) |
| **`pgcrypto`** | UUID generation. |
| **Custom SQL functions** | `is_admin()` helper, `compute_delivery_fee(wilaya_id, commune_id)`. |
| **Supabase CLI** | Local dev (`supabase start`), migrations, Edge Function deploys. |
| **Migration tests (pgTAP)** | Verify RLS policies reject cross-tenant reads. |

## Shared

| Tool | Why |
|---|---|
| **TypeScript** | One language across mobile, admin, Edge Functions. |
| **Zod** | Schemas are the source of truth; typed in TS, re-used in Edge Functions. |
| **`@supabase/supabase-js`** | Shared client library; same typed surface in mobile, admin, and Edge Functions. |
| **Git + GitHub** | Source control. `main` is protected; feature branches per ADR/screen. |
| **GitHub Actions** | CI for mobile EAS builds, admin Vercel/Netlify deploys, pgTAP migration tests. |
| **ESLint + Prettier** | Lint and format; shared config in `packages/eslint-config/`. |

## Operations & monitoring

| Tool | Why |
|---|---|
| **Sentry** | Free tier covers v1.0 error volume. |
| **Supabase dashboard** | DB inspection, Auth user admin, Storage browser, Realtime inspector, Edge Function logs. |
| **Vercel / Netlify dashboard** | Admin web deploy previews + production logs. |
| **Expo dashboard** | EAS builds + OTA update distribution. |

## Intentionally NOT used (v1.0)

- **Stripe / payment gateway** — replaced by [[Cash on Delivery in Algeria]].
- **Node/Express backend** — replaced by [[Supabase]] + Edge Functions (ADR-001).
- **Redux Toolkit Query / SWR** — TanStack Query is the single server-state layer (ADR-004).
- **Tamagui / Restyle** — Nativewind is the single mobile styling layer (ADR-005).
- **Flutter** — React Native for team-skill reasons (ADR-003).
- **Firebase** — Supabase was chosen for Postgres + RLS (ADR-001).
- **Cloudinary / Imgix** — Supabase Storage handles images directly at v1.0 scale.
- **Sentry paid features** — errors-only in v1.0.
- **Push notifications** — Expo Push is v1.1 (OQ-03).

## Layered summary

```text
+---------------------------------------------------------------+
|  Mobile app       React Native + Expo + Expo Router + TS      |
|  Admin web app    React + Vite + TS                           |
+---------------------------------------------------------------+
|  Shared           TanStack Query · i18next · Zod · supabase-js |
+---------------------------------------------------------------+
|  Backend          Supabase: Postgres + Auth + Storage +       |
|                   Realtime + Edge Functions (Deno)            |
+---------------------------------------------------------------+
|  Free-tier hosting  Expo EAS · Vercel/Netlify · Sentry        |
+---------------------------------------------------------------+
```

## Related

- [[Architecture Overview]] — the diagram this stack powers.
- [[Decisions]] — ADRs that chose each piece.
- [[Free Tier Architecture]] — what each tier costs.
- [[Bilingual UI]] — i18next + Nativewind details.
- [[SPECIFICATION]] §1.4 (surfaces), §2 (goals).
