---
title: "Glossary"
tags:
  - appendix
  - glossary
  - reference
  - ubar
created: 2026-06-21
type: reference
---

# 📖 Glossary — UBAR

> Plain-English definitions for every term used across this vault.

## 🧑‍🤝‍🧑 Roles

| Term | Definition |
|---|---|
| **Rider** | The passenger. Books a ride. |
| **Driver** | The supply. Operates a vehicle, accepts rides. |
| **Operator** | UBAR's internal staff (admin, ops, support). |
| **Client** | The customer who commissioned UBAR (the "Wakanda client"). |

## 🗺️ Geo Terms

| Term | Definition |
|---|---|
| **Pickup** | Where the rider will be when the driver arrives. |
| **Destination** | Where the rider wants to go. |
| **Cell** | A 5 km × 5 km geographic bucket used to partition realtime traffic. |
| **Haversine** | A formula for great-circle distance between two lat/lng points. |
| **Bounding box** | A rectangular lat/lng range used by Postgres `earth_box` for index scans. |

## 🚖 Trip Terms

| Term | Definition |
|---|---|
| **Ride request** | An INSERT into `rides` with `status='searching'`. |
| **Matching** | The system process of finding a driver for a ride request. |
| **Accept window** | The 10-second countdown shown to drivers before they can no longer accept. |
| **ETA** | Estimated time of arrival (in minutes), from Google Distance Matrix. |
| **Fare breakdown** | The list of base + per-km + per-min + surge + tip shown at trip completion. |
| **Surge** | A multiplier > 1.0 applied to base price when demand exceeds supply. |

## 🛠️ Tech Terms

| Term | Definition |
|---|---|
| **RLS** | Row Level Security. Postgres feature that restricts per-row SELECT/INSERT/UPDATE/DELETE based on a policy. |
| **Realtime** | Supabase's websocket broadcast layer, backed by Postgres CDC. |
| **CDC** | Change Data Capture. The mechanism that turns INSERTs/UPDATEs into realtime events. |
| **Edge Function** | A serverless Deno function running on Supabase's edge network. |
| **pg_cron** | Postgres extension for scheduled jobs. |
| **JWT** | JSON Web Token. Supabase's signed auth artifact. |
| **Realtime channel** | A logical pub/sub topic. UBAR uses one per cell. |
| **Service role** | Supabase's superuser Postgres role — bypasses RLS. **Never shipped.** |
| **Anon key** | Supabase's public REST key, scoped by RLS. Safe to ship. |
| **OTA** | Over-the-air. Expo's `expo publish` ships JS bundles without an app store update. |

## 💸 Pricing Terms

| Term | Definition |
|---|---|
| **Base fare** | The fixed fee for any ride, before distance/time. |
| **Per-km** | Variable fee for each km of trip distance. |
| **Per-min** | Variable fee for each minute of trip duration. |
| **Tier multiplier** | Premium for higher-end tiers (Priority 1.3×, Korra 1.6×). |
| **Surge multiplier** | Demand-driven multiplier (1.0 – 3.0). |
| **Cell** | Surge is per-cell, not global. |

## 🧪 Test Terms

| Term | Definition |
|---|---|
| **pgTAP** | A unit-testing framework for Postgres. |
| **pg_cron** | (Already above.) |
| **Maestro** | YAML-based E2E mobile test framework. |
| **Detox** | Grey-box E2E mobile test framework. |
| **MobSF** | Mobile Security Framework — static + dynamic analysis. |

## 🔗 Related

- [[../00-index/README|Home]]
- [[../90-appendix/02-raw-transcripts|Raw transcripts]]