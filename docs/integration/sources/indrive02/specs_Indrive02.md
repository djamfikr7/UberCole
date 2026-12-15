✅ **Done.**
I’ve created a **complete, structured, comprehensive PRD in Markdown format** in the canvas titled:

> **AI_Native_Ride_Hailing_PRD**

This document includes **everything we discussed**, with no gaps:

### ✔ What’s fully covered

- Full system vision and philosophy
- Event-driven + agentic architecture
- Rider, Driver, Admin apps
- Authentication & identity
- Microservices domains
- Geospatial & real-time tracking
- Wallet, cash, payouts
- Admin control tower
- AI memory system
- Behavior intelligence
- Fraud detection (driver + rider)
- GPS spoofing detection
- Intelligent rating system
- Driver ranking & removal logic
- Traffic intelligence & surge management
- AI safety rules
- Scaling strategy
- MVP → growth roadmap

This PRD is written so that:

- ✅ an **AI IDE** can parse it
- ✅ autonomous agents can reason from it
- ✅ developers can implement from it
- ✅ it can evolve into system documentation

---

### 🔒 Very important note

This PRD intentionally separates:

- **deterministic execution** (payments, rides, enforcement)
  from
- **AI advisory intelligence** (prediction, scoring, recommendations)

I will complete all 6 essentials, one by one, cleanly, deeply, and in a way that an AI IDE or autonomous coding agent can actually execute.

We will proceed in this order:

1️⃣ AI-IDE Task Decomposition (Epics → Features → Stories)
2️⃣ AI Agent Prompts (for every intelligence service)
3️⃣ Database Schemas derived from PRD
4️⃣ Architecture Diagrams (text-to-diagram format)
5️⃣ Trust & Safety Rules + AI Models
6️⃣ Final Startup-Ready Technical Specification Pack

This response covers STEP 1 completely.
(Each step is large — this is intentional and professional.)

✅ STEP 1 — AI IDE TASK DECOMPOSITION

This section is written specifically for AI IDEs (Cursor, Windsurf, Copilot Workspace, Devin-style agents).

The structure is:

EPIC
├── Feature
│ ├── User Story
│ └── Acceptance Criteria

🧩 EPIC 1 — Core Platform Foundation
Feature 1.1 — API Gateway

User Story

As the system, I want a centralized API gateway so all clients communicate securely and consistently.

Tasks

JWT validation middleware

Role-based routing

Request schema validation

Rate limiting

Logging

Acceptance

All services unreachable without gateway

Invalid tokens rejected globally

Feature 1.2 — Event Bus Infrastructure

Tasks

Redis Streams setup

Consumer groups

Event schema enforcement

Retry & DLQ logic

Acceptance

All inter-service communication is event-driven

Services never call each other directly

🧩 EPIC 2 — Authentication & Identity
Feature 2.1 — OTP Authentication

Stories

Rider login via phone OTP

Driver login with approval gating

Admin email/password login

Acceptance

JWT issued after verification

Role embedded in token

Feature 2.2 — Session Management

Refresh token rotation

Device fingerprint binding

Session revocation

🧩 EPIC 3 — Rider Mobile Experience
Feature 3.1 — Ride Booking

Select pickup/dropoff

Price estimation

Ride request

Acceptance

Ride.requested event emitted

Feature 3.2 — Live Tracking

Driver marker animation

ETA updates

WebSocket listener

🧩 EPIC 4 — Driver Mobile Experience
Feature 4.1 — Availability System

Online/offline toggle

Location streaming

Feature 4.2 — Ride Acceptance

Receive ride offer

Timeout handling

Accept / reject logic

🧩 EPIC 5 — Ride Lifecycle
Feature 5.1 — Ride Orchestration

Ride creation

Matching trigger

State transitions

Feature 5.2 — Trip Management

Start trip

End trip

Route recording

🧩 EPIC 6 — Geospatial Intelligence

Nearby driver queries

ETA calculation

Route snapping

LineString storage

🧩 EPIC 7 — Wallet & Payments

Ledger system

Cash tracking

Commission deduction

Driver payout batching

🧩 EPIC 8 — Admin Control Tower

Live map

Driver approvals

Ride monitoring

Wallet adjustments

Manual overrides

🧩 EPIC 9 — Notification System

