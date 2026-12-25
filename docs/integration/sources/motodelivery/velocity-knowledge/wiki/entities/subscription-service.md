---
tags: [subscriptions, billing, saas, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Subscription Service

Manages 8 subscription plans across 3 roles. See [[Subscription Tiers]] for plan details.

## Features
- `subscribe()` — activate a plan for a user
- `getSubscription()` — query current active subscription
- `cancelSubscription()` — terminate a subscription
- `checkAndRenewSubscriptions()` — admin cron trigger for renewals

## Plans
8 plans defined in SUBSCRIPTION_PLANS config:
- customer_plus_monthly ($4.99), customer_plus_annual ($49.99)
- deliverer_pro ($9.99), deliverer_elite ($19.99)
- merchant_starter ($29), merchant_growth ($79), merchant_pro ($199), merchant_enterprise ($299)

## Route
`POST /api/v1/subscriptions/*` at `backend/src/routes/subscriptions.js`

## Note
Prices are in USD in the service but the platform currency is DZD.
