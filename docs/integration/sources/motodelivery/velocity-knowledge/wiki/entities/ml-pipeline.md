---
tags: [ml, python, forecasting, fraud, recommendations]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# ML Pipeline

Python FastAPI services for demand forecasting, fraud detection, and recommendations.

## Services

| Service | Port | Purpose | Status |
|---|---|---|---|
| [[ML Demand Forecast]] | 8000 | Predictive 4-hour heat maps, zone classification, ETA | Stub (random data, no Prophet/XGBoost) |
| [[ML Fraud Detection]] | 8001 | GPS anomaly, chat phone-pattern detection, behavioral scoring | Partial (chat regex real, rest random) |
| [[ML Recommendations]] | 8002 | Collaborative-filtering + content-based merchant/product recs | Stub (hardcoded items, random scores) |

## Feature Store
[[Feature Store]] (Feast) defines 5 entities and 3 FeatureViews but is not connected to any service.

## Gap Analysis
- No Prophet, XGBoost, or TensorFlow models loaded (requirements.txt lists them but no imports in code)
- All services return synthetic/random data
- No PostgreSQL or Redis connections established despite env vars being passed
- Docker image is bloated with unused ML libraries
- Kafka/Flink streaming pipeline not implemented

## Critical Finding: Monolithic Dockerfile (2026-04-30)

A single Dockerfile builds all 3 ML services but each container runs only one (via command override). The `ml-fraud` container has no `DB_NAME` or `DB_USER` env vars in docker-compose, so it cannot connect to PostgreSQL. See [[Takeover Audit 2026-04-30]] finding #5.

## Critical Finding: Port Conflict (2026-04-30)

[[ML Demand Forecast]] port 8000 conflicts with [[Kong API Gateway]] port 8000 in docker-compose. One of the two services will fail to start. See [[Takeover Audit 2026-04-30]] finding #12.
