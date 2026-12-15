# UberChops — Full Product & Build Spec (v2 — local-first, full-stack)

> **Status:** supersedes `uberchops-spec.md` v1. The v1 spec was frontend-only and
> paid-cloud-by-default. This v2 is **full-stack** and **local-first with a cloud
> promotion step** — you build everything free and offline, then promote to paid
> cloud services once it works.
>
> **Source of truth:** 2h 20m tutorial by Omar Shola Dev ("omarshaladev"),
> transcribed with Whisper `large`. The product behaviour is unchanged from v1;
> only the **stack** and **process** are rewritten.

---

## 0. Operating principles (read first — these override everything)

This project is engineered like a senior team would engineer it. Five non-negotiable rules:

### 0.1 — Local-first, cloud-second (progressive stack)
Every external dependency has a **free, local, offline default** and a **cloud promotion step**.
You build, run, and demo the entire platform on localhost with **zero API keys, zero credit
cards, zero cloud accounts**. Cloud services (Google Maps, Stripe, hosted Postgres, S3,
Clerk auth) are added **only after** the local version of that feature works end-to-end.
This is the "make it work, make it right, make it fast" rule applied to dependencies.

| Concern | Local (default, Phase 1) | Cloud promotion (Phase 2) |
|---|---|---|
| Maps & geocoding | **OpenStreetMap** (Leaflet + Nominatim + OSRM) | Google Maps Platform |
| Payments | **fake-payment** mock that mimics the Stripe API | Stripe live keys |
| Database | **PostgreSQL in Docker** (or SQLite for solo dev) | Neon / Supabase / RDS |
| Auth | **Local JWT auth** (bcrypt + jsonwebtoken) | Clerk / Auth0 / Supabase Auth |
| File storage | **Local disk** (`./storage/`) served by the API | S3 / Cloudflare R2 |
| Real-time | **WebSocket server** (ws / Socket.IO) | Ably / Pusher / Supabase Realtime |
| Email | **Mailpit** (local catch-all SMTP) | Resend / Postmark / SES |
| Push notifications | **local polling** (every 5s) + console.log | Expo Push / FCM / APNs |

A single env var (`UBERCHOPS_TIER=local|cloud`) flips the implementation of every adapter.
**Each adapter exposes the same interface**, so the rest of the codebase never knows which
tier it's on.

### 0.2 — Progressive implementation (phased delivery)
Build is split into **5 phases**. Each phase ends with a working, demoable slice — never a
half-built feature. No phase may start until the previous phase's acceptance test passes.
This is the senior-engineer discipline: vertical slices, not horizontal layers.

```
Phase 0 — Skeleton     (repos, CI, dev env, /graphify baseline)
Phase 1 — Local auth + data model + read-only screens
Phase 2 — Customer flow end-to-end (browse → cart → fake-pay → see order)
Phase 3 — Vendor + Rider flows (real-time, status machine)
Phase 4 — Admin dashboard + observability
Phase 5 — Cloud promotion (swap each local adapter to cloud, one at a time)
```

### 0.3 — Parallel agentic implementation (speed)
Each phase is decomposed into **independent work-streams** that can run in parallel
across multiple agent instances (Z.ai ZCode sessions, Claude Code worktrees, etc.).
Work-streams are chosen so they touch **disjoint files** — no merge conflicts.

```
Phase 2 example — 3 parallel agents:
  Agent A: customer/restaurant-detail + customer/cart          (frontend files only)
  Agent B: backend /api/restaurants, /api/dishes, /api/orders   (backend files only)
  Agent C: /graphify wiki + shared TypeScript types             (docs + types only)
```

A **coordinator agent** (the main session) owns the shared contract (the TypeScript types
in `packages/types/`) and the merge. Workers never edit shared files directly — they open
a PR and the coordinator merges. This is the standard monorepo multi-agent pattern.

### 0.4 — `/fable-mode` skill always on
Every agent works under the [`fable-mode`](../../../.agents/skills/fable-mode/SKILL.md)
disposition: **anchor → reason → act → observe → reevaluate → verify → narrate**.
Concretely:
- Before any code change: read the relevant files (`/graphify` graph or direct reads).
- After any code change: **run it** (unit test, integration test, or a screenshot), look
  at the result, and report honestly. "It probably works" is forbidden.
- On failure: **diagnose, don't thrash** — never re-run the same failing command.
- Every PR description includes a short NARRATE block: what was built, what was verified,
  what was NOT verified.

