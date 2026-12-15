# Phase 5 — Cloud promotion (one adapter at a time)

> **Goal:** promote each local adapter to its cloud version, one at a time,
> each with its own acceptance test ([[../golden-path]] must still pass
> after every swap).

## The order (recommended)

| # | Promotion | Why first | Doc |
|---|---|---|---|
| 1 | `storage/local → s3` (Cloudflare R2) | Cheapest, lowest risk | [[../adapters/storage]] |
| 2 | `email/mailpit → resend` | Vendors need real emails | [[../adapters/email]] |
| 3 | `payments/fake → stripe` (optional, secondary to BARIDI) | Card payments are a market differentiator | [[../adapters/payments]] |
| 4 | `maps/osm → google` | Superior place data | [[../adapters/maps]] |
| 5 | `realtime/ws → ably` | Needed when going multi-instance | [[../adapters/realtime]] |
| 6 | `auth/local-jwt → clerk` | Touches users; biggest cutover | [[../adapters/auth]] |

**Rule:** only one adapter is ever "being promoted" at a time. Each promotion
is one PR. Each promotion has its own golden-path run. Each promotion is
reversible by flipping the env var back.

## Promotion procedure (per adapter)

1. **Provision the cloud resource** (Stripe account, Clerk project, R2 bucket,
   Ably app, Resend domain, Google Maps key).
2. **Capture secrets** in the platform's secrets manager (1Password / Doppler / Vault).
3. **Implement `cloud.ts`** mirroring `local.ts` one-for-one.
4. **Document env vars** in [[../reference/free-tools]] and `.env.example`.
5. **Deploy to staging.** Set the `<CONCERN>_TIER=cloud` + keys.
6. **Run the full [[../golden-path]] in staging.** All 16 steps must still pass.
   - The golden path exercises every adapter at least once.
   - If a step fails, **diagnose** (don't thrash). Common issues:
     - CORS allow-list missing the new domain.
     - Webhook signature mismatch (Stripe).
     - Map tile quota (Google).
7. **Smoke-test on prod** with a single internal user (the operator's account).
8. **Promote to prod.** Same env-var flip, secrets in the prod store.
9. **Keep `local.ts` intact.** Rollback = flip env var.
10. **Update [[../reference/glossary]]** if a new term was introduced.
11. **Update this page** with the date + any learnings.

## Adapter-specific notes

### 1. Storage → S3 / R2
- Layout mirrors local (`restaurants/<id>/<key>`, `dishes/<id>/<key>`).
- Signed URLs for private access.
- CORS on the bucket: `GET` from the mobile + admin origins.
- **Migration:** one-off script copies `services/api/storage/**` to the bucket.
  Keep serving from local for one deploy cycle, then cut over.

### 2. Email → Resend
- Verify a sending domain (e.g. `mail.uberchops.dz`).
- Switch `EMAIL_TIER=resend` + `RESEND_API_KEY`.
- Templates move from inline HTML to MJML (Phase 5.1) or React Email.

### 3. Payments → Stripe (secondary to BARIDI)
- Stripe is **optional** for the Algerian market. BARIDI Mob / COD remains
  the default; Stripe is the "card payment" alternative.
- After promoting:
  - Enable the card option in [[../screens/customer/08-checkout]].
  - Wire `POST /payments/webhook` with raw-body signature verification.
- The BARIDI Mob path is unaffected — it's a different tier.

### 4. Maps → Google
- Switch `MAPS_TIER=google` + `GOOGLE_MAPS_KEY`.
- The `MapsService` interface is unchanged; only the impl swaps.
- Mobile's MapView component swaps tile URL automatically via the adapter.

### 5. Realtime → Ably
- Needed for multi-instance API deployments (sticky sessions don't scale).
- Each room becomes an Ably channel.
- The interface is unchanged.

### 6. Auth → Clerk (biggest cutover)
- Local `User` rows persist (FK relations stay intact).
- Clerk becomes the source of truth for credentials + sessions.
- A one-time **forced re-login** is required (existing JWTs are invalidated).
- Migration runbook:
  1. Cut a maintenance window (low-traffic hour).
  2. Flip `AUTH_TIER=clerk` + set `CLERK_*` keys.
  3. The next login goes through Clerk; old JWTs 401.
  4. Users see "Please log in again" — fine for v1, document it.

## What does NOT change in Phase 5

- The data model stays the same (Postgres is still Postgres, just on Neon).
- The wiki stays the same. The contracts don't move; only the impls do.
- The [[../golden-path]] doesn't change. It's the single definition of "done".
- The screens don't change (except [[../screens/customer/08-checkout]] lights
  up the card option when Stripe is enabled).

## Deployment (when you choose to deploy)

| Surface | Free tier | Recommended |
|---|---|---|
| Postgres | Supabase free / Neon free | Neon |
| API | Fly.io free tier | Fly.io |
| Mobile | EAS Build free quota | EAS Build |
| Admin | Vercel free / Netlify free | Vercel |
| Storage | Cloudflare R2 free (10 GB / mo) | R2 |
| Email | Resend free (3 000 / mo) | Resend |
| Realtime | Ably free (200 concurrent) | Ably |
| Auth | Clerk free (10 k MAU) | Clerk |
| Maps | Google $200/mo credit | Google |

All have generous free tiers. You can run the entire platform free until
you have real Algerian-market traffic.

## Cross-links

- [[../adapters/index|../adapters/]] — the per-adapter pages
- [[../adapters/storage]], [[../adapters/email]], [[../adapters/payments]], [[../adapters/maps]], [[../adapters/realtime]], [[../adapters/auth]]
- [[../reference/free-tools]]
- [[../specs/adapters]] — the tier-flip pattern