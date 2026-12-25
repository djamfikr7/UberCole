# Free tools (the local-first stack)

> **Every tool below is free in Phase 1.** Zero API keys, zero credit cards,
> zero cloud accounts. Cloud promotions are one adapter at a time
> ([[../phases/5-cloud-promotion]]).

## 0. The stack

| Layer | Tool | Free tier | Where |
|---|---|---|---|
| **Runtime** | Node.js 20+ | open-source | local |
| **Package manager** | pnpm 10 | open-source | local |
| **Monorepo** | pnpm workspaces | open-source | local |
| **Backend framework** | Fastify 5 | MIT | local |
| **ORM + migrator** | Prisma 5 | Apache 2.0 | local |
| **Database** | PostgreSQL 16 | Docker image, free | `docker compose up -d db` |
| **Auth** | bcrypt + jsonwebtoken | MIT | local |
| **Mobile** | Expo SDK 52 + Expo Go | free dev client | local |
| **Mobile build** | Expo Go app on phone | free | local |
| **Web (admin)** | Vite 6 + React 18 | MIT | local |
| **Web routing** | React Router 7 | MIT | local |
| **Maps** | OpenStreetMap tiles | free (with attribution) | local |
| **Geocoding** | Nominatim public endpoint | free (≤ 1 req/s) | local |
| **Routing** | OSRM public endpoint | free (5 000 req/day) | local |
| **Payments (default)** | **BARIDI Mob (Algérie Poste RIP)** | the customers' own app | the real Algerian market |
| **Payments (dev)** | `fake-payment` mock | self | local |
| **Storage** | local disk (`services/api/storage/`) | self | local |
| **Real-time** | Socket.IO + @fastify/websocket | MIT | local |
| **Email** | Mailpit (axllent/mailpit) | MIT, Docker | `docker compose up -d mailpit` |
| **Push** | long-poll (every 5 s) + `console.log` | self | local |
| **Tests** | Vitest + Supertest + Playwright | MIT / Apache | local |
| **Logging** | pino + pino-pretty | MIT | local |
| **Linting** | ESLint (later, Phase 1.1) | MIT | local |
| **Formatting** | Prettier (later) | MIT | local |
| **Knowledge base** | Graphify (Tree-sitter + NetworkX) | MIT | local |

## 1. Docker compose

```yaml
# docker-compose.yml (excerpt)
services:
  db:
    image: postgres:16-alpine   # ~80 MB, free
  mailpit:
    image: axllent/mailpit:latest  # ~30 MB, free, web UI on :8025
```

## 2. Money: free

No Stripe account, no PCI scope, no chargebacks. The default payment method
is **Cash on Delivery** — the customer pays the rider in cash, the rider
settles via **BARIDI Mob** (Algérie Poste mobile payment, RIP). This is the
real Algerian market pattern; we built it first because it is what real
customers here use.

The `Stripe` adapter is stubbed behind the same `PaymentsService` interface
for Phase 5 cloud promotion; it's not the default.

## 3. Cloud promotions (optional, Phase 5)

| Concern | Cloud | Free tier |
|---|---|---|
| Auth | Clerk | 10 k MAU free |
| Maps | Google Maps Platform | $200/mo credit (~28 000 map loads) |
| Payments | Stripe | per-transaction, no monthly fee |
| Storage | Cloudflare R2 | 10 GB / mo + 1 M reads / mo free |
| Real-time | Ably | 200 concurrent + 6 M msg/mo free |
| Email | Resend | 3 000 / mo free |
| Postgres | Neon | 1 project, 0.5 GB free |
| API hosting | Fly.io | 3 shared VMs free |
| Mobile build | EAS Build | 30 builds/mo free |
| Web hosting | Vercel | hobby plan free |

## 4. Things that are NOT free (and we don't use them)

- ❌ Twilio (SMS) — we use email + push, not SMS in v1.
- ❌ Firebase Cloud Messaging — we use long-poll + console.log in Phase 1.
- ❌ Algolia / Meilisearch (search) — we use Postgres `ILIKE` in v1.
- ❌ Datadog / Sentry (observability) — pino + `/metrics` in Phase 4.
- ❌ Cloudinary (image CDN) — local disk + `expo-image` caching in Phase 1.
- ❌ SendGrid (email) — Mailpit in Phase 1, Resend in Phase 5.

## 5. Why this matters

- **Onboarding in 5 minutes:** `git clone && pnpm install && pnpm db:up && pnpm dev`.
- **No billing surprises.** The cloud bill is a business decision per adapter.
- **Reproducible builds.** No "works on my machine" because the cloud versions
  aren't required.
- **Junior-friendly.** A new contributor can run the entire platform without
  asking for credentials.

## 6. What this means for the build

The Phase 0 acceptance (`pnpm dev` boots, `/health` is 200) runs with **zero
external services**, in **under 2 minutes** on a developer laptop, on **any
OS** (Linux/macOS/Windows via WSL2).

The full [[../golden-path]] runs with the same stack — no API keys, no
Stripe account, no Google Maps key. The BARIDI Mob settlement step records
a reference number that the admin manually matches to the bank statement
(no BARIDI Mob public API exists for receiving transfers; this matches the
Uber / Yassir / Temtem pattern in Algeria).