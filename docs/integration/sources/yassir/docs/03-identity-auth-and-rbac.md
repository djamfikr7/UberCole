# 03 · Identity, Authentication & Role Model

> **Verdict up front:** Yassir uses **phone-number-first, OTP-based authentication** with **app-scoped role
> separation** (one binary per role) and almost certainly **RBAC at the service edge plus attribute
> conditions on city / country / KYC tier**. There is no public evidence of OAuth/OIDC federation for
> consumers, no SSO for enterprise users, and no self-serve role management. `[E/I]`

## 1. Evidence base

| Observation | What it proves | Tag |
|---|---|---|
| `delivery.yassir.com/auth`: "enter your phone number… we'll send a verification code" | Consumer identity = phone + OTP | `[E]` |
| `POST https://mobility-app.yassir.com/auth` observed twice on load/submit | Auth is a **same-origin Next.js server action**, not a separate API host | `[E]` |
| `firebaseinstallations` + `exchangeRecaptchaEnterprise` before auth | **Firebase App Check with reCAPTCHA Enterprise** gates OTP requests | `[E]` |
| localStorage `_grecaptcha`, IndexedDB `firebase-app-check-database` | Client-side attestation state persists per device | `[E]` |
| `/api/configuration/countries/otp-enabled` | OTP availability is **per-country configuration** | `[E]` |
| Zendesk: "Once you have entered your cellphone number, a One Time Pin (OTP) will be sent… enter the 6 numbers" | 6-digit OTP, phone-first signup | `[E]` |
| Separate binaries for rider / driver / courier / merchant / cash agent | Role is encoded in the **client**, not a runtime role switcher | `[E]` |
| Driver signup at `chauffeur.yassir.com` requires car ownership + ≥2-year licence + document upload | Differentiated onboarding with KYC gating | `[E]` |
| Merchant onboarding at `express.yassir.io/restaurant/registration` | Separate merchant lifecycle | `[E]` |
| Cash-agent app `com.yatechnologies.fs.agent` | A distinct privileged financial role exists | `[E]` |
| `Yassir Business` dashboard with budget control per employee | Enterprise tenancy + delegated admin | `[E]` |
| Driver app pays monthly commission in-app | Money movement permission scoped to partner role | `[E]` |
| No public `/oauth`, `/authorize`, `.well-known/openid-configuration` on consumer hosts | No consumer OIDC federation *exposed* | `[E]` (absence) |
| APK constants: `/pub/b2c/rider/authentication/ng-v1/{request-pin,check-pin}` and the same pair under `/pub/b2c/driver/` | **Phone → PIN/OTP pair per audience**, `/pub/` = unauthenticated, `ng-v1` = the new auth generation | `[E]` |
| APK constant `/pub/b2c/driver/auth` + a `ACCOUNTKIT_SCREEN` route in the driver app | A **legacy AccountKit/Facebook** path still ships as fallback | `[E]` (string) / `[I]` (role) |
| APK: session read from Keychain and assigned to `Authorization` verbatim | **Raw token, no `Bearer` prefix**; session lives in the platform keystore | `[E]` |
| APK constant `/b2c/common/devices/add-info` | Device registration is a first-class call (push + attribution + trust) | `[E]` |
| Web bundle calls `one-user.yassir.io/api/auth/{tokens/refresh,one-user/profile,one-user/authenticate}` | **Identity is a dedicated service**, not the BFF: the same-origin `POST /auth` is a façade over `one-user` | `[E]` strings / `[I]` execution |
| Driver build gates its status screen behind Google Play Integrity (`StatusViewModel.shouldBlockPlayIntegrity`, `handleGooglePlayIntegrityBottomSheet`); rider ships PairIP | **Device/app integrity is a precondition for operating**, layered on top of the token — an additional trust signal beyond phone OTP | `[E]` |

## 2. Authentication flows

### 2.1 Consumer (rider) — OTP

```
POST /v1/auth/otp/request   { phone, country_code, locale, device_fingerprint, app_id }
   → 202 { challenge_id, expires_in: 60, retry_after: 30, channel: "sms"|"whatsapp" }

POST /v1/auth/otp/verify    { challenge_id, code, device_fingerprint }
   → 200 { access_token, refresh_token, expires_in, user, roles: ["rider"], wallet_tier, market }

POST /v1/auth/refresh       { refresh_token }        → rotated pair
POST /v1/auth/logout        { refresh_token }        → 204 (revoke device session)
```

`[I]` for exact paths; `[E]` for the mechanism. Design notes:

