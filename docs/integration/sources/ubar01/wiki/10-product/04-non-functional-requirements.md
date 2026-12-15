---
title: "Non-Functional Requirements"
tags:
  - product
  - requirements
  - nfr
  - performance
  - security
  - ubar
created: 2026-06-21
type: requirements
---

# 🛡️ Non-Functional Requirements — UBAR

> Quantitative + qualitative targets the system must meet. Each NFR has a measurement plan.

## ⚡ Performance

| NFR | Target | Measurement |
|---|---|---|
| **NFR-PERF-01** — App cold start to map | < 2.5 s on mid-range Android (Tecno/Infinix) | Firebase Performance / Sentry transaction. |
| **NFR-PERF-02** — Destination autocomplete p95 | < 800 ms | Custom event from client. |
| **NFR-PERF-03** — Driver inbound ride time-to-glass | < 1.5 s from INSERT in `rides` to UI render | Supabase Realtime latency log + frame timestamp. |
| **NFR-PERF-04** — Map FPS during pan/zoom | ≥ 50 FPS mid-range Android | `react-native-maps` profiling overlay. |
| **NFR-PERF-05** — Driver → rider match acceptance round-trip | < 2 s (10 s window minus 8 s of human reaction) | Log timestamp from `rides.status='accepted'` UPDATE. |

## 📈 Scalability

| NFR | Target |
|---|---|
| **NFR-SCALE-01** — Concurrent drivers online (single city) | 5,000 |
| **NFR-SCALE-02** — Concurrent active rides | 2,500 |
| **NFR-SCALE-03** — Realtime fan-out fan-in | 1 INSERT → 5,000 subscribers ≤ 1 s p95 |
| **NFR-SCALE-04** — DB rows in `rides` (3 yr retention) | 50 M |

> **Scaling lever:** Supabase Realtime broadcasts are scoped to subscribed channels. Drivers should subscribe to a geo-partitioned channel (e.g. `rides:lagos_ikeja`) rather than a global one.

## 🔒 Security

| NFR | Target |
|---|---|
| **NFR-SEC-01** — All DB access via RLS | 0 service_role keys shipped in apps |
| **NFR-SEC-02** — Secrets in `.env` are public-safe | Only anon Supabase key + Google Maps key |
| **NFR-SEC-03** — JWT session expiry | 1 h sliding, 30 d refresh |
| **NFR-SEC-04** — Driver location only visible to matched rider | RLS + scoped SELECT |
| **NFR-SEC-05** — TLS everywhere | TLS 1.2+ enforced; no cleartext fallbacks |

> **Out of scope MVP:** Mobile app attestation, certificate pinning, jailbreak/root detection.

## 🛡️ Reliability

| NFR | Target |
|---|---|
| **NFR-REL-01** — API availability | 99.5% monthly (MVP) |
| **NFR-REL-02** — Failed ride request recovery | Automatic retry once, then surface error toast |
| **NFR-REL-03** — Driver offline detection | Server marks driver offline after 60 s heartbeat miss |

## 📜 Compliance

| NFR | Target |
|---|---|
| **NFR-COMP-01** — GDPR right-to-erasure | `DELETE /users/:id` cascades via triggers |
| **NFR-COMP-02** — Data residency | Pin Postgres region to market (eu-west for EU) |
| **NFR-COMP-03** — Driver KYC docs storage | Encrypted at rest in Supabase Storage; ACL via signed URLs |

## 🌐 Internationalization

| NFR | Target |
|---|---|
| **NFR-I18N-01** — Currency localization | NGN default; switch to USD/EUR/INR via build flag |
| **NFR-I18N-02** — String externalization | All UI strings in `i18n/en.json`, `i18n/fr.json` |
| **NFR-I18N-03** — RTL readiness | Use logical CSS properties (margin-inline, etc.) |

## ♿ Accessibility

| NFR | Target |
|---|---|
| **NFR-A11Y-01** — Color contrast | WCAG AA (4.5:1 for text) |
| **NFR-A11Y-02** — Touch targets | ≥ 44 × 44 pt (iOS HIG) / 48 × 48 dp (Material) |
| **NFR-A11Y-03** — Screen reader labels | `accessibilityLabel` on every tappable |

## 🧑‍💻 Developer Experience

| NFR | Target |
|---|---|
| **NFR-DX-01** — `expo start` to running app | < 30 s on M1 Mac |
| **NFR-DX-02** — AI vibe-coding success rate | ≥ 80% of "scaffold a screen" prompts accepted without rewrite |
| **NFR-DX-03** — Type-safe schema | `supabase gen types typescript` runs in CI |

## 🔗 Related

- [[03-functional-requirements]]
- [[70-security/01-threat-model]]
- [[80-operations/01-observability]]