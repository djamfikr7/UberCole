---
tags: [ml, demand, forecasting, heatmap]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# ML Demand Forecast

Python FastAPI on port 8000 — predictive demand heat maps and zone classification.

## Endpoints
- POST `/api/v1/ml/demand/predict` — zone demand prediction
- POST `/api/v1/ml/heatmap/recommend` — deliverer heat map recommendations
- POST `/api/v1/ml/eta/predict` — ETA prediction
- GET `/health`

## Current State: STUB
Blueprint requires Prophet + Gradient Boosting (XGBoost). Implementation uses:
- Hardcoded base demand (15.0) with time-of-day multipliers
- Random noise (np.random.normal)
- Hardcoded Algerian zone coordinates
- No database or Redis connections

## Gap
No real ML models loaded. No data pipeline. Returns synthetic/non-deterministic results.

## Critical Finding: Port Conflict (2026-04-30)

Port 8000 conflicts with [[Kong API Gateway]] internal port 8000 in docker-compose. One of the two services will fail to start. See [[Takeover Audit 2026-04-30]] finding #12.

## Critical Finding: Partition Gap (2026-04-30)

The `zone_demand_history` table that feeds this service has partitions only covering Jan-Mar 2025. No data can be recorded after that date. See [[Takeover Audit 2026-04-30]] finding #6.