### 0.5 — `/graphify` knowledge base (always up to date)
The repo is mapped into a knowledge graph + wiki using the open-source
[**Graphify**](https://github.com/safishamsi/graphify) skill (Tree-sitter + NetworkX, MIT
licensed, works with ZCode/Claude Code/Cursor). Run `/graphify` at the end of every phase
to regenerate `graphify-out/wiki/`. The wiki is the **single source of truth** for "where
is X implemented", "what calls Y", "what is the data model". Agents consult it before
editing instead of grepping blindly.

```
graphify-out/
├── wiki/              ← Wikipedia-style markdown (humans + agents read this)
│   ├── index.md
│   ├── components/
│   ├── api/
│   ├── data-model.md
│   └── ...
└── graph.json         ← the machine-readable graph (for queries)
```

**Rule:** if it's not in the wiki, it doesn't exist. Any new file must be reflected in
the next `/graphify` run, or the PR is blocked.

---

## 1. High-level product (unchanged from v1)

**UberChops** is a four-sided food-delivery platform modeled on Uber Eats / DoorDash /
Deliveroo:

1. **Customer app** — browse restaurants, build a cart, pay, track the order in real time.
2. **Vendor app** — restaurants set up their profile, get approved, build their menu,
   accept/reject incoming orders, mark food as prepared, toggle "open/closed".
3. **Rider app** — couriers go online, see orders nearest to them, accept, pick up, deliver.
4. **Admin web dashboard** — platform staff approve restaurants, see revenue, restaurants,
   riders, transactions; can block/suspend riders.

All three mobile surfaces live in **one Expo app**, gated by `user_type` at login/signup.
The admin is a separate Vite + React web app. **All four surfaces talk to one backend API.**

---

## 2. Tech stack (local-first, promotion-ready)

| Layer | Phase 1 (local) | Phase 5 (cloud) |
|---|---|---|
| **Mobile** | React Native + Expo SDK 54, TypeScript, Expo Router | unchanged |
| **Web (admin)** | Vite + React + TypeScript, React Router | unchanged |
| **Backend** | **Node.js + Fastify + TypeScript**, single repo at `services/api/` | unchanged (deploy to Fly.io / Railway / Render) |
| **Database** | **PostgreSQL 16 in Docker** (`docker compose up db`); Prisma as ORM + migrator | Neon / Supabase / RDS — just change `DATABASE_URL` |
| **Auth** | **Local JWT**: bcrypt password hashing, access JWT (15 min) + refresh JWT (7 d); tokens in Expo SecureStore + httpOnly cookies on web | Swap to Clerk / Supabase Auth behind the same `AuthService` interface |
| **Maps** | **OpenStreetMap**: `react-native-maps` with OSM tiles, Nominatim for geocoding, OSRM for routing/distance | Google Maps SDK + Distance Matrix (same `MapsService` interface) |
| **Payments** | **`fake-payment`** — a mock that exposes the Stripe PaymentIntent API shape, returns success deterministically | Stripe live keys (`STRIPE_SECRET_KEY`) |
| **File storage** | **Local disk** at `services/api/storage/`, served at `/storage/*` with range requests | S3 / Cloudflare R2 (same `StorageService` interface) |
| **Real-time** | **WebSocket server** (Socket.IO) in the same Fastify process | Ably / Pusher (same `RealtimeService` interface) |
| **Email** | **Mailpit** Docker container — catches all outbound mail, web UI at `:8025` | Resend / Postmark (`EMAIL_TIER=cloud`) |
| **Push** | **Long-poll** every 5s + `console.log` | Expo Push (`EXPO_PUSH_TOKEN`) |
| **Tests** | Vitest (unit + integration), Playwright (e2e), Supertest (API) | unchanged |
| **Knowledge base** | **Graphify** wiki in `graphify-out/wiki/` | unchanged |
| **AI agent skill** | **`/fable-mode`** disposition enforced on every agent | unchanged |