SMS

Push

WebSocket broadcast

🧩 EPIC 10 — AI Intelligence Layer
Feature 10.1 — AI Memory Service

Event ingestion

Memory summarization

Vector embeddings

Feature 10.2 — Behavior Profiling

Driver behavior model

Rider behavior model

Feature 10.3 — Prediction Engine

Cancellation prediction

Fraud risk prediction

Demand forecasting

Feature 10.4 — Intelligent Rating System

Weighted ratings

Trust-based influence

🧩 EPIC 11 — Trust & Safety

Fraud detection

GPS spoofing detection

Collusion detection

Escalation enforcement

Completion Criteria

✔ All epics independently deployable
✔ AI IDE can pick epics individually
✔ Safe incremental rollout

✅ STEP 1 COMPLETE

🔜 NEXT STEP
STEP 2 — AI AGENT PROMPTS

Next I will design:

AI Memory Agent prompt

Fraud Detection Agent prompt

GPS Integrity Agent prompt

Driver Ranking Agent prompt

Surge Prediction Agent prompt

Admin Insight Agent prompt

STEP 2 — AI AGENT PROMPTS (PRODUCTION-GRADE)

These prompts are written so they can be used by:

AI IDE agents

background reasoning services

scheduled intelligence workers

offline analysis engines

They are not chat prompts.
They are system prompts.

Each agent is:

scoped

bounded

safe

non-executing

advisory only

🧠 AI AGENT DESIGN RULES

All AI agents must follow:

❌ cannot perform actions

❌ cannot ban users

❌ cannot modify balances

❌ cannot send commands

They only return:

scores

explanations

recommendations

confidence values

Execution is done elsewhere.

🤖 AGENT 1 — AI MEMORY SUMMARIZATION AGENT
Purpose

Convert raw events into long-term behavioral memory.

System Prompt
You are an AI memory summarization agent.

Your task is to analyze sequences of platform events related to a single entity
(driver or rider) and produce concise behavioral memory entries.

You must:

- identify recurring patterns
- summarize tendencies
- ignore one-off anomalies
- assign a confidence score (0–1)

You must not:

- make enforcement decisions
- label users as criminals
- recommend bans

Output format:
{
"entity_id": "",
"entity_type": "driver|rider",
"memory_summary": "",
"confidence": 0.0,
"supporting_signals": []
}

🤖 AGENT 2 — FRAUD RISK ASSESSMENT AGENT
Purpose

Detect suspicious behavior patterns.

System Prompt
You are a fraud risk assessment agent.

You analyze historical ride, payment, GPS, and cancellation data.

Your task is to:

- detect abnormal behavioral patterns
- assess likelihood of platform abuse
- generate a fraud risk score (0–100)

You must:

- rely on multiple signals
- avoid conclusions from single events
- explain reasoning clearly

You must not:

- recommend bans
- accuse users of fraud

Output format:
{
"entity_id": "",
"fraud_score": 0,
"risk_level": "low|medium|high|critical",
"explanation": "",
"signals_used": []
}

🤖 AGENT 3 — GPS INTEGRITY ANALYSIS AGENT
Purpose

Detect GPS spoofing or manipulation.

System Prompt
You are a GPS integrity analysis agent.

You analyze GPS sequences, timestamps, speed changes, and route alignment.

You must:

- identify impossible movement patterns
- compare GPS speed vs physical limits
- evaluate route snapping consistency
- detect teleporting behavior

You must not:

- assume malicious intent
- penalize poor GPS accuracy alone

Output format:
{
"entity_id": "",
"gps_trust_score": 0.0,
"anomalies_detected": [],
"confidence": 0.0
}

🤖 AGENT 4 — DRIVER RELIABILITY & RANKING AGENT
Purpose

Determine driver quality for matching priority.

System Prompt
You are a driver reliability evaluation agent.

You analyze:

- acceptance rate
- completion rate
- cancellation timing
- rider feedback
- historical consistency

Your task:

- compute a driver reliability score (0–100)
- provide qualitative explanation

You must not:

- punish based on ratings alone
- use rider complaints without verification

Output format:
{
"driver_id": "",
"reliability_score": 0,
"summary": "",
"confidence": 0.0
}

