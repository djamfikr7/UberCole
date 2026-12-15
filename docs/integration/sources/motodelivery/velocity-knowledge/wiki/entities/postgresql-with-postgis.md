---
tags: [database, postgresql, postgis, geospatial]
sources: [MotoBike Delivery App Bis.md, IMPLEMENTATION_STATUS.md, takeover-audit-2026-04-30]
created: 2026-04-29
updated: 2026-04-30
---

# PostgreSQL with PostGIS

Primary database — PostgreSQL 16 with PostGIS 3.4 extension on port 5432.

## Schema
3 migration files (41 tables):
- `001_init.sql` — core schema: users, profiles, orders, settlements, ratings, location_tracking
- `002_blueprint_schema.sql` — extended: subscriptions, wallets, fraud, incentives, ads, families, corporate
- `003_blueprint_gaps.sql` — fixes: cod_remitted_amount, delivery_photo_url, subscription_tier, indexes

## Key Indexes
- GiST on delivery_location, current_location, boundary (spatial queries)
- Composite on orders(customer_id, created_at), orders(status)
- Unique on daily_settlements(deliverer_id, settlement_date)
- Time-descending on location_tracking, zone_demand_history
- zone_demand_history is partitioned by RANGE on recorded_at

## Critical Findings

### Partition Gap (2026-04-30 audit)
- **zone_demand_history:** Partitions in 002_blueprint_schema.sql only cover Jan-Mar 2025. Any INSERT after 2025-03-31 will FAIL with "no partition found". See [[Takeover Audit 2026-04-30]] finding #6.
- **order_events:** Same partition gap. Only Jan-Mar 2025 partitions exist. Any INSERT after 2025-03-31 will FAIL. See [[Takeover Audit 2026-04-30]] finding #7.

### Seed Data Placeholder Hashes (2026-04-30 audit)
- `database/seeds/001_seed.sql` uses `'$2b$10$hash'` and `'$2b$10$YourHashedPasswordHere'` which are NOT valid bcrypt hashes
- Login with seed users will ALWAYS fail
- See [[Takeover Audit 2026-04-30]] finding #4

## Connections
- [[Backend API]] — all CRUD operations
- [[Matching Engine]] — geospatial dispatch via ST_DWithin
- [[ML Pipeline]] — env vars passed but not used in code
