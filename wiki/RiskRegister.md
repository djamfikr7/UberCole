---
title: Risk Register
status: draft
last_updated: 2026-07-11
---

# Risk Register

Identified risks with likelihood, impact, and mitigation. Reviewed quarterly.

---

## Risk Matrix

| Likelihood ↓ / Impact → | Low | Medium | High |
|------------------------|-----|--------|------|
| **High** | Yellow | Orange | Red |
| **Medium** | Green | Yellow | Orange |
| **Low** | Green | Green | Yellow |

---

## Technical Risks

### TR-001: Postgres Single Point of Failure (V1)

| | |
|-|----|
| Likelihood | Medium |
| Impact | High |
| Risk | Single primary DB outage = full platform outage |
| Mitigation | V1.5: Streaming replicas + automated failover (Patroni) |
| Owner | Backend Lead |

### TR-002: OSRM Routing Outage

| | |
|-|----|
| Likelihood | Medium |
| Impact | High |
| Risk | OSRM down → no route calculation, no trips |
| Mitigation | Valhalla fallback with circuit breaker; cached ~10 recent routes per driver |
| Owner | Maps Lead |

### TR-003: Photon Outage

| | |
|-|----|
| Likelihood | Low |
| Impact | Medium |
| Risk | Geocoding down → can't search |
| Mitigation | Fall back to Nominatim with rate-limited cache; show "search off" UX |
| Owner | Maps Lead |

### TR-004: Socket.IO Cluster Misfire

| | |
|-|----|
| Likelihood | Medium |
| Impact | High |
| Risk | Without Redis adapter, sockets only see nearest pod → event loss |
| Mitigation | Mandatory Redis adapter in production; tests for cross-pod broadcast |
| Owner | Backend Lead |

### TR-005: Cold Start Latency Spike

| | |
|-|----|
| Likelihood | Medium |
| Impact | Medium |
| Risk | First-call vite bundling / native modules slow |
| Mitigation | Pre-warmed workers; CDN for assets; isolate cold paths |

---

## Business Risks

### BR-001: Driver Supply Doesn't Meet Demand

| | |
|-|----|
| Likelihood | High |
| Impact | High |
| Risk | Insufficient drivers during peak hours |
| Mitigation | Surge multiplier; bonus programs; targeted recruitment |
| Owner | Operations Lead |

### BR-002: Fraudulent Driver Documents

| | |
|-|----|
| Likelihood | High |
| Impact | High |
| Risk | Fake license/insurance → regulatory & safety risk |
| Mitigation | Manual admin review; third-party KYC integration (V2); insurance API verification |
| Owner | Compliance |

### BR-003: Fraudulent Rider Accounts

| | |
|-|----|
| Likelihood | High |
| Impact | Medium |
| Risk | Multi-account abuse, fake promos |
| Mitigation | Phone verification (V1); device fingerprinting (V2); rate-limit promo redemption |

### BR-004: Regulatory Shift

| | |
|-|----|
| Likelihood | Medium |
| Impact | High |
| Risk | Local law requires license, data residency, etc. |
| Mitigation | Legal counsel; configurable per-region settings; data export tools |

### BR-005: Payment Fraud

| | |
|-|----|
| Likelihood | Medium |
| Impact | Medium |
| Risk | Stolen cards, fake cash claims |
| Mitigation | Stripe Radar (V2); driver-collected receipts; reconciliation jobs |

---

## Operational Risks

### OR-001: On-Call Coverage Gaps

| | |
|-|-|
| Likelihood | Medium |
| Impact | High |
| Risk | No one response to Sev 1 page |
| Mitigation | Backup on-call schedule; PD rotation supervision |

### OR-002: Single Dev Familiar with Module

| | |
|-|-|
| Likelihood | High |
| Impact | Medium |
| Risk | Bus factor = 1 for some modules |
| Mitigation | Code reviews enforce knowledge sharing; pair-program new features |

### OR-003: Documentation Drift

| | |
|-|-|
| Likelihood | High |
| Impact | Medium |
| Risk | Wiki + code diverge quietly |
| Mitigation | Wiki update is PR-blocking if contract changes; doc CI lint |

### OR-004: Test Coverage Erosion

| | |
|-|-|
| Likelihood | Medium |
| Impact | Medium |
| Risk | Tests deleted to ship, debt grows |
| Mitigation | Coverage thresholds CI gated |

---

## Security Risks

### SR-001: JWT Secret Leak

| | |
|-|-|
| Likelihood | Low |
| Impact | Critical |
| Risk | Signing secret leaked = all tokens forgeable |
| Mitigation | Encrypted env; rotation policy; immediate rotation on incident |
| Owner | Security |

### SR-002: Driver PII Leak

| | |
|-|-|
| Likelihood | Medium |
| Impact | High |
| Risk | Docs DB exposed = GDPR breach |
| Mitigation | Encrypted at rest + scoped RBAC; access logs; pen test (V2) |

### SR-003: Bot Account Creation

| | |
|-|-|
| Likelihood | High |
| Impact | Medium |
| Risk | Spam accounts consume resources, abuse promos |
| Mitigation | CAPTCHA at signup (V2); phone verification (V1); rate limit |

---

## Vendor Risks

### VR-001: Expo EAS Build Issues

| | |
|-|-|
| Likelihood | Medium |
| Impact | Medium |
| Risk | Build pipeline outage = can't release |
| Mitigation | Self-hosted fallback build with Fastlane; mirror to local |

### VR-002: Library EOL

| | |
|-|-|
| Likelihood | Medium |
| Impact | Medium |
| Risk | Prisma 5 EOL means no security patches |
| Mitigation | Version update policy; LTS upgrade track |

---

## Tracking

| Status | Count |
|--------|-------|
| Open high | x |
| Open medium | x |
| Open low | x |
| Mitigated | x |
| Accepted | x |

Updated at quarterly risk review.

## Related

- [[Security]]
- [[IncidentResponse]]
- [[Scalability]]
- [[Compliance]]
