---
tags: [blueprint, architecture, business-model, spec]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Blueprint Velocity Platform

**Source:** MotoBike Delivery App Bis.md
**Date ingested:** 2026-04-29
**Type:** comprehensive technical blueprint (483 lines, 19 sections)

## Summary

Velocity is a three-sided marketplace for motorbike-based last-mile delivery in emerging markets, optimized for Algeria. Built on the Uber marketplace model with COD-first architecture, self-hosted OpenStreetMap, AI-powered demand heat maps, tiered subscriptions, an in-app advertising marketplace, and a comprehensive fraud-prevention system.

## Key Claims

- COD-first with digital wallet fallback and secure liability tracking — daily deliverer fee clearance (not weekly)
- Offline-first architecture with encrypted local storage (SQLCipher AES-256-CBC) and conflict-resolving sync via vector clocks
- AI-driven predictive heat maps using Prophet + Gradient Boosting, OSRM route optimization, and fraud detection
- Multi-tier subscriptions: Customer Plus ($4.99/mo), Deliverer Pro/Elite ($9.99-$19.99/mo), Merchant SaaS Starter→Enterprise ($29-$299/mo)
- Self-hosted mapping stack (OSM, OSRM, Nominatim, TileServer GL) — zero API costs
- 11-state order machine with optimistic locking and comprehensive fallback scenarios (30+ documented)
- Integrated fraud prevention: off-app contact detection, GPS anomaly scoring, behavioral scoring with auto-suspension
- Gamified loyalty: Velocity Coins, streak bonuses, referral program, quest challenges, 4 loyalty tiers (Bronze→Platinum)
- Localized in Algerian Arabic (Darja) with French phonemes and RTL support
- 16 revenue streams: commissions (15-30%), subscriptions, surge pricing, ads (CPM/auction), priority delivery, payment markup, data API

## Entities Mentioned

- [[Velocity Platform]] — the overall platform/system
- [[Customer App]] — Flutter app for end customers
- [[Deliverer App]] — Flutter app for motorbike riders
- [[Merchant App]] — Flutter app for restaurants/stores
- [[Backend API]] — Node.js 20 + Fastify services
- [[Matching Engine]] — Go 1.22 sub-ms geospatial dispatch
- [[ML Pipeline]] — Python (Prophet, XGBoost, FastAPI)
- [[PostgreSQL with PostGIS]] — primary ACID + geospatial database
- [[Redis 7 Cluster]] — cache, Pub/Sub, BullMQ, geo indexes
- [[OSM Stack]] — OSRM, Nominatim, TileServer GL self-hosted
- [[Kong API Gateway]] — routes, rate-limiting, CORS
- [[Prometheus Grafana Jaeger Loki]] — monitoring and observability
- [[Kafka Flink Feast]] — streaming and ML feature pipeline

## Concepts Covered

- [[Three-Sided Marketplace Model]] — customer/deliverer/merchant with platform as intermediary
- [[COD Cash Flow Architecture]] — customer pays deliverer, deliverer settles daily with platform
- [[Order State Machine]] — 11 states with optimistic locking and audit logging
- [[Offline-First Architecture]] — SQLCipher local DB, vector clock sync, conflict resolution
- [[Fraud Prevention System]] — GPS anomaly, behavioral scoring, off-app contact prevention
- [[Incentives and Promotions Engine]] — coins, streaks, referrals, quests, loyalty tiers
- [[Business Model and Revenue Streams]] — 16 revenue sources across marketplace actors
- [[Localization Darja French]] — Algerian Arabic dialect with French phonemes, RTL
- [[Agentic Development Workflow]] — CLAUDE.md harness, parallel agents, contract-first
- [[Delivery Journey and Fallbacks]] — 30+ disruption scenarios with compensation rules
- [[Advertising Marketplace]] — second-price auction, quality scoring, CPM/CPC
- [[Subscription Tiers]] — Customer Plus, Deliverer Pro/Elite, Merchant SaaS plans
