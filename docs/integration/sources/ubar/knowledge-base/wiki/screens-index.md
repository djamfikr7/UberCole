---
tags: [synthesis, screens, ui, navigation, mobile, admin]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Screens Index

Catalog of every screen in [[Ubar]] v1.0: the **9 mobile screens** and the **6 admin screens** that make up the customer + admin product surfaces. Each row links to the FRs it implements (via [[Requirements Traceability]]) and to the long-form description that will live in `docs/SCREENS.md` (placeholder until that document is written).

See also: [[Ubar]] §1.4 (surfaces), [[Architecture Overview]], [[Bilingual UI]] (every screen is bilingual), [[SPECIFICATION]] §4 (FRs).

## How to read the table

- **#** — screen number, used in `docs/SCREENS.md`.
- **File** — provisional path under the mobile or admin app; will be confirmed when each screen is scaffolded.
- **Route** — Expo Router (`mobile/app/...`) or react-router-dom (`admin/src/pages/...`).
- **Purpose** — one-line summary.
- **FRs** — requirement IDs from [[SPECIFICATION]] §4.

## Mobile screens (9)

| # | Screen | File | Route | Purpose | FRs |
|---|---|---|---|---|---|
| M-01 | Signup | `mobile/app/(auth)/signup.tsx` | `/signup` | Email + password signup; trigger creates `profiles` row with `role='customer'`. | FR-AUTH-001 |
| M-02 | Login | `mobile/app/(auth)/login.tsx` | `/login` | Email + password login; session to AsyncStorage; role read from `profiles`. | FR-AUTH-002, FR-AUTH-005 |
| M-03 | Home (catalog) | `mobile/app/(tabs)/index.tsx` | `/(tabs)` | Paginated product grid; horizontal category chips; "Rupture" badge for OOS; Realtime updates. | FR-CAT-001, FR-CAT-003, FR-CAT-005, FR-CAT-006, FR-CAT-007 |
| M-04 | Product detail | `mobile/app/product/[id].tsx` | `/product/:id` | Image carousel, description (fr/ar), price, stock badge, Add to cart CTA. | FR-CAT-002, FR-CAT-006, FR-CAT-007 |
| M-05 | Search | `mobile/app/(tabs)/search.tsx` | `/(tabs)/search` | Full-text search by name + description (case-insensitive). | FR-CAT-004 |
| M-06 | Cart | `mobile/app/(tabs)/cart.tsx` | `/(tabs)/cart` | List cart items, qty +/-, line totals, grand total in DZD; empty state with CTA back to catalog. | FR-CART-001, FR-CART-002, FR-CART-003, FR-CART-004, FR-CART-005, FR-CART-006 |
| M-07 | Checkout | `mobile/app/checkout/index.tsx` (+ `address.tsx`, `review.tsx`, `confirm.tsx`) | `/checkout/...` | Address selection / create → order summary → COD-only confirm → place order. | FR-CHK-001, FR-CHK-002, FR-CHK-003, FR-CHK-004, FR-CHK-005, FR-CHK-006 |
| M-08 | Orders | `mobile/app/orders/index.tsx` (+ `[id].tsx`) | `/orders`, `/orders/:id` | Order history list + order detail with status timeline and (pending-only) cancel button. | FR-ORD-001, FR-ORD-002, FR-ORD-003, FR-ORD-004 |
| M-09 | Profile | `mobile/app/(tabs)/profile.tsx` (+ `edit.tsx`, `addresses/...`) | `/(tabs)/profile`, `/profile/edit`, `/addresses/...` | View + edit profile, language toggle (fr/ar), address book CRUD, logout. | FR-PROF-001, FR-PROF-002, FR-PROF-003, FR-PROF-004, FR-ADDR-001, FR-ADDR-002, FR-ADDR-003, FR-ADDR-004 |

## Admin screens (6)

| # | Screen | File | Route | Purpose | FRs |
|---|---|---|---|---|---|
| A-01 | Login | `admin/src/pages/login.tsx` | `/login` | Admin email + password login; route guard requires `role='admin'`. | FR-AUTH-006 |
| A-02 | Dashboard | `admin/src/pages/dashboard.tsx` | `/` (post-login) | KPIs: total products, orders today, COD collected, low stock; chart of orders by day. | (Synthesis of FR-ADM-P-001, FR-ADM-O-001) |
| A-03 | Products | `admin/src/pages/products/index.tsx` (+ `new.tsx`, `[id]/edit.tsx`, `[id]/index.tsx`) | `/products/...` | List, create, edit, delete/deactivate products; image upload (1–5); category CRUD (sub-page). | FR-ADM-P-001, FR-ADM-P-002, FR-ADM-P-003, FR-ADM-P-004, FR-ADM-P-005, FR-ADM-P-006 |
| A-04 | Orders | `admin/src/pages/orders/index.tsx` (+ `[id].tsx`) | `/orders`, `/orders/:id` | Real-time order queue, filterable by status; order detail with status transitions, cancel, mark delivered + COD amount. | FR-ADM-O-001, FR-ADM-O-002, FR-ADM-O-003, FR-ADM-O-004, FR-ADM-O-005, FR-ADM-O-006 |
| A-05 | Users | `admin/src/pages/users/index.tsx` (+ `[id].tsx`) | `/users`, `/users/:id` | List users (search by email/name); promote to admin (P2); deactivate (P2). | FR-ADM-U-001, FR-ADM-U-002, FR-ADM-U-003 |
| A-06 | Categories | `admin/src/pages/categories/index.tsx` (+ `[id].tsx`) | `/categories/...` | CRUD categories (name_fr, name_ar, slug, sort_order). | FR-ADM-P-006 |

(Total: 15 screens — 9 mobile + 6 admin.)

## Screen-level notes

- **Bilingual by default.** Every screen renders from `locales/{fr,ar}.json` and respects RTL when the user picks Arabic. See [[Bilingual UI]].
- **Empty states are first-class.** Every list screen (M-03, M-05, M-06, M-08, A-03, A-04, A-05, A-06) has a documented empty state with a primary CTA.
- **Loading and error states are first-class.** Catalog screens show skeletons on first load and a retry banner on error.
- **Auth-gated screens** redirect unauthenticated users to login. Admin-gated screens (every admin screen) redirect non-admin users to `/login` with a toast.
- **Realtime touches:** M-03, M-08 (own orders), A-04 (all orders). See [[SPECIFICATION]] §8.3.

## Long-form per-screen descriptions

The detailed description of every screen (purpose, layout, states, FR coverage, accessibility, error handling) is being written in `docs/SCREENS.md` (not yet present in this revision). When that document is published, this index will link directly into it; until then, the FRs in [[Requirements Traceability]] and the wireframes in `images/` are the deeper reference.

## Related

- [[Ubar]] — the product these screens implement.
- [[Requirements Traceability]] — FR ↔ file mapping that backs every row above.
- [[Architecture Overview]] — components referenced by each screen.
- [[Bilingual UI]] — locale and RTL behaviour on every screen.
- [[SPECIFICATION]] §4 (FRs), §1.4 (surfaces).
