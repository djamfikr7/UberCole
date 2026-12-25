---
tags: [ratings, reputation, penalties, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Rating Service

Multi-source deliverer rating system with weighted aggregation and auto-suspension.

## Features
- `submitDelivererRating()` — record rating with tags (professional, fast, damaged_food...)
- `recalculateDelivererRating()` — weighted average with Bayesian smoothing (new deliverers start at 5.0)
- `getDelivererRatings()` — paginated rating history

## Auto-Suspension
At 10 penalty points (each rating <3 = 1 point), the deliverer is auto-suspended:
- Users table: status → 'suspended'
- Admin audit log: records auto-suspend with source='rating_service'

## Route
Used by `POST /api/v1/orders/:id/rate` in orders.js
