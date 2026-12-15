---
title: "UBAR — Knowledge Base"
tags:
  - index
  - ubar
  - ride-sharing
  - knowledge-base
created: 2026-06-21
type: index
---

# 🚖 UBAR — Knowledge Base

> **UBAR** ("Wakanda client Uber clone") — the complete specification, requirements, and engineering playbook for a real-time ride-sharing platform, reverse-engineered from a 2-part YouTube build and elevated to a senior-engineer spec.

This vault is structured for **[Raindrop.io](https://raindrop.io)** ingestion, **[Obsidian](https://obsidian.md)** graph browsing, and ordinary Markdown readers. Every page is a single source of truth, linked both ways.

---

## 🗂️ Vault Map

| Folder | What lives here |
|---|---|
| `00-index/` | This README + project spine. Start here. |
| `10-product/` | Vision, personas, JTBD, success metrics, scope. |
| `20-architecture/` | System diagrams, service boundaries, decision records. |
| `30-rider-app/` | The rider/passenger mobile app: screens, flows, states. |
| `40-driver-app/` | The driver mobile app: screens, flows, states. |
| `50-backend/` | Supabase schema, realtime, edge functions, integrations. |
| `60-data/` | Domain model, state machines, pricing formulas, analytics. |
| `70-security/` | AuthN/AuthZ, RLS, key management, threat model. |
| `80-operations/` | Observability, runbooks, deployment, scaling. |
| `90-appendix/` | Glossary, references, raw transcripts. |

---

## 🔗 Spine — Read in Order

```mermaid
graph LR
  A[00 · Index] --> B[10 · Product Brief]
  B --> C[20 · Architecture]
  C --> D[30 · Rider App]
  C --> E[40 · Driver App]
  C --> F[50 · Backend]
  C --> G[60 · Data Model]
  D --> F
  E --> F
  F --> H[70 · Security]
  F --> I[80 · Operations]
```

| # | Doc | TL;DR |
|---|---|---|
| 1 | [[10-product/01-vision-and-mission\|Vision & Mission]] | Why UBAR exists, who it serves. |
| 2 | [[10-product/02-personas\|Personas]] | Ada (rider) + Tunde (driver) archetypes. |
| 3 | [[10-product/03-functional-requirements\|Functional Requirements]] | FR-01 … FR-42 — every behavior the system must do. |
| 4 | [[10-product/04-non-functional-requirements\|Non-Functional Requirements]] | Perf, reliability, privacy, scale targets. |
| 5 | [[10-product/05-acceptance-criteria\|Acceptance Criteria]] | Gherkin scenarios per epic. |
| 6 | [[20-architecture/01-system-overview\|System Overview]] | One diagram, three actors, six flows. |
| 7 | [[20-architecture/02-tech-stack\|Tech Stack]] | What we use and *why*. |
| 8 | [[20-architecture/03-realtime-architecture\|Realtime Architecture]] | How rider requests reach drivers. |
| 9 | [[20-architecture/04-decision-records\|ADRs]] | Trade-offs we made. |
| 10 | [[30-rider-app/01-screen-inventory\|Rider Screens]] | All 13 screens, with mocks. |
| 11 | [[30-rider-app/02-rider-flows\|Rider Flows]] | Book, ride, pay, rate. |
| 12 | [[40-driver-app/01-screen-inventory\|Driver Screens]] | All 11 screens, with mocks. |
| 13 | [[40-driver-app/02-driver-flows\|Driver Flows]] | Go online, accept, navigate, complete. |
| 14 | [[50-backend/01-supabase-schema\|Supabase Schema]] | Tables, columns, types, indexes. |
| 15 | [[50-backend/02-rls-policies\|RLS Policies]] | Every `CREATE POLICY`, explained. |
| 16 | [[50-backend/03-realtime-setup\|Realtime Setup]] | Channels, triggers, broadcasts. |
| 17 | [[50-backend/04-google-maps-integration\|Google Maps Integration]] | Distance Matrix, Places, Directions. |
| 18 | [[60-data/01-state-machines\|State Machines]] | Ride, Driver, Payment lifecycles. |
| 19 | [[60-data/02-pricing-engine\|Pricing Engine]] | Surge formula, edge cases. |
| 20 | [[70-security/01-threat-model\|Threat Model]] | STRIDE; mitigations per asset. |
| 21 | [[80-operations/01-observability\|Observability]] | Logs, metrics, traces. |
| 22 | [[90-appendix/01-glossary\|Glossary]] | UBAR ↔ Uber ↔ industry terms. |
| 23 | [[90-appendix/02-raw-transcripts\|Raw Transcripts]] | Source-of-truth YouTube transcripts. |

---

## 📦 Source Material

| Artifact | Location |
|---|---|
| **Video 1 transcript** (Rider app build) | `/.transcripts/__EQCL3g2J8/transcript.md` |
| **Video 2 transcript** (Driver app build) | `/.transcripts/KEx-ZJYK17o/transcript.md` |
| **Mobile screen mockups** (PNG) | `/screens/*.png` (24 images) |
| **Screen generator source** | `/screens/generate_screens.py` |
| **This wiki** | `/wiki/**/*.md` |

---

## 🛠️ Engineering Stack (one-liner)

> **React Native + Expo + TypeScript** (two apps, one codebase per app) on top of **Supabase** (Postgres + Auth + Realtime + Storage) and **Google Maps Platform** (Places, Directions, Distance Matrix). Stateful clients, server-authoritative logic, RLS as the security perimeter.

---

## ✅ What "Done" Looks Like (MVP)

- [ ] Rider can sign up, log in, see a map of their location.
- [ ] Rider can search a destination (autocomplete via Google Places).
- [ ] Rider sees a route polyline, distance, ETA, and price for 3+ ride tiers.
- [ ] Rider can request a ride → status `searching` in Supabase.
- [ ] Driver goes online → row in `drivers` with `is_available = true`.
- [ ] Driver within 3–5 km receives the request in realtime via Supabase channel.
- [ ] Driver sees a 10-second countdown; first to **Accept** wins.
- [ ] Both apps show the matched trip and a live route.
- [ ] Either party can cancel; state machine guards every transition.
- [ ] Rider rates driver; trip history persists.

---

## 🚧 Out-of-Scope (MVP, but on the roadmap)

- [ ] Multi-stop trips
- [ ] Driver-side surge bidding
- [ ] Split fare / corporate billing
- [ ] Scheduled rides (cron + DB queue)
- [ ] In-trip SOS / live location share
- [ ] iOS / Android native builds (currently Expo Go / OTA only)
- [ ] End-to-end tests (Detox / Maestro)

---

*Last updated: 2026-06-21 · Senior engineering review by UBAR Platform Team*