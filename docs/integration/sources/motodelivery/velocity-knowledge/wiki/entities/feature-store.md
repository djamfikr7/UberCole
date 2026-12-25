---
tags: [ml, feast, features, data-pipeline]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Feature Store

Feast feature store configuration — not yet connected to any service.

## Configuration
- 5 entities: customer, deliverer, merchant, zone, order
- 3 FeatureViews: customer_stats, deliverer_performance, zone_demand
- 3 FeatureServices grouping views for different consumers
- References Parquet files at `data/features/*.parquet` (not generated)

## Gap
- Not imported by any Python API service
- No data ingestion pipeline to populate features
- Parquet files don't exist
- Possible Feast API compatibility issue (Feature vs Field)

## Location
`ml/feature_store/feature_store.py`
