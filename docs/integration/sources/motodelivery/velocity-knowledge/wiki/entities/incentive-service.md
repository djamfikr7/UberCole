---
tags: [incentives, gamification, rewards, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Incentive Service

Rule-based engine for promotions, loyalty, and gamification. See [[Incentives and Promotions Engine]] for the full strategy.

## Features
- `assignWelcomeBonus()` — 2000 Velocity Coins on first order
- `processDailyStreak()` — escalating discounts for consecutive orders
- `processReferral()` — $3 credit for both parties + $2 per friend order
- `assignQuest()` / `updateQuestProgress()` — challenge tracking
- `issueVoucher()` — generate voucher codes
- `applyVoucher()` — redeem voucher against order
- `getActiveChallenges()` / `getRedemptionHistory()` — user queries
- `createIncentive()` — admin campaign creation

## Route
`POST /api/v1/incentives/*` at `backend/src/routes/incentives.js`
