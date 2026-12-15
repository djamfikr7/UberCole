---
tags: [fraud, security, behavioral-scoring, backend-service]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Fraud Service

Fraud prevention and security monitoring. See [[Fraud Prevention System]] for the full strategy.

## Features
- `getFraudScore()` — retrieve current fraud score for a user
- `calculateFraudScore()` — compute deliverer or customer fraud score
- `calculateDelivererFraudScore()` — aggregates penalty_points, cancellation ratio, COD mismatches
- `calculateCustomerFraudScore()` — aggregates refund ratio, dispute count
- `logSecurityEvent()` — record security events with severity and metadata
- `logCommunication()` — store masked call/chat logs
- `detectPhonePattern()` — regex-based phone number detection in chat

## Route
`POST /api/v1/fraud/*` at `backend/src/routes/fraud.js`
- GET `/score/:userId` — admin fraud score lookup
- GET `/my-score` — self score check
- POST `/security-event` — log event
- POST `/communication-log` — log masked communication

## Auto-actions
Score >60: restricted to digital-payment orders only. Score >80: temporary suspension.
