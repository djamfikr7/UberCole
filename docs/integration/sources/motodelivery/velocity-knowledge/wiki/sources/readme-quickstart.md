---
tags: [readme, quickstart, development, setup]
sources: [README.md]
created: 2026-04-29
updated: 2026-04-29
---

# README Quickstart

**Source:** README.md (200 lines)
**Date ingested:** 2026-04-29
**Type:** developer onboarding document

## Summary

Quickstart guide for setting up and running the Velocity platform locally. Covers architecture diagram, features per app, tech stack, Docker Compose setup, seed users, and development commands.

## Seed Users
| Role | Phone | Password |
|---|---|---|
| Admin | +255700000001 | admin123 |
| Customer | +255733333331 | password123 |
| Deliverer | +255722222221 | password123 |
| Merchant | +255711111111 | password123 |

Note: Phone numbers are Tanzanian format (+255) but platform targets Algeria (+213).

## Quick Commands
- `docker-compose up -d` — start all services
- `cd backend && npm run dev` — backend dev mode
- `cd customer_app && flutter run` — customer app
- `cd deliverer_app && flutter run` — deliverer app
- `cd admin_dashboard && npm run dev` — admin dashboard

## Architecture
3 Flutter apps → Backend API (Node.js/Express) → PostgreSQL+PostGIS / Redis / OSM Maps
