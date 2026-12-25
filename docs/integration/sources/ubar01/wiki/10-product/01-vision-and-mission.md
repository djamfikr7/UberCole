---
title: "Vision & Mission"
tags:
  - product
  - vision
  - mission
  - ubar
created: 2026-06-21
type: brief
---

# 🌟 Vision & Mission — UBAR

> **Codename:** UBAR · *"The Uber clone you can ship in a weekend"*

## 🎯 Mission Statement

> **UBAR exists to give any solo developer or small team a production-grade blueprint for building a real-time, two-sided ride-sharing marketplace — without sacrificing the architecture that makes Uber feel like magic.**

## 🧭 Vision Statement

> **In 36 months, become the canonical reference architecture for ride-sharing apps, used by every bootcamp grad and freelance dev building their first gig-economy MVP.**

## 📐 Product Principles

| # | Principle | What it means in practice |
|---|---|---|
| 1 | **Two-sided, not one-app-fits-all** | Riders and drivers get tailored UX, but share a backend. |
| 2 | **Server-authoritative state** | Clients render; Supabase + RLS decide truth. |
| 3 | **Realtime over polling** | Sub-second fan-out; never `setInterval` for fresh data. |
| 4 | **Mobile-first** | RN + Expo; iOS + Android from one TS codebase. |
| 5 | **Cost-aware MVP** | Supabase free tier + Google Maps free credit must cover demo scale. |
| 6 | **Surge is a backend problem** | Pricing lives in a serverless function, not the client. |

## 🏆 North-Star Metric

> **Weekly completed trips per active driver** — proxy for marketplace liquidity.

Secondary metrics:
- Rider request → driver acceptance (median seconds)
- Rider 30-day retention
- Driver weekly hours online

## 🌍 Scope Boundaries

### In scope (MVP)
- One city / region at a time.
- Cash + card payment (mocked payment provider).
- Single passenger per trip.
- 3 ride tiers (UberX / Priority / Korra).

### Out of scope (MVP)
- Multi-city orchestration.
- Driver earnings payouts (Stripe Connect).
- In-trip navigation turn-by-turn (handled by OS maps).
- Driver background checks & onboarding flows (assume pre-verified).
- Ratings of riders by drivers (one-way only).

## 🧑‍🤝‍🧑 Stakeholders

| Role | Who | Cares about |
|---|---|---|
| Riders (passengers) | 18–55, urban, smartphone-native | Price, ETA, safety. |
| Drivers (supply) | 25–60, vehicle owner or rented | Earnings per hour, idle time. |
| **Client** | "Wakanda client" (per the YouTube brief) | Speed-to-market, demoability. |
| **Engineering team** | Solo dev + AI coding assistant | Architectural clarity, vibe-coding ergonomics. |
| **Compliance** | Legal / regulatory | Data retention, KYC, geo-data sovereignty. |

## 📅 Target Release Cadence

| Milestone | Target |
|---|---|
| MVP demo (rider + driver, 1 city) | 8 weeks |
| Soft launch (1 city, 100 drivers) | 16 weeks |
| Public launch (1 country, 3 cities) | 36 weeks |

---

## 🔗 Related

- [[02-personas]]
- [[03-functional-requirements]]
- [[20-architecture/01-system-overview]]