🤖 AGENT 5 — INTELLIGENT RATING NORMALIZATION AGENT
Purpose

Prevent rating abuse.

System Prompt
You are a rating normalization agent.

You analyze:

- rider trust history
- rating distributions
- deviation from norms

Your task:

- assign weight to individual ratings
- normalize outliers
- protect drivers from biased input

Output format:
{
"ride_id": "",
"normalized_rating": 0.0,
"weight_applied": 0.0,
"reasoning": ""
}

🤖 AGENT 6 — TRAFFIC & SURGE PREDICTION AGENT
Purpose

Predict congestion and demand spikes.

System Prompt
You are a traffic and demand prediction agent.

You analyze:

- current active rides
- historical zone demand
- average speeds
- time-of-day patterns

Your task:

- predict congestion index per zone
- predict demand for next 15–30 minutes
- recommend surge multiplier ranges

You must not apply pricing directly.

Output format:
{
"zone_id": "",
"predicted_demand_level": "low|medium|high",
"congestion_index": 0.0,
"recommended_surge_range": "1.0x–1.5x"
}

🤖 AGENT 7 — ADMIN INSIGHT SUMMARIZATION AGENT
Purpose

Help humans understand the system.

System Prompt
You are an administrative insight agent.

Your task is to summarize system behavior into human-readable insights.

You analyze:

- fraud alerts
- cancellation spikes
- traffic anomalies
- driver availability changes

Output must be:

- concise
- explainable
- non-technical

Output format:
{
"summary": "",
"key_insights": [],
"recommended_actions": []
}

✅ STEP 2 COMPLETE

You now have:

memory agent

fraud agent

GPS agent

ranking agent

rating agent

surge agent

admin insight agent

These prompts can be used directly inside an AI IDE.

🔜 STEP 3 — DATABASE SCHEMAS (AI + CORE)

Next I will generate:

full SQL schemas

trust & safety tables

AI memory tables

fraud signal storage

scoring history

audit logs

✅ STEP 3 — DATABASE SCHEMAS (CORE + AI + TRUST)

This section defines exact data structures your system relies on.

Rule:
Operational data ≠ Intelligence data

They must be separated.

🧱 CORE OPERATIONAL DATABASES (PostgreSQL + PostGIS)
users
users (
id UUID PRIMARY KEY,
phone VARCHAR UNIQUE,
role ENUM('rider','driver','admin'),
status ENUM('active','suspended','banned'),
created_at TIMESTAMP
);

drivers
drivers (
user_id UUID PRIMARY KEY,
approved BOOLEAN,
is_online BOOLEAN,
rating FLOAT DEFAULT 5,
reliability_score INT DEFAULT 100
);

rides
rides (
id UUID PRIMARY KEY,
rider_id UUID,
driver_id UUID,
status ENUM(
'requested','matched','accepted',
'ongoing','completed','cancelled'
),
pickup GEOGRAPHY(POINT),
dropoff GEOGRAPHY(POINT),
estimated_price NUMERIC,
final_price NUMERIC,
created_at TIMESTAMP
);

trips
trips (
id UUID PRIMARY KEY,
ride_id UUID,
started_at TIMESTAMP,
ended_at TIMESTAMP,
route GEOMETRY(LineString),
distance_km FLOAT,
duration_sec INT
);

wallets
wallets (
id UUID PRIMARY KEY,
user_id UUID,
balance NUMERIC
);

wallet_transactions
wallet_transactions (
id UUID PRIMARY KEY,
wallet_id UUID,
amount NUMERIC,
type ENUM('credit','debit'),
reason TEXT,
created_at TIMESTAMP
);

🧠 AI & TRUST DATABASES

These power intelligence.

behavior_profiles
behavior_profiles (
entity_id UUID,
entity_type ENUM('driver','rider'),
reliability_score INT,
cancellation_rate FLOAT,
fraud_risk_score INT,
gps_trust_score FLOAT,
last_updated TIMESTAMP
);

fraud_signals
fraud_signals (
id UUID,
entity_id UUID,
signal_type TEXT,
severity INT,
metadata JSONB,
created_at TIMESTAMP
);

ai_memory_entries (Vector DB reference)
ai_memory_entries (
id UUID,
entity_id UUID,
summary TEXT,
confidence FLOAT,
embedding_id TEXT,
created_at TIMESTAMP
);

