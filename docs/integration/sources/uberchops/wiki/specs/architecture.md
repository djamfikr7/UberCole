# Architecture

> **Local-first monorepo, four apps in one repo, one API, swappable adapters behind interfaces.**

## 0. One diagram

```
                          ┌───────────────────────────────────────┐
                          │            ONE BACKEND API            │
                          │  Fastify 5 + Prisma + Socket.IO       │
                          │  services/api/                        │
                          └───────────────────────────────────────┘
                                       ▲   ▲   ▲   ▲
                                       │   │   │   │
        ┌──────────────────────────────┴───┴───┴───┴──────────────────────────────┐
        │                                                                         │
 ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  ┌──────────────┐
 │  CUSTOMER    │    │   VENDOR     │    │   RIDER     │                  │    ADMIN     │
 │  Expo / RN   │    │  Expo / RN   │    │  Expo / RN   │                  │  Vite / React│
 │  apps/mobile │    │ apps/mobile  │    │ apps/mobile  │                  │  apps/admin  │
 │  (role=      │    │ (role=       │    │ (role=       │                  │  (role=admin)│
 │  customer)   │    │  vendor)     │    │  rider)      │                  │              │
 └──────────────┘    └──────────────┘    └──────────────┘                  └──────────────┘
       HTTP + WS         HTTP + WS         HTTP + WS                          HTTP + WS

                          ▼
        ┌────────────────────────────────────────────────────────┐
        │  ADAPTERS — one interface, two implementations          │
        │  packages/adapters/{auth,maps,payments,storage,         │
        │  realtime,email}/<concern>.ts                          │
        │  tier flipped by env: <CONCERN>_TIER=local|cloud        │
        └────────────────────────────────────────────────────────┘
                          ▼
        ┌────────────────────────────────────────────────────────┐
        │  LOCAL (default, free, offline)                         │
        │  postgres-in-docker · OSM/Nominatim/OSRM · fake-payment│
        │  local disk · Socket.IO · Mailpit · BARIDI Mob (COD)    │
        └────────────────────────────────────────────────────────┘
                          ▼ (only when you choose)
        ┌────────────────────────────────────────────────────────┐
        │  CLOUD (promote one adapter at a time)                  │
        │  Neon · Google Maps · Stripe · S3/R2 · Ably · Resend    │
        └────────────────────────────────────────────────────────┘
```

## 1. Monorepo layout

| Path | Owner | Purpose |
|---|---|---|
| `apps/mobile/` | Mobile agent | Expo SDK 52 + expo-router, role-gated routes for customer / vendor / rider |
| `apps/admin/` | Web agent | Vite + React + React Router, dashboard only |
| `apps/storybook/` | Optional | Isolated component dev (placeholders only in Phase 0) |
| `packages/types/` | **Coordinator** | Shared TypeScript types — the contract between agents |
| `packages/adapters/<concern>/` | Adapter agent | `<concern>.local.ts` + `<concern>.cloud.ts` behind one interface |
| `packages/eslint-config/` | Coordinator | Shared lint rules |
| `services/api/` | Backend agent | Fastify 5 + Prisma + Socket.IO |
| `tests/e2e/` | E2E agent | Playwright golden path ([[../golden-path]]) |
| `screens/` | Reference | `UberChops.jpeg` is the master design |
| `wiki/` | **Coordinator** | This folder. The contract. |
| `uberchops-spec.md` | Reference | Full product spec (moved into root in Phase 0) |
| `context.md`, `prompts.md` | **Coordinator** | Agent memory + audit log |

The pnpm workspaces list (`pnpm-workspace.yaml`) glues it all:
```yaml
packages:
  - 'apps/*'
  - 'packages/*'
  - 'services/*'
  - 'tests/*'
```

## 2. The tier-flip pattern

Every external concern is a **directory under `packages/adapters/`** with:
- `interface.ts` — the contract (the only thing the rest of the codebase imports)
- `local.ts` — the free, offline implementation
- `cloud.ts` — the paid, hosted implementation (stubbed until promoted)
- `index.ts` — reads the `<CONCERN>_TIER` env var, exports the right one

```ts
// packages/adapters/payments/interface.ts
export interface PaymentsService {
  createIntent(orderId: string, amountCents: number)
    : Promise<{ clientSecret: string; provider: string }>;
  confirmCash?(orderId: string, riderId: string)
    : Promise<{ paymentStatus: 'SUCCESSFUL' }>;
  recordSettlement?(riderId: string, amountCents: number, ref: string)
    : Promise<{ settlementId: string }>;
  verifyWebhook?(rawBody: Buffer, signature: string)
    : Promise<{ orderId: string; outcome: 'success' | 'failure' }>;
}

// packages/adapters/payments/index.ts
import { Local } from './local';
import { Cloud } from './cloud';
export const Payments: PaymentsService =
  (process.env.PAYMENTS_TIER === 'stripe') ? new Cloud() : new Local();
```

The Fastify plugin loads it once and decorates the app:
```ts
// services/api/src/plugins/payments.ts
app.decorate('payments', Payments);
```

Routes use `app.payments.createIntent(...)` — they never import the concrete
adapter. **Promoting to Stripe = swap one file, restart.**