### Why each local choice
- **Postgres in Docker** — same engine as prod, zero surprises on promotion. Prisma migrations run identically locally and in cloud. SQLite is fine for a solo prototype but Postgres-in-Docker is the same cost (free) and removes a class of "works on my machine" bugs.
- **Fastify over Express** — schema-validated routes out of the box (via JSON Schema), 2-3× faster, first-class TypeScript. Reduces a whole category of bugs (wrong-shape request bodies) for free.
- **Local JWT over Clerk** — Clerk is excellent but it's a paid cloud dep. Local JWT gives the same UX (login, refresh, role gating) with zero cost and zero lock-in. The `AuthService` interface means swapping to Clerk later is a one-file change.
- **OpenStreetMap over Google Maps** — OSM tiles are free forever, Nominatim (geocoding) and OSRM (routing) are free self-hostable or have free public endpoints. Google Maps is $200/mo free tier then pays per request. Build on OSM, promote to Google only when you need its superior place data.
- **fake-payment over Stripe** — Stripe test mode still requires a Stripe account and network. `fake-payment` runs locally, returns deterministic responses, and exposes the exact Stripe PaymentIntent shape so the frontend code is identical when you swap.
- **Graphify over ad-hoc docs** — agents that grep blindly hallucinate. Graphify gives every agent the same map of the codebase; the wiki is the contract between parallel agents.

---

## 3. Repository structure (monorepo, pnpm workspaces)

```
uberchops/                           # monorepo root
├── pnpm-workspace.yaml
├── package.json                     # root scripts: dev / test / graphify / migrate
├── docker-compose.yml               # postgres + mailpit + (optional) nominatim/osrm
├── .env.example                     # every var documented, UBERCHOPS_TIER=local default
├── context.md                       # AI-agent memory (rules, conventions, current phase)
├── prompts.md                       # every prompt ever given, with date (fable-mode rule)
├── graphify-out/                    # auto-generated by /graphify — DO NOT hand-edit
│   ├── wiki/
│   └── graph.json
│
├── packages/
│   ├── types/                       # shared TS types (Order, Restaurant, User, etc.)
│   │   └── src/index.ts             # ← the contract. Coordinating agents own this.
│   ├── adapters/                    # swappable implementations behind interfaces
│   │   ├── maps/                    # MapsService: osm.ts (local) | google.ts (cloud)
│   │   ├── payments/                # PaymentsService: fake.ts | stripe.ts
│   │   ├── storage/                 # StorageService: local.ts | s3.ts
│   │   ├── auth/                    # AuthService: local-jwt.ts | clerk.ts
│   │   ├── realtime/                # RealtimeService: ws.ts | ably.ts
│   │   └── email/                   # EmailService: mailpit.ts | resend.ts
│   └── eslint-config/               # shared lint rules
│
├── apps/
│   ├── mobile/                      # Expo app (customer + vendor + rider, role-gated)
│   │   ├── app/                     # expo-router routes
│   │   ├── components/
│   │   ├── lib/api.ts               # generated client from OpenAPI
│   │   └── ...
│   ├── admin/                       # Vite + React web
│   │   ├── src/
│   │   └── ...
│   └── storybook/                   # isolated component dev (optional but recommended)
│
├── services/
│   └── api/                         # Fastify backend
│       ├── src/
│       │   ├── server.ts            # boots Fastify, registers plugins + WebSocket
│       │   ├── plugins/
│       │   │   ├── auth.ts          # JWT verify, attaches req.user
│       │   │   ├── prisma.ts
│       │   │   └── rate-limit.ts
│       │   ├── routes/              # one file per resource (see §5)
│       │   │   ├── auth.ts
│       │   │   ├── restaurants.ts
│       │   │   ├── dishes.ts
│       │   │   ├── orders.ts
│       │   │   ├── riders.ts
│       │   │   ├── admin.ts
│       │   │   ├── payments.ts      # /payments/intent, /payments/webhook
│       │   │   ├── uploads.ts       # /uploads signed URL or multipart
│       │   │   └── geo.ts           # /geo/search, /geo/route
│       │   ├── lib/
│       │   │   ├── realtime.ts      # WebSocket event emitter
│       │   │   ├── dispatch.ts      # finds nearest online rider for an order
│       │   │   └── money.ts         # cents-safe arithmetic
│       │   └── workers/
│       │       └── location-tick.ts # ingests rider location every 60s
│       ├── prisma/
│       │   ├── schema.prisma        # the single source of truth for the data model
│       │   ├── migrations/
│       │   └── seed.ts              # realistic dev data (3 restaurants, 8 dishes, 2 riders)
│       ├── storage/                 # gitignored, local file storage (Phase 1)
│       ├── tests/                   # integration (Supertest) + unit (Vitest)
│       └── openapi.json             # auto-generated; consumed by mobile + admin clients
│
└── tests/
    └── e2e/                         # Playwright: the §13 acceptance test, automated
```

---

## 4. Authentication (full backend spec)

