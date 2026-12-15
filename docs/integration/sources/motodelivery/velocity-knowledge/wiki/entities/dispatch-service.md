---
tags: [dispatch, matching, scoring, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Dispatch Service

Deliverer selection algorithm using multi-factor scoring.

## Scoring Factors
- **Rating:** higher rated deliverers get priority
- **Distance:** proximity to pickup via PostGIS ST_DWithin
- **Tier:** platinum > gold > silver > bronze (performance tier)
- **Penalty points:** fewer penalties = higher score
- **Online status:** only online deliverers eligible

## Features
- `findBestDeliverer()` — score and rank nearby deliverers
- `notifyDeliverers()` — emit order:new WebSocket events to top candidates

## Usage
Imported by socket.js but methods not currently called (dispatch handled inline).
