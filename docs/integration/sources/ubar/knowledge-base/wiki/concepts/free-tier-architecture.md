---
tags: [concept, ops, free-tier, supabase, expo, vercel, netlify, limits, budget]
sources: [youtube-tutorial-yumya.md]
created: 2026-06-21
updated: 2026-06-21
---

# Free-Tier Architecture

[[Ubar]] runs entirely on free tiers in v1.0: [[Supabase]] free plan, Expo free plan, Vercel/Netlify free plan for the admin web app, Sentry free tier for mobile error monitoring. This page documents the limits that matter and the expected usage that keeps us inside them.

See also: [[Supabase]], [[Ubar]] G-07 and NFR-11, [[SPECIFICATION]] NFR-11 / §10 (open questions), [[Cash on Delivery in Algeria]] (no Stripe fees to budget for).

## Why this is a goal

Goal G-07 ([[SPECIFICATION]] §2.1): *"Free-tier sustainability — entire stack runs on Supabase free tier + Expo free tier + Vercel/Netlify free tier for admin."* Goal G-07 is a business constraint: a small Algerian shop cannot absorb $100–$500/mo in platform fees before they have any customers. The architecture has to be cheap to run for the first 6 months at minimum.

The good news: the Yumya tutorial ([[youtube-tutorial-yumya]]) demonstrated the entire flow on Supabase's free tier, so we have evidence the ceiling is high enough for a v1.0 pilot.

## Limits and expected usage

| Layer | Resource | Free limit | Ubar expected (v1.0 pilot) | Headroom |
|---|---|---|---|---|
| Supabase | Database size | 500 MB | ~50 MB at launch; ~150 MB at 50k orders | ~3× |
| Supabase | Auth MAU | 50,000 | ≤ 5,000 (NFR-11) | 10× |
| Supabase | Storage | 1 GB | ~500 MB for ~2k product images @ ~250 KB | 2× |
| Supabase | Realtime concurrent connections | 200 | ~50 admin + ~150 mobile at peak | OK |
| Supabase | Realtime messages | 2 M / month | < 200k at 500 orders/day | 10× |
| Supabase | Edge Function invocations | 500,000 / month | ~15k / month at 500 orders/day | 30× |
| Supabase | Edge Function CPU time | 10 s / invocation (free) | < 1 s / invocation | 10× |
| Supabase | Egress | 5 GB / month | ~3 GB / month with image delivery | OK |
| Expo | EAS Build minutes | 5,500 / month (free) | ~300 / month (2 builds / day) | 18× |
| Expo | OTA updates | 1,000 / month (free) | ~30 / month (1 / week) | 30× |
| Vercel / Netlify | Bandwidth | 100 GB / month | ~10 GB / month | 10× |
| Vercel / Netlify | Builds | 6,000 min / month | ~120 min / month | 50× |
| Sentry | Mobile errors | 5,000 events / month | ~500 / month | 10× |
| Sentry | Source maps | 1 GB | < 50 MB | 20× |

**Bottom line:** every limit has at least 2× headroom over NFR-11 (5,000 MAU, 500 orders/day). The first limit we are likely to hit is **Realtime concurrent connections at 200** if a flash sale or a viral post lands simultaneously; the mitigations are documented below.

## Constraints imposed by the free tier

These are real limits we have to design around, not just keep an eye on.

| Constraint | Impact | Mitigation |
|---|---|---|
| **No cron in free tier** | The 90-day soft-delete purge (NFR-10) cannot use `pg_cron`. | Run the purge from a manual `supabase functions invoke` from CI weekly, or upgrade only this feature to Pro. |
| **Edge Function cold start up to ~500 ms** | First `place_order` after idle is slower than subsequent ones. | Show a brief "Confirmation…" spinner; the user already expects a wait. |
| **Realtime ceiling of 200 concurrent** | Cannot scale past ~200 simultaneously connected clients. | For v1.0 pilot, document the ceiling in the runbook. Long-term: Supabase Pro ($25/mo) raises this to 500 with no code change. |
| **No built-in image transformation** | Mobile downloads full-resolution product images. | Client-side `Image` resize via Expo `Image` props. CDN resize is a v1.1 candidate. |
| **500 MB DB cap** | Long-term, must purge `order_status_history` older than X years (after legal retention). | A scheduled Edge Function invoked from CI; NFR-10 already documents the 90-day product purge. |
| **Auth email rate limit** | Password-reset email throttling. | Document in ops runbook; rate-limited per-email in any case. |

## What is excluded from the free tier (and intentionally not used)

- **Stripe** — replaced by [[Cash on Delivery in Algeria]]. No payment-processor fees at all.
- **SendGrid / Mailgun for transactional email** — Supabase Auth's email templates handle auth emails (signup confirmation, password reset) inside the free tier.
- **Cloudinary / Imgix** — image upload goes directly to Supabase Storage; resize is client-side.
- **Sentry paid features** — performance tracing and session replay are off; errors-only in v1.0.

## Scaling plan (post-v1.0)

| Trigger | Upgrade path | Estimated cost |
|---|---|---|
| > 5,000 MAU or DB > 400 MB | Supabase Pro | $25 / month |
| > 200 Realtime concurrent | Supabase Pro (raises to 500) | included |
| Need scheduled jobs | Supabase Pro (unlocks `pg_cron`) | included |
| Need CDN image resize | Cloudflare Images or Imgix | ~$5–$20 / month |
| Need transactional SMS | Twilio / Unifonic / local Algerian SMS provider | variable (DZD per SMS) |
| Want push notifications | Expo Push (still free tier for the count we expect) | $0 |

The architecture is designed so that **each upgrade is a configuration change, not a rewrite.** No application code changes when moving from free to Pro on Supabase.

## Cost-saving consequences in the design

- **No background workers** — every long-running concern is a cron invoked from CI or an Edge Function triggered by a Postgres notification.
- **Lean schema** — no per-row audit columns that aren't read; no JSONB blobs that bloat backups. (See [[SPECIFICATION]] §6 for the schema we committed to.)
- **Cached reference data** — `wilayas` and `communes` (`[[Wilaya-Commune]]`) are fetched once per session on the mobile app via TanStack Query with a long `staleTime`.
- **No pre-rendered marketing pages** — the mobile app is the marketing surface; the admin has no public pages.

## Related

- [[Supabase]] — the largest component of the free-tier plan.
- [[Ubar]] — G-07 and NFR-11 define the target.
- [[Architecture Overview]] — how each free tier fits in the system.
- [[SPECIFICATION]] NFR-11, §2.1 G-07.