### 4.1 Endpoints
| Method | Path | Body | Returns | Auth |
|---|---|---|---|---|
| POST | `/auth/signup` | `{ email, password, user_type, first_name, last_name, phone }` | `{ access_token, refresh_token, user }` | none |
| POST | `/auth/login` | `{ email, password }` | `{ access_token, refresh_token, user }` | none |
| POST | `/auth/refresh` | `{ refresh_token }` | `{ access_token }` | none |
| POST | `/auth/logout` | — | `204` | required |
| GET  | `/auth/me` | — | `{ user }` | required |

### 4.2 Implementation (Phase 1, local)
- **Password hashing:** bcrypt, cost factor 12.
- **Access token:** HS256 JWT, 15-minute expiry, payload `{ sub, user_type, iat, exp }`.
- **Refresh token:** HS256 JWT, 7-day expiry, stored in a `refresh_tokens` table (revocable).
- **Secret:** `JWT_SECRET` env var; default to a dev secret, **fail-fast in prod if unset**.
- **Mobile storage:** Expo SecureStore, key `uberchops.tokens`.
- **Web storage:** httpOnly, Secure, SameSite=Lax cookies.

### 4.3 Role gating
- `req.user.user_type` is attached by the `auth` plugin.
- Route-level guard: `preHandler: requireRole('vendor')` etc.
- A `customer` cannot hit `/restaurants` (POST, create) — vendor-only.
- An `admin` can hit everything.

### 4.4 Phase 5 promotion to Clerk
- `packages/adapters/auth/clerk.ts` implements the same `AuthService` interface (`signup`, `login`, `refresh`, `verify`, `me`).
- The Fastify `auth` plugin reads `AUTH_TIER` and loads the right adapter.
- Existing JWTs are invalidated (one-time forced re-login) — documented in the migration runbook.

---

## 5. Backend API surface (full)

All routes are JSON in/out, validated with Fastify JSON Schema. The OpenAPI spec at
`services/api/openapi.json` is generated from these schemas and consumed by codegen for
the mobile + admin clients (`apps/mobile/lib/api.ts`, `apps/admin/src/api.ts`).

### 5.1 Restaurants
| Method | Path | Notes |
|---|---|---|
| GET | `/restaurants` | list, `?status=accepted` for customer-facing |
| GET | `/restaurants/:id` | detail with menu |
| POST | `/restaurants` | vendor-only, creates with `status=pending` |
| PATCH | `/restaurants/:id` | vendor-owner or admin |
| POST | `/admin/restaurants/:id/accept` | admin-only, sets `status=accepted` |
| POST | `/admin/restaurants/:id/reject` | admin-only |

### 5.2 Dishes
| Method | Path | Notes |
|---|---|---|
| GET | `/restaurants/:id/dishes` | public |
| POST | `/dishes` | vendor-owner |
| PATCH | `/dishes/:id` | vendor-owner |
| DELETE | `/dishes/:id` | vendor-owner |
| PATCH | `/dishes/:id/sold-out` | vendor-owner, body `{ is_sold_out: bool }` |

### 5.3 Orders
| Method | Path | Notes |
|---|---|---|
| POST | `/orders` | customer; creates with `payment_status=unconfirmed`, `order_status=pending` |
| GET | `/orders/:id` | customer (own), vendor (own restaurant), rider (assigned), admin |
| GET | `/orders` | scoped by role (customer: own; vendor: by restaurant; rider: available+assigned; admin: all) |
| POST | `/orders/:id/accept` | vendor — flips `pending → accepted` |
| POST | `/orders/:id/reject` | vendor — flips `pending → rejected` |
| POST | `/orders/:id/ready` | vendor — flips `accepted → out_for_delivery` (triggers dispatch) |
| POST | `/orders/:id/claim` | rider — sets `rider_assigned`, flips `out_for_delivery → delivering` |
| POST | `/orders/:id/deliver` | rider — flips `delivering → completed` |

### 5.4 Riders
| Method | Path | Notes |
|---|---|---|
| GET | `/riders/me` | rider — profile + online status |
| PATCH | `/riders/me/online` | rider — body `{ is_online: bool }` |
| POST | `/riders/me/location` | rider — body `{ lat, lng }`, called every 60s |
| POST | `/admin/riders/:id/block` | admin |
| POST | `/admin/riders/:id/unblock` | admin |

