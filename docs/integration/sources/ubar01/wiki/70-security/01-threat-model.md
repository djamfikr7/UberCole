---
title: "Threat Model"
tags:
  - security
  - threat-model
  - stride
  - ubar
created: 2026-06-21
type: spec
---

# 🛡️ Threat Model — UBAR

> STRIDE per asset. Each threat has a likelihood, impact, and mitigation. This is the basis of every security review for the platform.

## 🎯 STRIDE legend

| Letter | Meaning |
|---|---|
| **S**poofing | Impersonating a user or service |
| **T**ampering | Mutating data in transit or at rest |
| **R**epudiation | Denying an action without proof |
| **I**nfo disclosure | Leaking data to unintended parties |
| **D**enial of service | Knocking the service over |
| **E**levation of privilege | Gaining more power than granted |

## 🧱 Asset Map

| Asset | Owner | Lives in |
|---|---|---|
| **Rider PII** (name, phone, location history) | Supabase | `public.profiles`, `public.rides` |
| **Driver PII** (name, license, vehicle, location) | Supabase | `public.profiles`, `public.drivers`, `driver_heartbeats` |
| **JWT auth tokens** | Supabase | Client-side `AsyncStorage` |
| **Surge multipliers** | Supabase | `public.city_surge` |
| **API keys** (Google Maps) | Mobile app | `.env` (baked into bundle) |
| **Realtime channel access** | Supabase | Postgres CDC + Phoenix |

## ⚔️ Threats

### T-01 — Spoofed `auth.uid()` in RLS check *(Spoofing, Med)*
- **Attack:** Modify a Supabase client to send a forged JWT and SELECT another rider's rides.
- **Mitigation:** All RLS policies use `auth.uid()` from the verified JWT. The JWT is signed by Supabase's GoTrue; the public key is published. Forgery requires the private key (server compromise).
- **Residual:** None for MVP. Re-verify at every release.

### T-02 — Driver accepts on behalf of another driver *(Spoofing, Med)*
- **Attack:** Two devices with the same Supabase session.
- **Mitigation:** Single active session per `auth.users.id` — enforce on the server via `pg_notify` on duplicate logins.
- **Residual:** Marginal; in MVP we just rely on the rarity.

### T-03 — Tampering with `rides.price` after creation *(Tampering, High)*
- **Attack:** A malicious rider modifies the price in their local cache and replays a request to `UPDATE rides SET price = 100`.
- **Mitigation:** RLS `WITH CHECK` on UPDATE — `auth.uid() = rider_id` — blocks direct UPDATE of price. Price is **immutable** after insertion.
- **Residual:** Mitigated. Spot-check tests in `tests/rls_rides.sql`.

### T-04 — Repudiation of cancel events *(Repudiation, Med)*
- **Attack:** Rider denies canceling the ride; charges are disputed.
- **Mitigation:** Every transition writes a row to `ride_events` (audit log) with `actor_id = auth.uid()` and timestamp.
- **Residual:** None.

### T-05 — Driver location leak before match *(Info disclosure, High)*
- **Attack:** A rider queries `driver_heartbeats` to track a specific driver.
- **Mitigation:** RLS on `driver_heartbeats` allows SELECT only by the driver themselves.
- **Residual:** After `accepted`, the matched rider needs the driver location. We expose it via a narrow RLS policy:
  ```sql
  create policy "Rider reads driver heartbeats during active ride"
    on public.driver_heartbeats for select to authenticated
    using (
      exists (
        select 1 from rides r
        where r.driver_id = (select user_id from drivers where id = driver_id)
          and r.rider_id = auth.uid()
          and r.status in ('accepted','arrived','started')
      )
    );
  ```

### T-06 — Mass scraping of available drivers *(Info disclosure, Med)*
- **Attack:** A bot signs up as a rider and periodically SELECTs `drivers WHERE is_available = true`.
- **Mitigation:** RLS still allows this for legitimate counts, but rate limit SELECTs via Postgres `statement_timeout` and an Edge Function proxy.
- **Residual:** Adds 100 ms overhead.

### T-07 — DoS via Realtime channel storm *(DoS, Med)*
- **Attack:** A malicious rider creates 1000 INSERTs on `rides` in 10 s.
- **Mitigation:** Rate limit INSERTs at the Edge Function: max 1 non-terminal ride per rider.
- **Residual:** Misuse can still hit realtime.

### T-08 — Surge gaming via mass INSERTs *(Elevation of privilege, High)*
- **Attack:** Attacker inserts rides to artificially raise surge for a competitor's cell.
- **Mitigation:** (1) Edge Function rate limit INSERTs per `auth.uid()`. (2) `cell_demand_supply()` excludes INSERTs from same `auth.uid()` within 10 s. (3) Anomaly detector in Edge Function flags unusual demand spikes.
- **Residual:** Reduce, not eliminate.

### T-09 — Stolen JWT from a rooted device *(Info disclosure, High)*
- **Attack:** Malware extracts JWT from `AsyncStorage`.
- **Mitigation:** 1 h access-token TTL; refresh tokens are stored in Keychain (iOS) / Keystore (Android). Biometric prompt for sensitive operations (future).
- **Residual:** Med — a stolen refresh token can last 30 days.

### T-10 — API key abuse from extracted APK/IPA *(Tampering, Med)*
- **Attack:** Reverse-engineer the app, extract `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, abuse it.
- **Mitigation:** Per-app restrictions (bundle ID, SHA1). Daily quota. Alerts.
- **Residual:** Quota hit stops attack; cost is the leak.

### T-11 — Tampering with the surge calculation *(Tampering, High)*
- **Attack:** Attacker writes a row to `city_surge` directly.
- **Mitigation:** RLS denies all writes except via the `service_role` used by the Edge Function. Client never writes to `city_surge`.
- **Residual:** Edge Function compromise.

### T-12 — Driver self-assigning a fake ride *(Elevation, High)*
- **Attack:** Driver INSERTs a row in `rides` with `rider_id = themselves` and accepts it.
- **Mitigation:** RLS on INSERT requires `rider_id = auth.uid()`. Combined with check on `profiles.user_type='rider'`, drivers can't INSERT.
- **Residual:** None.

## 🔐 Defense in Depth

```
Layer 1: TLS everywhere (Supabase + Google)
Layer 2: Restricted API keys
Layer 3: JWT auth (1 h TTL, 30 d refresh)
Layer 4: Postgres RLS (default deny)
Layer 5: Server-side triggers (state machine guards)
Layer 6: Edge Function rate limiting
Layer 7: Audit log (ride_events)
```

## 🧪 Security Test Cadence

| Test | Tool | Frequency |
|---|---|---|
| RLS policy coverage | pgTAP | CI on every PR |
| OWASP top 10 mobile | MobSF | Monthly |
| Penetration test | (Outsourced) | Quarterly |
| Dependency CVEs | npm audit, GitHub Dependabot | Daily |

## 🚨 Incident Response

| Severity | Page | MTTA | MTTR |
|---|---|---|---|
| Sev-1 (PII leak, RCE) | SMS + phone tree | 15 min | 4 h |
| Sev-2 (auth bypass) | Slack on-call | 30 min | 24 h |
| Sev-3 (UX risk) | Slack | 4 h | 1 week |

## 🔗 Related

- [[50-backend/02-rls-policies]]
- [[80-operations/01-observability]]