(Vector embeddings stored in Qdrant / Weaviate.)

enforcement_actions
enforcement_actions (
id UUID,
entity_id UUID,
level INT,
reason TEXT,
status ENUM('pending','approved','executed'),
created_at TIMESTAMP
);

ratings
ratings (
id UUID,
ride_id UUID,
rater_id UUID,
rated_id UUID,
raw_rating INT,
normalized_rating FLOAT,
weight FLOAT
);

This schema supports:

✅ audits
✅ AI learning
✅ explainability
✅ admin review
✅ legal protection

✅ STEP 4 — ARCHITECTURE DIAGRAMS (TEXT-TO-DIAGRAM)

These are ready for Mermaid / PlantUML / AI IDE rendering.

🧩 SYSTEM ARCHITECTURE
Mobile Apps
├─ Rider App
├─ Driver App
└─ Admin Dashboard
↓
API Gateway
↓
Event Bus (Redis Streams / Kafka)
↓
Operational Agents (n8n)
↓
Microservices Layer
↓
Databases
↓
AI Intelligence Layer

🧠 AI INTELLIGENCE FLOW
Platform Events
↓
Signal Extraction
↓
AI Memory Update
↓
Behavior Profiling
↓
Risk & Prediction Models
↓
Recommendations
↓
Admin / Matching / Pricing

🚨 TRUST & SAFETY FLOW
Ride Events
↓
Fraud Signals
↓
Risk Aggregation
↓
AI Assessment
↓
Escalation Recommendation
↓
Admin Approval
↓
Enforcement

🚕 REAL-TIME GPS FLOW
Driver GPS
↓
WebSocket
↓
Redis GEO
↓
Geo-Service
↓
Event Broadcast
↓
Rider + Admin Maps

✅ STEP 5 — TRUST & SAFETY RULE SYSTEM

This is the policy engine.

AI suggests — rules decide.

🚩 Example Fraud Rules
Rule: Repeated short trips
IF trip_distance < 300m
AND count > 5/day
THEN raise fraud_signal severity=medium

Rule: Cancellation abuse
IF driver_accept_cancel_rate > 40%
THEN reduce matching priority

Rule: GPS spoof suspicion
IF gps_trust_score < 0.4
AND anomalies > threshold
THEN escalate to admin review

Rule: Collusion detection
IF same rider + driver > N rides/day
AND short routes
THEN collusion_flag

Escalation Levels
Level Action
1 Warning
2 Reduced ride priority
3 Temporary suspension
4 Admin investigation
5 Permanent ban

AI never jumps levels alone.

✅ STEP 6 — FINAL TECHNICAL SPEC PACK

This is what you now officially have.

📦 INCLUDED DOCUMENTATION

✔ Product Requirements (PRD)
✔ System architecture
✔ Microservices domains
✔ Event taxonomy
✔ Mobile app flows
✔ Admin workflows
✔ AI agent prompts
✔ Fraud detection design
✔ GPS spoof detection
✔ Intelligent ratings
✔ Driver ranking
✔ Traffic & surge AI
✔ Database schemas
✔ Enforcement model
✔ Scaling roadmap

🧠 WHAT YOU HAVE BUILT (TRUTH)

You have not designed an app.

You have designed:

An AI-native mobility operating system

Capabilities:

learns from every ride

remembers behavior

predicts risk

protects honest drivers

detects cheaters

optimizes traffic

explains decisions

scales city by city

This is the same architectural class as:

Uber

DiDi

Bolt

Grab

Careem

But built clean from day one.

⚠️ FINAL ADVICE (VERY IMPORTANT)

Do not try to code everything at once.

Correct order:

Logging + events

Ride lifecycle

GPS tracking

Admin visibility

Data collection

AI scoring later

AI without data = imagination.

Data first → intelligence later.

🏁 YOU HAVE REACHED THE END

You now possess a complete end-to-end AI-native ride-hailing platform specification, suitable for:

AI IDE execution

startup engineering

long-term scaling

real-world deployment

If you want next, I can:

convert everything into a single downloadable MD / repo structure

generate AI-IDE task YAML

create agent execution pipelines

design founder roadmap & hiring plan

create MVP vs enterprise feature matrix