### 5.5 Payments
| Method | Path | Notes |
|---|---|---|
| POST | `/payments/intent` | customer; body `{ order_id }`; returns `{ client_secret, provider }` |
| POST | `/payments/webhook` | provider webhook; updates `payment_status` to `successful` or `failed` |

**Phase 1:** `PaymentsService.fake.createIntent()` returns `{ client_secret: "fake_secret_<order_id>", provider: "fake" }`. The mobile "Pay" button calls `/payments/intent`, immediately calls `/payments/webhook` with `{ outcome: "success" }`, and the order's `payment_status` flips to `successful`. **The mobile code is identical in Phase 5** — only the adapter changes.

### 5.6 Geo (maps + routing)
| Method | Path | Notes |
|---|---|---|
| GET | `/geo/search?q=` | geocoding; Phase 1 hits Nominatim, Phase 5 hits Google Places |
| GET | `/geo/route?from=&to=` | routing + ETA + distance; Phase 1 hits OSRM, Phase 5 hits Google Directions |

### 5.7 Uploads
| Method | Path | Notes |
|---|---|---|
| POST | `/uploads` | multipart; returns `{ url }`. Phase 1 writes to `storage/` and serves at `/storage/<id>.jpg`. Phase 5 writes to S3. |

### 5.8 Real-time events (WebSocket)
Single WS endpoint at `/ws` (Socket.IO). Auth: JWT in the `auth` handshake. Events:

| Event | Direction | Payload | Who receives |
|---|---|---|---|
| `order:created` | server → vendor | `{ order }` | vendors whose restaurant matches |
| `order:status` | server → customer, rider | `{ order_id, status }` | order's customer + assigned rider |
| `order:assigned` | server → customer | `{ order_id, rider }` | the customer of that order |
| `rider:location` | rider → server, server → customer | `{ order_id, lat, lng }` | the customer of that order |
| `rider:online` | server → admin | `{ rider_id, is_online }` | all admins |

---

## 6. Data model (Prisma schema)

`services/api/prisma/schema.prisma` is the single source of truth. The TypeScript types
in `packages/types/` are generated from it. Full field lists match v1 §5; the only
addition is the `AuthProvider` enum and `refresh_tokens` table.

```prisma
model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String                   // local; null if cloud auth
  authProvider AuthProvider @default(LOCAL)
  userType     UserType
  firstName    String
  lastName     String
  phone        String
  createdAt    DateTime @default(now())

  restaurant   Restaurant?
  rider        Rider?
  orders       Order[]
  refreshTokens RefreshToken[]
}

enum AuthProvider { LOCAL CLERK SUPABASE }
enum UserType     { CUSTOMER VENDOR RIDER ADMIN }

model Restaurant {
  id          String   @id @default(cuid())
  vendorId    String   @unique
  vendor      User     @relation(fields: [vendorId], references: [id])
  name        String
  description String
  imageUrl    String?
  imageKey    String?
  address     String
  latitude    Float
  longitude   Float
  openTime    String                   // "09:00"
  closeTime   String                   // "22:00"
  status      RestaurantStatus @default(PENDING)
  isOpen      Boolean  @default(false)
  createdAt   DateTime @default(now())

  dishes      Dish[]
  orders      Order[]
}

enum RestaurantStatus { PENDING ACCEPTED REJECTED }

model Dish {
  id           String   @id @default(cuid())
  restaurantId String
  restaurant   Restaurant @relation(fields: [restaurantId], references: [id])
  name         String
  description  String
  priceCents   Int                       // store money as cents, never floats
  category     DishCategory
  imageUrl     String?
  imageKey     String?
  isSoldOut    Boolean  @default(false)
  createdAt    DateTime @default(now())
}

enum DishCategory { MAIN SIDE BEVERAGE DESSERT }

model Order {
  id              String   @id @default(cuid())
  customerId      String
  customer        User     @relation(fields: [customerId], references: [id])
  restaurantId    String
  restaurant      Restaurant @relation(fields: [restaurantId], references: [id])
  items           Json                       // [{ dishId, qty, priceCentsAtPurchase }]
  subtotalCents   Int
  deliveryFeeCents Int
  serviceFeeCents Int
  totalCents      Int
  deliverySpeed   DeliverySpeed @default(STANDARD)
  deliveryAddress String
  deliveryLat     Float
  deliveryLng     Float
  paymentStatus   PaymentStatus @default(UNCONFIRMED)
  stripeIntentId  String?
  orderStatus     OrderStatus @default(PENDING)
  riderAssignedId String?
  riderAssigned   User?    @relation("RiderOrders", fields: [riderAssignedId], references: [id])
  createdAt       DateTime @default(now())
}

enum DeliverySpeed { STANDARD PRIORITY }
enum PaymentStatus { UNCONFIRMED SUCCESSFUL FAILED }
enum OrderStatus   { PENDING ACCEPTED OUT_FOR_DELIVERY DELIVERING COMPLETED REJECTED }

model Rider {
  id             String   @id @default(cuid())   // = User.id
  userId         String   @unique
  user           User     @relation(fields: [userId], references: [id])
  isOnline       Boolean  @default(false)
  isBlocked      Boolean  @default(false)
  latitude       Float?
  longitude      Float?
  lastLocationAt DateTime?
  deliveries     Order[]  @relation("RiderOrders")
}

model RefreshToken {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  tokenHash String   @unique
  expiresAt DateTime
  revokedAt DateTime?
}
```