The same pattern is used for:
- `auth` — `local-jwt` ↔ `clerk`
- `maps` — `osm` (Nominatim + OSRM) ↔ `google`
- `payments` — `fake` / `baridi` ↔ `stripe`
- `storage` — `local` ↔ `s3`
- `realtime` — `socket.io` ↔ `ably`
- `email` — `mailpit` ↔ `resend`

## 3. Local-first stack (the free tier)

| Concern | Local | Cloud (Phase 5) |
|---|---|---|
| Database | **Postgres 16** in Docker (`docker compose up -d db`) | Neon / Supabase / RDS |
| Auth | **bcrypt + JWT** (HS256, 15-min access, 7-d refresh) | Clerk / Supabase Auth |
| Maps | **OSM tiles + Nominatim + OSRM** | Google Maps Platform |
| Payments | **fake-payment** mock + **BARIDI Mob (COD)** | Stripe |
| Storage | **Local disk** (`services/api/storage/`) | S3 / Cloudflare R2 |
| Real-time | **Socket.IO** in the same Fastify process | Ably / Pusher |
| Email | **Mailpit** Docker container (`:8025` web UI) | Resend / Postmark |
| Mobile | **Expo Go** dev client (no build) | EAS Build |
| Admin | **Vite dev server** | Vercel / Netlify |

Why each choice is documented in `uberchops-spec.md` §2. Short version:
**Postgres in Docker = same engine as prod, free; Fastify = schema validation free;
OSM = free tiles forever; fake-payment = no Stripe account needed; Socket.IO
in-process = zero infra; Mailpit = see every email in the browser; BARIDI Mob
= the real Algerian cash-settlement channel that customers and riders already use.**

## 4. Request lifecycle (a customer checkout, end to end)

```
1. Mobile "Checkout" tapped
   → POST /payments/intent { order_id }
   → app.payments.createIntent(order)              ← fake / baridi / stripe
   ← { clientSecret: "fake_secret_<id>", provider: "baridi" }

2. Mobile shows "Pay cash on delivery"
   → POST /orders/{id}/confirm-payment-method       ← { method: "cod" }
   ← { paymentStatus: "UNCONFIRMED", orderStatus: "PENDING" }

3. Backend emits WS order:created → vendor's room
4. Vendor accepts → POST /orders/{id}/accept
   → state: PENDING → ACCEPTED
   → WS order:status → customer + rider rooms
5. Vendor marks ready → POST /orders/{id}/ready
   → state: ACCEPTED → OUT_FOR_DELIVERY
   → dispatch finds nearest online rider
   → WS order:assigned → customer
6. Rider claims → POST /orders/{id}/claim
   → state: OUT_FOR_DELIVERY → DELIVERING
   → WS rider:location (every 60 s) → customer
7. Rider picks up → POST /orders/{id}/pickup
8. Rider delivers + confirms COD → POST /orders/{id}/deliver
                                   + POST /payments/cod/confirm
   → state: DELIVERING → COMPLETED
   → paymentStatus: UNCONFIRMED → SUCCESSFUL
   → WS order:status → customer
9. End-of-day rider settles via BARIDI Mob
   → POST /payments/baridi/settlement { amountCents, baridiReference }
   → Settlement row created
   → admin transactions table shows it
```

Every step is auditable, every transition is logged, every actor is authorised.

## 5. Why this works for parallel agents

- **Disjoint files:** mobile agent writes `apps/mobile/`, backend writes
  `services/api/`, adapter agent writes `packages/adapters/<x>/`. No overlap.
- **Shared contract:** the only overlap is `packages/types/`. The coordinator
  owns it; workers propose changes via PR description.
- **Each agent boots alone:** mobile doesn't need the API to render; backend
  doesn't need the mobile to compile; adapters are pure TS with no native deps.
- **Acceptance is one test:** the [[../golden-path]] is the same for all four apps.

See [[../phases/2-customer-order-flow]] for the first phase that uses this
multi-agent split, and [[../reference/conventions]] for the file-by-file rules.

## 6. Operational concerns

| Topic | Phase 1 (local) | Phase 5 (cloud) |
|---|---|---|
| Logs | `pino-pretty` to stdout | `pino` JSON to stdout → log drain |
| Metrics | none | `/metrics` Prometheus (added in Phase 4) |
| Backups | `docker compose down` keeps volume | Neon automated PITR |
| Deploy | `pnpm dev` | Fly.io / Railway (API) · Vercel (admin) · EAS (mobile) |
| CI | GitHub Actions: typecheck + test | + build + Playwright + cloud deploy |
| Secrets | `.env` (gitignored) | platform secrets manager |

## 7. Non-negotiable rules

These rules override every other consideration in this codebase:

1. **Money is cents (Int), never floats.** `lib/money.ts` is the only formatter.
2. **IDs are cuid() strings.** No auto-increment integers — no enumeration attacks.
3. **One route per file** in `services/api/src/routes/`. Files ≤ 150 lines; extract services.
4. **Every route has JSON Schema** for req + res. Validation is free with Fastify.
5. **Every error is `{ error: { code, message, details? } }`** with a proper HTTP status.
6. **All times are UTC in the DB.** Format in the client (`Africa/Algiers`).
7. **No `console.log` in production code.** Use `pino`.
8. **`prompts.md` is updated after every prompt.**
9. **`graphify-out/wiki/` is regenerated after every merged phase.**
10. **If it's not in the wiki, it doesn't exist.** Any new file → wiki update in the same PR.