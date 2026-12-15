---
tags: [advertising, auction, marketplace, monetization]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Advertising Marketplace

In-app advertising platform for merchants — sponsored listings and display ads.

## Placements
- Home banner, search sponsored, checkout upsell, push promo, category featured, sidebar

## Auction Model
- Second-price auction with quality/relevance scoring
- Bid strategies: CPM, CPC, CPA
- Merchant self-service campaign manager with performance analytics
- Daily metrics: impressions, clicks, conversions, spend, CTR, conversion_rate

## Current Status
Schema exists (ad_campaigns, ad_metrics tables in 002_blueprint_schema.sql). No auction logic, no serving engine, no campaign manager implemented.