**Money rule:** every monetary value is stored as `Int` cents. Never `Float`. The
`lib/money.ts` helper formats cents → display string (`1499 → "$14.99"`). This rule alone
prevents an entire category of production payment bugs.

**State machines** (unchanged from v1 §5.4):
```
restaurant.status: PENDING → ACCEPTED | REJECTED
order.order_status: PENDING → ACCEPTED → OUT_FOR_DELIVERY → DELIVERING → COMPLETED
                                                            (or → REJECTED before OUT_FOR_DELIVERY)
order.payment_status: UNCONFIRMED → SUCCESSFUL | FAILED
```

---

## 7–9. Frontend surfaces (customer / vendor / rider / admin)

**Unchanged from v1 §6–9** with one addition: every screen fetches data via the
**generated API client** at `apps/mobile/lib/api.ts` (codegen from `openapi.json`), never
via hand-written `fetch`. This means a change to the backend schema automatically updates
the frontend types — type errors surface at build time, not runtime.

Other deltas from v1:
- Maps use `react-native-maps` with an **OSM tile URL** in Phase 1, swapped for Google
  Maps tiles in Phase 5. Same component, different URL.
- The customer order-tracking polyline comes from `/geo/route` (OSRM in Phase 1, Google
  in Phase 5).
- Real-time updates use the `socket.io-client` package, talking to the local Fastify WS.
- Images are uploaded to `/uploads` and displayed from `<api>/storage/<id>` in Phase 1.

---

## 10. Payment flow (unchanged behaviour, swappable provider)

The "create order with `payment_status=unconfirmed`, then flip on webhook" pattern is
unchanged from v1 §10. The only addition is the adapter boundary:

```
mobile "Pay" → POST /payments/intent { order_id }
                 ↓
           PaymentsService.createIntent(order)
                 ↓                ↓
           Phase 1: fake         Phase 5: Stripe.PaymentIntents.create()
                 ↓                ↓
           returns { client_secret, provider: "fake"|"stripe" }
                 ↓
mobile opens Stripe PaymentSheet (Phase 5) OR confirms fake (Phase 1)
                 ↓
provider → POST /payments/webhook → order.payment_status = SUCCESSFUL
```

The `PaymentsService` interface:
```ts
interface PaymentsService {
  createIntent(orderId: string, amountCents: number): Promise<{ clientSecret: string; provider: string }>;
  verifyWebhook(rawBody: Buffer, signature: string): Promise<{ orderId: string; outcome: 'success' | 'failure' }>;
}
```

---

## 11. Real-time flows (unchanged events, local WS first)

The 6 cross-app events from v1 §11 are unchanged. The implementation is Socket.IO in the
same Fastify process (Phase 1) and Ably/Pusher (Phase 5), behind `RealtimeService`:

```ts
interface RealtimeService {
  emit(room: string, event: string, payload: unknown): Promise<void>;
  join(socketId: string, room: string): Promise<void>;
}
```

Rooms: `user:<id>`, `restaurant:<id>`, `role:vendor`, `role:admin`.

---

## 12. Phased delivery plan (progressive implementation)

Each phase is a vertical slice: **demoable, tested, merged** before the next starts.

### Phase 0 — Skeleton (1 parallel agent)
- Monorepo (`pnpm init`, workspaces), `docker-compose.yml` (postgres + mailpit).
- `services/api` Fastify hello-world, Prisma connected, one migration.
- `apps/mobile` Expo SDK 54 hello-world, role-aware router.
- `apps/admin` Vite hello-world.
- CI: GitHub Actions runs `pnpm test` on every PR.
- **Run `/graphify`** → baseline wiki committed.
- **Acceptance:** `pnpm dev` boots API + mobile + admin; `curl localhost:3000/health` returns 200.

