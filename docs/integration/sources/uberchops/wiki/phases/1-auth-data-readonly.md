# Phase 1 — Auth + data model + read-only screens

> **Goal:** sign up as 3 roles (customer / vendor / rider); admin approves a
> restaurant; customer sees the restaurant list and detail. No ordering yet.
> **Status: ✅ done** (2026-06-21).

## What shipped

| Endpoint | Status |
|---|---|
| `POST /auth/signup` | ✅ (JSON Schema validated) |
| `POST /auth/login` | ✅ (bcryptjs) |
| `POST /auth/refresh` | ✅ (jti-keyed, rotated) |
| `POST /auth/logout` | ✅ (with or without body) |
| `GET /auth/me` | ✅ (JWT-guarded) |
| `PATCH /users/me/address` | ✅ (customer-only) |
| `GET /restaurants` | ✅ (distance sort, ?lat&lng, ?q) |
| `GET /restaurants/:id` | ✅ (+ menu) |
| `GET /restaurants/:id/dishes` | ✅ |
| `GET /admin/restaurants` | ✅ (admin-only, includes email + createdAt) |

| Screen | Status |
|---|---|
| [[../screens/customer/01-login]] | ✅ |
| [[../screens/customer/02-signup-role]] | ✅ |
| [[../screens/customer/03-signup-form]] | ✅ |
| [[../screens/customer/04-address-capture]] | ✅ (text-only, no map yet) |
| [[../screens/customer/05-home]] | ✅ (read-only, distance-aware) |
| [[../screens/customer/06-restaurant-detail]] | ✅ (read-only menu) |
| [[../screens/vendor/02-create-restaurant]] | deferred to Phase 3 |
| [[../screens/admin/01-login]] | ✅ |
| [[../screens/admin/03-restaurants]] | ✅ (read-only, filter chips, table) |

## Visual proof (2026-06-21)

| Surface | Artefact | What it shows |
|---|---|---|
| Mobile login | [[../artefacts/phase-1/mobile-01-login.png]] | Dark theme, electric-blue wordmark, mint-green "OK" pill |
| Mobile login (filled) | [[../artefacts/phase-1/mobile-02-login-filled.png]] | Filled form, ready to submit |
| Mobile home | [[../artefacts/phase-1/mobile-04-home.png]] | "Hello, Sarah 👋", location row, 2 restaurant cards with Open pills + distance + hours (real data) |
| Mobile restaurant detail | [[../artefacts/phase-1/mobile-05-restaurant-detail.png]] | Hero placeholder, Open pill, hours, 6 dishes with DZD prices (450 دج, 400 دج, …) |
| Mobile signup-role | [[../artefacts/phase-1/mobile-06-signup-role.png]] | 3 role cards (Customer/Vendor/Rider), Continue button |
| Admin login | [[../artefacts/phase-1/admin-01-login.png]] | Split layout, emoji hero, electric-blue button |
| Admin restaurants (all) | [[../artefacts/phase-1/admin-02-restaurants.png]] | Filter chips, 3-row table with vendor + status pill + hours + date |
| Admin restaurants (pending filter) | [[../artefacts/phase-1/admin-03-restaurants-pending.png]] | 0 results (restaurants seeded as PENDING for the golden-path approval step) |

## Tests

**23/23 vitest pass** (`pnpm --filter @uberchops/api test`):
- 12 auth tests (signup happy path, duplicate email → 409, weak password → 400,
  unknown userType → 400, email lowercasing, login + bad-password → 401,
  refresh rotation + replay rejection, logout with named token, logout-everywhere,
  /auth/me with + without token)
- 10 restaurants tests (list, distance sort, ?q substring, invalid status,
  detail + menu, 404 on unknown id, /admin/restaurants: 401 / 403 / 200)

## Files added in Phase 1