- OTP length 6, single-use, TTL ~60s, resend cooldown ~30s.
- OTP is delivered over SMS with WhatsApp fallback (cost + deliverability in the Maghreb).
- **App Check precedes the request**: the client obtains a reCAPTCHA Enterprise token and exchanges it at
  `content-firebaseappcheck.googleapis.com` before calling auth. This is a stronger posture than captcha-on-UI. `[E]`
- **OTP is market-gated** (`countries/otp-enabled`), which implies some markets use an alternative flow. `[E/I]`
- Phone numbers are normalized to **E.164**; the same human can exist in two markets with two accounts.
- Signup and login are the same endpoint (no password ever exists) — this is the right choice for the market
  and removes an entire credential-stuffing class.
- A rider's account is **not** automatically a driver account. Driver status is a separate, verified identity
  linked to the same phone. `[I]`

**Observed on the mobile binaries `[E]`** — the reconstruction above should be read against these constants:

```
POST https://api.yassir.io/public/api/v1/pub/b2c/rider/authentication/ng-v1/request-pin
POST https://api.yassir.io/public/api/v1/pub/b2c/rider/authentication/ng-v1/check-pin
POST https://api.yassir.io/public/api/v1/pub/b2c/driver/authentication/ng-v1/request-pin
POST https://api.yassir.io/public/api/v1/pub/b2c/driver/authentication/ng-v1/check-pin
POST https://api.yassir.io/public/api/v1/pub/b2c/driver/auth          (legacy AccountKit path)
```

So the shipped flow is **phone + 6-digit code** at the `-pin` pair, under a per-audience namespace, with the
`/pub/` prefix marking the only endpoints reachable before a token exists. Whether a **PIN** (as distinct from a
one-time code) is also enrolled is not determinable from constants alone. `[E/I]`

**And on web** the browser bundle calls a separate identity host after login
(`one-user.yassir.io/api/auth/tokens/refresh`, `/one-user/profile`, `/one-user/authenticate`). The same-origin
`POST /auth` observed earlier is therefore the BFF's door, not the identity owner: token rotation and profile reads
go straight to `one-user`. That service is the natural home for the session/device revoke capability that `05` §2.7
flags as missing. `[E]` endpoints / `[I]` topology.

### 2.2 Driver / courier — OTP + KYC state machine

```
signup(phone, name, city, has_car, licence_years ≥ 2)
  → upload(licence, vehicle registration, insurance, ID, vehicle photos)
  → review(pending) → approved | rejected(reason) → training → active
```

Documents are the real authentication here: the account is only *authorized* to accept trips after KYC
approval, and capability may be further narrowed by vehicle class, city and service tier. `[E]` for the
documents; `[I]` for the state machine.

### 2.3 Merchant — OTP + business verification

Merchant registration is a separate funnel from consumer signup. A store is a **tenant**, not a user: one
owner may operate multiple stores, and staff need delegated, narrower access. The current merchant app
appears single-operator (no visible staff management), which is a scaling limit. `[E]` (no staff UI in store
metadata) / `[P]` (add staff roles).

### 2.4 Cash agent — highest-privilege consumer-facing role

An agent performs cash-in / cash-out against a float, which means:
- Per-agent float limits and daily velocity caps.
- Customer identity capture above thresholds (KYC tiering).
- Tamper-evident receipts and reconciliation.
- Dual control for float top-ups. `[I]` standard for agent banking; implementation unverified.

### 2.5 Corporate / Business — tenancy + delegated admin

`Yassir Business` exposes a fleet dashboard with budget control. The natural model is:

```
Organization (tenant)
├── org_admin        → billing, members, policies, cost centers
├── fleet_manager    → assign drivers/vehicles, approve rides
├── approver         → approve out-of-policy trips
└── employee         → book within policy, view own history
```

`[I]` for role names; `[E]` for the existence of budget control and employee monitoring.

### 2.6 Internal staff (support, ops, finance, risk)

Not publicly observable. Any platform at this scale necessarily has an internal console with powerful
impersonation and refund abilities. `[I]` The security-critical recommendation is in §7.

## 3. Session & token model (reconstructed)

| Property | Design | Rationale |
|---|---|---|
| Access token | JWT, ~15 min, signed asymmetrically | Stateless verification at the edge |
| Refresh token | Opaque, rotating, 30–90 days, bound to device | Detect token theft via reuse detection |
| Claims | `sub`, `roles[]`, `market`, `city_ids[]`, `kyc_tier`, `wallet_tier`, `app_id`, `device_id`, `amr` | Enables ABAC without extra lookups |
| Revocation | Per-device session list + global revoke | Lost-phone scenario is the #1 support case |
| Step-up | Re-OTP for wallet debit above threshold, phone change, payout account change | Limits SIM-swap blast radius |
| Transport | **Observed:** raw token in `Authorization` on mobile (`react-native-keychain` → header, no scheme) · **Proposed:** `Bearer` + `HttpOnly; Secure; SameSite` cookie on the web BFF | XSS vs CSRF trade-off per channel |

