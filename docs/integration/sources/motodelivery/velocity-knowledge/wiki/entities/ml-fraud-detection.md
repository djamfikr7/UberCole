---
tags: [ml, fraud, anomaly, detection]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# ML Fraud Detection

Python FastAPI on port 8001 — GPS anomaly detection and behavioral fraud scoring.

## Endpoints
- POST `/api/v1/ml/fraud/gps-anomaly` — check if route deviated
- POST `/api/v1/ml/fraud/score` — calculate fraud score
- POST `/api/v1/ml/fraud/chat-check` — scan message for phone/app patterns
- GET `/health`

## Current State: PARTIAL
- **Real feature:** Chat scanner regex detects Algerian phone formats and app references (WhatsApp, Viber, Telegram, etc.) in both Latin and Arabic script
- **Stub:** GPS deviation returns random value; all 5 fraud score components are random
- No database or model connections

## Gap
Only the regex chat scanner works. GPS anomaly scoring and behavioral scoring are synthetic.

## Critical Finding: Missing DB Environment Variables (2026-04-30)

The `ml-fraud` container in docker-compose has no `DB_NAME` or `DB_USER` env vars, so it cannot connect to [[PostgreSQL with PostGIS]] even if the code attempted to. See [[Takeover Audit 2026-04-30]] finding #5.
