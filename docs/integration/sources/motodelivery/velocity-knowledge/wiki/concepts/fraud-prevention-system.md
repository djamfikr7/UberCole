---
tags: [fraud, security, gps, behavioral-scoring]
sources: [MotoBike Delivery App Bis.md]
created: 2026-04-29
updated: 2026-04-29
---

# Fraud Prevention System

Multi-layered fraud detection combining GPS anomaly detection, behavioral scoring, and off-app contact prevention.

## Layers

### 1. Off-App Contact Prevention
- Masked proxy numbers for all customer-deliverer calls; real numbers never exposed
- In-app chat replaces direct messaging; phone-number-like patterns flagged
- Abnormal call patterns (long duration, frequent) trigger review
- Implemented in: [[Fraud Service]] chat scanner (regex-based) + communication_logs table

### 2. GPS-Based Anomaly Detection
- Route deviation: >500m off planned path for >3 min → silent alarm
- Extended stop: >10 min within 200m of drop-off without marking delivered → escalation
- Return visit frequency: >3 visits to same address within a week → collusion alert
- Ghost delivery: GPS at delivered >200m from delivery pin → immediate dispute + payment freeze
- Implemented in: [[ML Fraud Detection]] (currently stub — random data)

### 3. Behavioral Fraud Scoring
- Deliverer fraud score (0-100): aggregates cancellation ratio, COD mismatches, GPS flags, complaints
- **Score >60:** restricted to digital-payment orders only
- **Score >80:** temporary suspension, manual review
- Customer fraud score similarly computed for excessive refunds/disputes

### 4. Incentivized Honesty
- Customers reporting off-app contact earn 500 Velocity Coins (~$2)
- Deliverers with 90-day clean score get "Trusted Rider" badge + 1% commission reduction
