# Adapters — the tier-flip pattern

> **Every external concern has a free local default and a cloud promotion step.**
> The promotion is a single env var flip. The interface is stable.
> This page is the **map** of all adapters; see the per-adapter pages for
> implementation details.

## 0. The pattern

```
packages/adapters/<concern>/
├── interface.ts        ← the contract; only this is imported by the rest of the codebase
├── local.ts            ← free, offline implementation (Phase 1 default)
├── cloud.ts            ← paid, hosted implementation (Phase 5; stubbed until promoted)
└── index.ts            ← reads <CONCERN>_TIER env var, exports the right one
```

The rest of the codebase imports the **interface + the index**:
```ts
import { Payments } from '@uberchops/adapters/payments';
import type { PaymentsService } from '@uberchops/adapters/payments/interface';
```

Never imports a concrete adapter. This is what makes the tier swap safe.

## 1. Inventory

| Concern | Local (default) | Cloud (Phase 5) | Env var | Doc |
|---|---|---|---|---|
| Auth | Local JWT (bcrypt + HS256) | Clerk | `AUTH_TIER=local\|clerk` | [[../adapters/auth]] |
| Maps | OSM tiles + Nominatim + OSRM | Google Maps Platform | `MAPS_TIER=local\|google` | [[../adapters/maps]] |
| Payments | **BARIDI Mob (COD)** + fake-payment | Stripe | `PAYMENTS_TIER=baridi\|fake\|stripe` | [[../adapters/payments]] |
| Storage | Local disk (`services/api/storage/`) | S3 / Cloudflare R2 | `STORAGE_TIER=local\|s3` | [[../adapters/storage]] |
| Realtime | Socket.IO in-process | Ably / Pusher | `REALTIME_TIER=local\|ably` | [[../adapters/realtime]] |
| Email | Mailpit (local SMTP) | Resend / Postmark | `EMAIL_TIER=local\|resend` | [[../adapters/email]] |

Global fallback: `UBERCHOPS_TIER=local\|cloud` sets every `<CONCERN>_TIER` if
the per-concern one is unset.

## 2. Promotion checklist (per adapter)

When you're ready to promote a single adapter to its cloud version:

1. **Provision the cloud resource.** Create the Stripe account, Clerk project,
   Cloudflare R2 bucket, Ably app, Resend domain, Google Maps key. Capture
   the API keys in the platform's secrets manager (Phase 5).
2. **Implement `cloud.ts`.** Mirror the `interface.ts` methods one-for-one.
   Keep method signatures identical to `local.ts`.
3. **Add the env vars** to `.env.example` (uncomment) and the platform's
   secrets store. Document the required IAM scopes.
4. **Flip the env var** for one environment (e.g. staging). Set
   `<CONCERN>_TIER=cloud` and provide the keys.
5. **Run the [[../golden-path]] in staging.** All 16 steps must still pass.
6. **Promote to prod.** Same env-var flip, secrets in the prod store.
7. **Keep `local.ts` intact.** The cloud impl is additive; rollback = flip
   the env var back.
8. **Update [[../reference/glossary]]** if a new term was introduced.
9. **Update [[../phases/5-cloud-promotion]]** with the date and any learnings.

**Rule:** only one adapter is ever "being promoted" at a time. Parallel
promotions multiply risk and obscure regressions.

## 3. Why this is senior engineering

- **Reversibility.** A flip of one env var reverts. No DB migration. No data
  loss. No downtime longer than a process restart.
- **Testability.** The local impl is deterministic and offline. Tests don't
  need network or paid accounts.
- **Optionality.** Each cloud promotion is a business decision ("do we need
  Google Maps' superior place data?"), not a forced step.
- **Cost control.** The free local tier is forever-free. The cloud bill is
  pay-for-what-you-use and you decide when to start paying for each one.
- **Junior-friendly onboarding.** A new contributor can clone, `pnpm dev`,
  and have the entire platform running with zero external accounts.

## 4. Anti-patterns to avoid

- ❌ Importing the concrete adapter (`from '@uberchops/adapters/payments/baridi'`)
  from a route. Routes import the index only.
- ❌ Reading the env var inside a route. The adapter's `index.ts` is the only
  place that reads `<CONCERN>_TIER`.
- ❌ Cloud-only features in the interface. The interface describes the
  intersection of what both impls can do; the concrete impls add methods via
  optional chaining (`Payments.confirmCash?.(...)`).
- ❌ Coupling two adapters. They share the env-var convention but never call
  each other.
- ❌ Multi-adapter promotions in one release. Roll back one feature at a time.