### Phase 1 — Auth + data model + read-only screens (2 parallel agents)
- **Agent A (backend):** `/auth/*`, `/restaurants`, `/dishes` (GET only), Prisma seed.
- **Agent B (frontend):** mobile login, signup, role-picker, home (list of restaurants),
  restaurant detail. Admin login.
- Coordinator: owns `packages/types/`, merges both PRs.
- **Acceptance:** the §13 golden path steps 1–9 work (sign up 3 roles, admin approves,
  customer browses). No real orders yet.

### Phase 2 — Customer order flow (3 parallel agents)
- **Agent A:** mobile cart, checkout, order-tracking screen.
- **Agent B:** backend `/orders` (POST, GET), `/payments/intent` (fake), `/payments/webhook`.
- **Agent C:** `/geo/search` + `/geo/route` (Nominatim + OSRM), mobile map component.
- **Acceptance:** §13 steps 1–10 (customer places order, fake payment succeeds, order
  visible with `payment_status=successful`).

### Phase 3 — Vendor + Rider + real-time (3 parallel agents)
- **Agent A:** vendor screens (orders, accept/reject, ready, menu CRUD).
- **Agent B:** rider screens (online toggle, available orders, claim, deliver, location tick).
- **Agent C:** backend WebSocket server, dispatch logic (nearest online rider), order
  status machine endpoints.
- **Acceptance:** full §13 golden path works end-to-end locally.

### Phase 4 — Admin + observability (2 parallel agents)
- **Agent A:** admin web (overview, restaurants accept/reject, riders block, transactions).
- **Agent B:** backend `/admin/*` endpoints, a `/metrics` endpoint (Prometheus), basic
  structured logging (pino).
- **Acceptance:** §13 step 16 (admin sees revenue + transaction).

### Phase 5 — Cloud promotion (sequential, one adapter at a time)
Each step is independently deployable and reversible:
1. `storage/local → s3` — move images to R2/S3.
2. `auth/local-jwt → clerk` — migrate users (CSV import), force one-time re-login.
3. `payments/fake → stripe` — Stripe test mode, then live.
4. `maps/osm → google` — swap tile URL + Distance Matrix.
5. `realtime/ws → ably` — for multi-instance deployments.
6. `email/mailpit → resend` — real transactional email.
7. Deploy: Postgres → Neon, API → Fly.io, mobile → EAS Build, admin → Vercel.

**Rule:** only one adapter is ever in "being promoted" state at a time. Each promotion
has its own acceptance test (the §13 golden path still passes after the swap).

---

## 13. End-to-end acceptance test (unchanged from v1, now automated)

The 16-step golden path from v1 §13 is encoded as a **Playwright e2e test** at
`tests/e2e/golden-path.spec.ts`. It runs in CI on every PR. **A PR is mergeable only if
this test is green.** This is the project's single definition of "done".

Manual smoke test (when you want to actually click): the same 16 steps, against
`pnpm dev` on localhost, with the seed data loaded.

---

## 14. AI-coding-agent operating manual (the rules every agent follows)

### 14.1 Always-on skills
- **`/fable-mode`** — anchor → reason → act → observe → reevaluate → verify → narrate.
  Every agent runs under this disposition. No "it probably works".
- **`/graphify`** — run after every merged phase to regenerate `graphify-out/wiki/`.
  Agents consult the wiki before editing; they do not grep blindly.

### 14.2 Memory files
- **`context.md`** (repo root) — current phase, conventions, open decisions, "what's next".
  The first thing an agent reads when it opens the repo.
- **`prompts.md`** (repo root) — every prompt ever given to an agent, with date + agent
  name. Reproducibility: anyone can replay the build from this file + the spec.

### 14.3 Parallel agent protocol
- The **coordinator** (main ZCode session) owns: `packages/types/`, `context.md`,
  `prompts.md`, the merge button, and the §13 acceptance test.
- **Worker agents** are spawned per work-stream (see §12). Each worker:
  1. reads `context.md` + the relevant wiki page,
  2. branches: `git checkout -b feat/<stream>`,
  3. implements, runs its own unit tests, screenshots its own UI,
  4. opens a PR with a NARRATE block,
  5. the coordinator reviews + merges, runs `/graphify`, updates `context.md`.
