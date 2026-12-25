---
status: draft
last_updated: 2026-07-11
title: Product Vision
---

# Product Vision

## Vision Statement

> **UberCole makes mobility universally accessible by giving communities an open, transparent, and fair ride-hailing platform they can trust and self-host.**

UberCole is a spec-first Uber clone designed to demonstrate how a full-stack, enterprise-grade ride-hailing platform can be built entirely with open-source infrastructure. It serves as both a production-ready template and a learning resource for engineering teams.

## Core Values

| Value | Principle |
|---|---|
| Openness | 100% open-source stack. No proprietary lock-in. |
| Transparency | Every decision, trade-off, and risk documented in this wiki. |
| Fairness | Drivers retain a configurable commission model. No opaque surge pricing for riders. |
| Privacy by Design | Location data is ephemeral. No permanent trip tracking. |
| Operability | Self-hostable in a single command (`docker compose up`). |

## Target Market

### Primary Audiences

1. **Emerging / Tier-2 cities** in regions underserved by Uber/Lyft — where high commission rates price out local drivers.
2. **Fleet operators** wanting to white-label a ride-hailing app without a licensing fee.
3. **Engineering teams** studying production system architectures (education, reference implementation).
4. **Local cooperatives / community transport** — non-profit mobility initiatives.

### Geographic Focus (MVP)

- **Single-city launch** with configurable geofence.
- Later expansion: South America, Southeast Asia, Eastern Europe.

## Competitive Positioning

| Dimension | Uber | Bolt | Lyft | Careem | DiDi | **UberCole** |
|---|---|---|---|---|---|---|
| Open Source | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Self-Hostable | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Commission Model | 25-30% | 15-25% | 20-28% | 15-20% | 18-25% | Configurable (5-20%) |
| Maps Provider | Private | Google | Google | Private | Private | OpenStreetMap |
| Data Ownership | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Payment Flexibility | Card-first | Card-first | Card-first | Card + Cash | Card + WeChat | Card + Cash + Wallet |
| Surge Transparency | ❌ | Partial | ❌ | Partial | ❌ | ✅ Shown to rider |
| Custom Branding | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| On-Prem Deployment | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

## Unique Selling Points

1. **Transparent surge pricing**: Surge multiplier is visible in-app, with a breakdown showing supply/demand ratio.
2. **Cash + Card + Wallet**: Equal first-class support for cash trips — critical for emerging markets.
3. **Self-hosted maps**: Entire gantry runs offline. No Tile API key costs.
4. **Configurable commission**: Operators set commission per city, per vehicle class.
5. **White-label ready**: Re-skin via theme config. No code changes needed for branding.

## 10-Year Vision

| Year | Milestone |
|---|---|
| 1-2 | MVP in production in 1 city. 1000+ trips/day. |
| 3-5 | Expand to 10 cities. Operator marketplace launches. |
| 5-10 | De-centralized operator federation. Multi-nation coverage. |

## North Star Metric

**Completed trips per day** — proxies retention, supply health, and customer value.

## Non-Goals (Implicit)

- UberCole will NOT bolt on ancillary services (food delivery, parcel) before V2.
- UberCole will NOT pursue a public token / DeFi angle.
- UberCole will NOT ship proprietary navigation providers.

## Related

- [[Overview]]
- [[Roadmap]]
- [[Business Rules]]
