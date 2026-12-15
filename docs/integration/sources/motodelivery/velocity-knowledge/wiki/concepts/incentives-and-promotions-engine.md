---
tags: [incentives, gamification, loyalty, rewards]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Incentives and Promotions Engine

Rule-based engine that listens to order/loyalty events and issues vouchers/coins automatically. A/B testing controlled through feature flags.

## Customer Incentives
- **Welcome Bonus:** 2000 Velocity Coins (~$8) after first order
- **Daily Streak:** consecutive orders unlock escalating discounts (free delivery on day 7)
- **Flash Sales:** time-limited group discounts pushed via notification
- **Referral Program:** both parties get $3 credit; referrer earns $2 for each of friend's first 3 orders
- **Loyalty Tiers:** Bronze → Silver → Gold → Platinum, granting permanent delivery discounts

## Deliverer Incentives
- **Quest Challenges:** "Complete 10 deliveries between 18:00-21:00, earn extra $5"
- **Referral Recruitment:** $15 after recruited rider completes 20 orders
- **Rating-Based Commission Discount:** ≥4.8 rating for month → 2% reduced platform take
- **Top Performer Badges:** public profile badge + priority heat map access for top 10% weekly

## Merchant Incentives
- **Sponsored Promo Slots:** auctioned; high-volume merchants get free featured listing
- **Data-Driven Discounts:** AI suggestions to boost orders

## Implementation
- Service: [[Incentive Service]] at `backend/src/services/incentiveService.js`
- Route: POST `/api/v1/incentives/*`
- Tables: incentives, user_challenges, reward_redemptions, customer_profiles (reward_points, streak_days)