- Workers never edit `packages/types/` directly — they propose a change in their PR
  description and the coordinator applies it. This prevents merge conflicts on the
  contract.

### 14.4 Definition of done (per PR)
A PR is mergeable iff all of:
- [ ] Unit tests for new code (Vitest).
- [ ] Integration test for new endpoint (Supertest), if backend.
- [ ] Screenshot of new screen (if frontend), inspected by a human or vision model.
- [ ] §13 Playwright test still green.
- [ ] NARRATE block in the PR description: what was built, what was verified, what was
      NOT verified (honest gaps).
- [ ] If new files were added: `/graphify` re-run before merge (coordinator's job).

---

## 15. Style guide (unchanged from v1 §16, plus backend rules)

Frontend rules from v1 apply. Backend additions:
- Fastify route files are ≤ 150 lines; extract services for logic.
- Every route has a JSON Schema for request + response (validation is free).
- Money is always cents (`Int`), never floats.
- IDs are `cuid()` strings, never auto-increment integers (no enumeration attacks).
- Errors use a consistent shape: `{ error: { code, message, details? } }` with proper
  HTTP status. Never leak stack traces to the client.
- All time is UTC in the DB; format in the client.
- Logs are structured JSON (pino), never `console.log` in production code.

---

## 16. Build & dev commands

```bash
# One-time setup
git clone <repo> uberchops && cd uberchops
pnpm install
cp .env.example .env           # defaults to UBERCHOPS_TIER=local
docker compose up -d db mailpit # postgres on :5432, mailpit on :8025

# Backend
pnpm --filter api prisma migrate dev
pnpm --filter api prisma db seed
pnpm --filter api dev           # Fastify on :3000

# Mobile
pnpm --filter mobile dev        # Expo on :8081

# Admin
pnpm --filter admin dev         # Vite on :5173

# Tests
pnpm test                       # all unit + integration
pnpm e2e                        # Playwright golden path

# Knowledge base
pnpm graphify                   # regenerates graphify-out/wiki/
```

`.env.example` (every var documented):
```
# Tier: local (default) | cloud
UBERCHOPS_TIER=local

# Database
DATABASE_URL=postgresql://uberchops:uberchops@localhost:5432/uberchops

# Auth (Phase 1: local JWT)
JWT_SECRET=dev-secret-change-me
AUTH_TIER=local                 # local | clerk | supabase
# CLERK_SECRET_KEY=             # uncomment in Phase 5

# Maps (Phase 1: OSM)
MAPS_TIER=local                 # local | google
# GOOGLE_MAPS_KEY=              # uncomment in Phase 5

# Payments (Phase 1: fake)
PAYMENTS_TIER=local             # local | stripe
# STRIPE_SECRET_KEY=
# STRIPE_WEBHOOK_SECRET=

# Storage (Phase 1: local disk)
STORAGE_TIER=local              # local | s3
# S3_BUCKET=
# AWS_ACCESS_KEY_ID=

# Realtime (Phase 1: ws)
REALTIME_TIER=local             # local | ably

# Email (Phase 1: mailpit)
SMTP_HOST=localhost
SMTP_PORT=1025
EMAIL_TIER=local                # local | resend
```

---

## 17. Out of scope (v1, unchanged)

Push notifications, refunds, multi-restaurant-per-vendor, promo codes, localization,
web versions of mobile surfaces, seeded demo data beyond the seed script, in-app chat.

---

## 18. How to use this spec with Z.ai ZCode

1. Open ZCode in an empty folder, paste this spec file in.
2. First prompt (verbatim):

   ```
   Read uberchops-spec.md. Install the /fable-mode and /graphify skills if not present.
   Create the monorepo skeleton (Phase 0): pnpm workspaces, docker-compose, Fastify
   hello-world, Expo hello-world, Vite hello-world, GitHub Actions CI, context.md,
   prompts.md. Run /graphify and commit the baseline wiki. Boot everything with
   pnpm dev and confirm curl localhost:3000/health returns 200. Then ask me to
   approve Phase 1.
   ```

3. For each subsequent phase, follow the §12 parallel-agent decomposition. Spawn one
   ZCode session per work-stream. The coordinator session owns the merge and `/graphify`.
4. After every phase, run the §13 Playwright golden path. Green = advance.
5. Phase 5 promotions happen one at a time, only when you're ready to pay for that
   specific cloud service.

**The project is "done" when the golden path passes in Phase 5 with all cloud adapters
live.** Until then, it's local-first and free.
