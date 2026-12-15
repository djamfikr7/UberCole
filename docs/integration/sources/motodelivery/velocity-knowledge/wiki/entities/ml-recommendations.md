---
tags: [ml, recommendations, collaborative-filtering]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md]
created: 2026-04-29
updated: 2026-04-29
---

# ML Recommendations

Python FastAPI on port 8002 — personalized merchant and product recommendations.

## Endpoints
- POST `/api/v1/ml/recommend/merchants` — recommended merchants for user
- POST `/api/v1/ml/recommend/products` — recommended products
- GET `/health`

## Current State: STUB
Blueprint requires hybrid collaborative-filtering + content-based.
Implementation:
- Hardcoded list of 5 merchants (Pizza Roma, Sushi Express, etc.)
- Hardcoded list of 5 products
- Random scores via np.random.uniform
- Random reason strings from 5 templates
- No user history, no embeddings, no ML model

## Gap
No actual ML. Pure mock with non-deterministic results.
