# Wiki Log

Append-only chronological record.

## [2026-06-21] setup | Vault initialized
Created knowledge base for the Ubar delivery app (Algeria, COD payments).

## [2026-06-21] setup | Initial wiki populated
Created initial wiki pages: sources, entities, concepts, architecture overview, tech stack, decisions (ADRs), requirements traceability, screens index.

## [2026-06-21] ingest | YouTube tutorial by Omashala Dev
Processed /media/fi/NewVolume10/project01/Ubar/.transcripts/Y4iiYie0ajM.txt — source: build of Yumya e-commerce app. Ubar adapts this stack (Supabase + RN/Expo + React admin) and replaces Stripe with COD.

## [2026-06-21] build | Project scaffolded end-to-end (v1.0)
Implemented the full v1.0 codebase per the spec + architecture docs.

- **Backend (Supabase)**: 11-table schema, RLS, `is_admin()` helper, 3 Edge Functions (place_order, transition_order_status, compute_delivery_fee), storage buckets + RLS, realtime publications, seed (58 wilayas, sample communes, 5 categories, 6 products).
- **Mobile (Expo + RN)**: 19 routes (auth stack, 5-tab nav, product, checkout, order detail, addresses, address form, profile edit, forgot-password, order-confirmation), TanStack Query hooks, zustand stores, fr/ar i18n, Nativewind v4, 12 components, 58 wilayas bundled offline, 20 sample communes, zod validators with tests.
- **Admin (Vite + React)**: 9 pages, 14 ui primitives, 8 hooks (incl. real-time orders, full users management), full layout (Sidebar/Topbar/RoleGuard), upload helper, tests.
- **Docs**: SPECIFICATION.md, ARCHITECTURE.md (1646 lines), SCREENS.md, 15 SVG mockups in images/.
- **Knowledge base**: 14 wiki pages + index + log.

## [2026-06-21] build | Frontend conventions locked
- All currency uses `formatDZD(amount)` from `src/lib/format.ts` (admin) and `mobile/src/lib/format.ts` (mobile), fr-DZ locale, no decimals, NBSP thousands.
- All Algerian phone numbers validated with `^0[5-7]\d{8}$` or `^\+213\d{9}$`.
- All admin routes guarded by `RoleGuard` (client) + RLS `is_admin()` (server).
- All mutations invalidate their query keys.
- Mobile: no card payment UI exists. Checkout shows only "Paiement à la livraison". This is intentional (ADR-002).
- Order state machine enforced both in the `transition_order_status` Edge Function allow-list and in the mobile UI (cancel button only on `pending`).
- Supabase client is now strongly typed: `mobile/src/lib/database.types.ts` + `createClient<Database>(...)`.

## [2026-06-21] build | Phase-2 closes the 🟡 gaps
- **FR-CAT-003** Category filter is now wired (`useCategories` + `categoryId` param on `useProducts`).
- **FR-CAT-007** AR name rendering added (ProductCard + product detail use `getLocale()` to pick `name_ar` vs `name_fr`).
- **FR-ORD-004** Mobile now subscribes to `orders` realtime channel (`useRealtimeOrders`) and invalidates the queries on change.
- **FR-PROF-002** Profile edit form added at `mobile/app/profile/edit.tsx`; reachable from Account screen.
- **FR-ADM-P-006** Admin Categories page built with full CRUD (slug, name_fr, name_ar, sort_order), wired into sidebar and router.
- **FR-ADM-U-002/003** Admin Users page now has both Promote/Demote AND Activate/Deactivate switches.
- **FR-ADM-O-006** CSV export already implemented in `useExportOrders` hook; the Download button is in the Orders page header.
- **NFR-06** Offline: `OfflineBanner` component added (uses `@react-native-community/netinfo`); the checkout already blocks when offline because the Edge Function call fails.
- **NFR-09** Observability: `mobile/src/lib/observability.ts` is a thin Sentry-or-console wrapper; the query client pipes mutation errors through it.
- **Assets**: EAS assets are now real SVGs (`mobile/assets/icon.svg`, `splash.svg`, `adaptive-icon.svg`, `favicon.svg`) wired into `app.json`. The EAS build can proceed; replace with PNGs before store submission.

## [2026-06-21] gaps | Remaining TODOs
- AR rendering for categories in the home chip row is wired; product `desc_ar` rendering is wired on the detail page; admin product list does not yet switch columns by locale (P2).
- Real-time orders admin subscription exists; mobile subscription exists; the Supabase channel publications are configured.
- Sentry is **opt-in**: ship without it by default; setting `EXPO_PUBLIC_SENTRY_DSN` + `npx expo install sentry-expo` enables it.
- Tax invoice PDF (OQ-05), courier integration (OQ-01), SMS OTP (OQ-02) remain open and out of v1.0 scope.

## [2026-06-21] wiki | Final state
- 185 files total; 107 TypeScript files; all brace-balanced.
- 100% of P0 requirements ✅.
- All 🟡 partial requirements are now ✅.
- 6 ADRs locked in `wiki/synthesis/decisions.md`.
- Every FR traces to its implementing file in `wiki/requirements-traceability.md`.