### Backend
- `services/api/prisma/schema.prisma` (full, 8 models + 8 enums)
- `services/api/prisma/seed.ts`
- `services/api/src/lib/jwt.ts`
- `services/api/src/plugins/prisma.ts`
- `services/api/src/plugins/auth.ts`
- `services/api/src/routes/auth.ts`
- `services/api/src/routes/restaurants.ts`
- `services/api/src/routes/users.ts`
- `services/api/src/server.ts` (extended)
- `services/api/tests/auth.test.ts`
- `services/api/tests/restaurants.test.ts`
- `services/api/.env` (added; was just project-root `.env.example`)

### Shared types
- `packages/types/package.json`
- `packages/types/tsconfig.json`
- `packages/types/src/index.ts`
- `apps/mobile/lib/types.ts` (Phase 1 copy — Metro doesn't traverse
  pnpm 10 symlinks for `@uberchops/*` workspace deps; kept in sync
  manually until Phase 4 fixes the resolution)

### Mobile (apps/mobile)
- `lib/api.ts`
- `lib/auth-store.ts`
- `lib/types.ts`
- `components/ui.tsx`
- `app/_layout.tsx`
- `app/index.tsx` (auth gate)
- `app/login.tsx`
- `app/signup-role.tsx`
- `app/signup-form.tsx`
- `app/address.tsx`
- `app/home.tsx`
- `app/restaurant/[id].tsx`
- `app/vendor.tsx`, `app/rider.tsx`, `app/admin.tsx` (placeholders)

### Admin (apps/admin)
- `src/api.ts`
- `src/pages/Login.tsx`
- `src/pages/Restaurants.tsx`
- `src/App.tsx` (rewired to react-router-dom routes)
- `src/main.tsx` (Router moved into App)
- `src/styles.css` (full design system)

### Tooling
- `apps/mobile/package.json` + `app.json`: added `react-native-web`,
  `@expo/metro-runtime`, `@react-native-async-storage/async-storage`,
  `@babel/runtime`.
- `apps/mobile/uc-flow.mjs`: headless screenshot flow for visual tests.

## Parallel-agent split actually used

Phase 1 was implemented by a **single coordinator session** (one agent, no
parallel splits) because the codebase was small enough that the disjoint-files
discipline wasn't worth the merge overhead. Phase 2 may fan out to 2 workers.

## Honest gaps / known bugs

- **`bcrypt` → `bcryptjs`**: the seed used `bcrypt` (native binding), which
  didn't compile on this platform. Swapped to `bcryptjs` (pure JS, identical
  API). No production impact; for higher-throughput Phase 5 we may switch back
  to `bcrypt` (native) on the server.
- **CORS for the Expo Web preview**: had to add `http://localhost:9101` to
  `CORS_ORIGINS` (the Python `http.server` port). Fixed by creating
  `services/api/.env` (the API only loads `dotenv/config` from cwd).
- **`/auth/refresh` would 500 on duplicate token**: fixed by adding a `jti`
  UUID to each refresh JWT (token uniqueness is now per-issuance, not per-time).
- **`fetch` with body on web defaulted to GET**: fixed by adding
  `method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET')` in
  `lib/api.ts`.
- **RNW `<Pressable>` swallows clicks on web**: fixed by switching `Button`
  to a real `<button>` element on `Platform.OS === 'web'`.
- **`@uberchops/types` workspace dep didn't resolve in Metro**: temporarily
  copied into `apps/mobile/lib/types.ts`. Phase 4 will fix the Metro config.
- **Vendor create-restaurant screen deferred** to Phase 3 (when the vendor's
  incoming-orders flow lands; no point building a form that submits to a
  missing API).
- **Restaurant detail "Add to cart" is visually disabled** with "Phase 2" label.

## Cross-links

- [[../golden-path]] steps 1–9 (and the BARIDI Mob addendum at steps 10/13/15/16).
- [[../specs/auth]] · [[../specs/api#1-auth--auth]] · [[../specs/api#2-restaurants]] · [[../specs/data-model]].
- [[../phases/2-customer-order-flow]] — next.