`app_id` in the claims is the quiet hero: it lets one identity service issue tokens that are **only valid for
the rider API surface** even if a driver app is somehow pointed at the consumer gateway. `[P]`

**Device trust sits above the token `[E]`.** The current driver build blocks the status screen behind a Google Play
Integrity bottom sheet when the verdict fails (`StatusViewModel`), and the rider carries PairIP anti-tamper. So the
real session chain on mobile is `phone OTP → token → integrity verdict → operational access`: an unattested device
cannot simply reuse a stolen token. The reconstruction's `amr`/`device_id` claims are the right place to model the
same idea on the server side. `[P]`

## 4. Role catalog

| Role | Client | Scope | Privileged actions | Notes |
|---|---|---|---|---|
| `rider` | Rider app / web | Self | Book, cancel, pay, rate, top up | Default role on signup |
| `rider_plus` | Rider app | Self + dependents | Book for family, manage saved places | `[P]` family accounts |
| `driver` | Driver app | Self + assigned trips | Go online, accept/decline, start/complete, collect cash | Verified identity |
| `driver_fleet` | Driver app | Fleet-scoped | Same, under fleet policy | `[I]` |
| `courier` | Courier app | Self + assigned deliveries | Accept, pick up, deliver, proof-of-delivery | Separate binary |
| `merchant_owner` | Merchant app | Store tenant | Menu, pricing, hours, accept orders, payouts | KYC'd business |
| `merchant_staff` | Merchant app | Store, limited | Accept/prepare orders | `[P]` missing today |
| `cash_agent` | Agent app | Agent outlet | Cash-in/out, float, customer KYC | Highest-risk role |
| `org_admin` | Business web | Organization | Members, budgets, invoices | `[P]` explicit |
| `fleet_manager` | Business web | Organization | Vehicles, drivers, approvals | `[I]` |
| `employee` | Business web / rider | Self, in-policy | Book within policy | `[I]` |
| `support_agent` | Internal | Ticket-scoped | View trip, refund ≤ limit, contact driver | Must be audited |
| `ops_dispatcher` | Internal | City | Reassign, cancel, incentivize | High blast radius |
| `risk_analyst` | Internal | Market | Freeze wallet, flag account | Four-eyes for unfreeze |
| `finance_ops` | Internal | Market | Payouts, reconciliations, adjustments | No PII beyond need |
| `city_manager` | Internal | City | Pricing, zones, promos, supply targets | Time-boxed grants |
| `platform_admin` | Internal | Global | Role grants, feature flags | Break-glass only |

## 5. Permission matrix (abridged)

Legend: **F** full · **W** write/own · **R** read · **A** approve · **–** none.

| Resource | rider | driver | courier | merchant | agent | org_admin | support | finance | admin |
|---|---|---|---|---|---|---|---|---|---|
| `ride:quote` | W | R | – | – | – | R | R | – | R |
| `ride:trip` | W (own) | W (assigned) | – | – | – | R (org) | R (ticket) | R | R |
| `ride:dispatch` | – | – | – | – | – | – | – | – | W |
| `order:food` | W (own) | – | W (assigned) | W (store) | – | R (org) | R | R | R |
| `catalog:menu` | R | – | R | W | – | – | R | – | W |
| `wallet:balance` | R | R | R | R | R | R (org) | R (masked) | R | R |
| `wallet:debit` | W (self) | – | – | – | W (customer, capped) | – | W (refund ≤ limit) | W | W |
| `wallet:payout` | – | R (own) | R (own) | R (own) | R (own) | – | – | W | W |
| `kyc:document` | W (own) | W (own) | W (own) | W (business) | W (customer) | – | R (redacted) | – | R |
| `pricing:rule` | – | – | – | – | – | – | – | – | W |
| `promo:campaign` | – | – | – | W (own store) | – | – | – | – | W |
| `support:ticket` | W (own) | W (own) | W (own) | W (own) | W (own) | W (org) | W | R | W |
| `org:member` | – | – | – | – | – | W | R | R | W |
| `audit:log` | – | – | – | – | – | R (org) | – | R | R |

Full machine-readable version: [`harness/rbac.yaml`](../harness/rbac.yaml).

