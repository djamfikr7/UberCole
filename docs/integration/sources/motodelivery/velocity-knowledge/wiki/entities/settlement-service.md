---
tags: [settlement, cod, reconciliation, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Settlement Service

Daily settlement engine for deliverer COD reconciliation and platform fee calculation.

## Features
- `processDailyClearance()` — batch-process all deliverers for a date
- `processDelivererSettlement()` — per-deliverer: calculate COD collected, net earnings (base + distance bonus + surge), platform fees, amount due

## Calculations
- Base earnings: $0.50 per delivery
- Distance bonus: $0.10 per km
- Surge bonus: remainder of deliverer_earnings
- Amount due to platform: total COD collected - net earnings

## Route
Used internally by deliverers earnings endpoint. Admin bulk-clear via `POST /api/v1/admin/settlements/bulk-clear`.