## 6. Attribute-based conditions

RBAC alone cannot express the real rules. The model needs attributes:

```yaml
# example policies (illustrative, [P])
- id: wallet.debit.limit
  effect: allow
  role: [rider, cash_agent]
  action: wallet:debit
  condition:
    all:
      - subject.wallet_tier >= required_tier(amount)
      - amount <= daily_limit(subject.kyc_tier)
      - subject.market == resource.market
      - subject.amr contains "otp" if amount > 5000

- id: trip.read.support
  effect: allow
  role: support_agent
  action: ride:trip:read
  condition:
    - resource.ticket_id in subject.open_tickets
    - audit.reason required

- id: pricing.write
  effect: allow
  role: city_manager
  action: pricing:rule:write
  condition:
    - subject.city_ids contains resource.city_id
    - now() < subject.grant_expires_at
```

| Attribute | Source | Used for |
|---|---|---|
| `market` / `city_ids` | profile + assignment | Data residency, pricing authority |
| `kyc_tier` | verification service | Wallet limits, payout eligibility |
| `wallet_tier` | ledger + risk | Debit ceilings, cash-in methods |
| `app_id` / `device_id` | client attestation | Token audience restriction, fraud |
| `org_id` | business membership | Tenant isolation |
| `grant_expires_at` | admin grant | Time-boxed ops privileges |
| `risk_score` | fraud engine | Silent step-up, hold, block |

## 7. Threats and controls

| Threat | Vector | Control | Priority |
|---|---|---|---|
| **SIM swap** | Port number, receive OTP, drain wallet | Step-up biometric/PIN for money movement, number-change cooling period (72h), alert on SIM change | P0 |
| **OTP bombing / SMS toll fraud** | Automated OTP requests to premium ranges | Per-number and per-IP rate limits, device attestation (Play Integrity / App Attest), captcha on anomaly | P0 |
| **Account takeover via support** | Social engineering an agent | No password reset by support; ticket-scoped impersonation with customer-visible banner; four-eyes for wallet | P0 |
| **Agent fraud / float manipulation** | Fake cash-out receipts | Receipt hash chain, daily reconciliation, velocity caps, mystery shopping | P0 |
| **Refund abuse** | Repeated "food never arrived" | Proof-of-delivery geofence + photo, risk scoring, refund budget per account | P1 |
| **Driver account sharing** | Multiple drivers, one verified identity | Face check at shift start (liveness), device binding, trip-face sampling | P1 |
| **Insider data access** | Support reads celebrity trips | Field-level masking, purpose-bound access, immutable audit log | P1 |
| **Cross-tenant leakage (Business)** | Org A sees Org B invoices | Row-level security keyed on `org_id`, tenant-scoped tokens | P1 |
| **Token theft on rooted devices** | Malware reads storage | Keystore/Keychain + attestation, short access TTL, refresh rotation with reuse detection | P2 |

## 8. Assessment

| Dimension | Current (inferred) | Target | Gap |
|---|---|---|---|
| Consumer auth | Phone OTP, no password | Same + passkeys for repeat devices | Low |
| Role model | Role-by-app, coarse | RBAC + ABAC with explicit permission strings | **Medium** |
| Enterprise identity | Dashboard + budgets | Full tenancy, SSO (SAML/OIDC), SCIM | **High** |
| Staff access | Unknown, likely broad | Just-in-time grants, four-eyes, immutable audit | **High** (assumed) |
| Step-up auth | Unknown | Risk-based, mandatory above thresholds | **High** |
| Delegation | None visible | Merchant staff, family accounts, fleet roles | **Medium** |
| Developer access | None public | OAuth2 client-credentials + scoped API keys | **High** (opportunity) |

## 9. Recommended migration `[P]`

1. **Introduce a permission vocabulary** (`domain:resource:action`) and map existing app roles onto it — no
   user-visible change, immediate auditability.
2. **Move authorization to a policy decision point** (Cedar/OPA) fed by token claims + resource attributes.
   Keep enforcement in each service (PEP) so a compromised BFF cannot bypass it.
3. **Add enterprise SSO** (OIDC first, SAML for large accounts) — a hard requirement to sell Yassir Business
   to banks, telcos and multinationals already on the customer logo wall.
4. **Ship a support console with guardrails**: scoped impersonation, visible banner to the customer, reason
   codes, and automatic review of any wallet adjustment above threshold.
5. **Publish a security page** (encryption, data residency, incident SLA). Trust is a feature in this market,
   and it is currently unclaimed by any local competitor. `[P]`
