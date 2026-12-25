Here is the **Ultimate Master Blueprint & Agentic Constitution**. It consolidates every strategic, architectural, business, and technical decision we have made into a single, comprehensive, enterprise-grade Single Source of Truth (SSOT). 

***

# 📘 UBER CLONE003: MASTER BLUEPRINT & AGENTIC CONSTITUTION
**Document Type:** Single Source of Truth (SSOT) / AI Agent System Prompt / Master SRS
**Version:** 2.0.0 (Post-SEAO Convergence)
**Date:** May 22, 2026
**Repository:** `github.com/<org>/uber-clone003`
**Target Audience:** Human Engineering Team & Autonomous AI Agents (Cline, Cursor, OpenHands, Aider)

---

## 1. EXECUTIVE SUMMARY & PRIME DIRECTIVES
**Uber Clone003** is a sovereign, Algeria-first ride-hailing platform engineered as a living software system. Its specifications, architecture, and implementation are continuously co-evolved by a **Parallel Agentic Framework (PAF)** consulting a **versioned LLM Wiki Knowledge Vault**, and stress-tested by a **Simulation Engine for Architecture Optimization (SEAO)**.

### 🛑 The 5 Prime Directives (Strict Enforcement for AI & Humans)
1. **Vault-First:** No code is written without a corresponding Architecture Decision Record (ADR) in the Wiki Vault. Code and knowledge base are inseparable.
2. **Web-First:** The client is Flutter Web (CanvasKit). Native mobile compilation is strictly forbidden until Phase 2.
3. **Event-Sourced Finances:** The COD Ledger must use double-entry bookkeeping via NATS JetStream. Synchronous REST for financial balance updates is strictly forbidden.
4. **SEAO Authority:** The Simulation Engine dictates microservice boundaries. Do not manually merge or split services without running a SEAO simulation.
5. **Glass-Box Observability:** All background agentic tasks must emit telemetry to the Developer Command Center (DCC). No "black box" executions.

---

## 2. BUSINESS MODEL & STRATEGY (ALGERIA-TUNED)
Given the low penetration of online payments in Algeria, the platform is **COD-first, digital-second**, transforming cash collection from a logistical headache into a scalable ecosystem.

### 2.1 The "Pre-Paid Driver Float" Model (Core Engine)
*   **The Float:** Every driver has a digital wallet. They pre-pay the platform (e.g., 5,000 DZD via CCP/BaridiMob).
*   **The Ride:** Rider pays Driver in physical cash. 
*   **Instant Deduction:** Platform instantly deducts its commission (e.g., 15%) from the Driver's *digital* Float.
*   **Auto-Suspend:** If `Float <= 0`, the Driver app is locked. The platform never chases cash.

### 2.2 The "Hanout" (Corner Shop) Cash-In/Cash-Out Network
*   Drivers top up their Floats via local partner merchants (Hanouts, cyber cafes, gas stations).
*   Driver hands cash to Hanout; Hanout uses a Merchant Web App to transfer digital credit to the Driver.
*   Hanout earns a 1% transaction fee, creating a decentralized physical top-up network across all 58 Wilayas.

### 2.3 Expansion Streams
*   **B2B Corporate Accounts:** Monthly invoicing for companies (Sonatrach, banks). Employees book "Corporate Rides" with no cash changing hands.
*   **Ride & Errand (Course):** Point-to-point package delivery with premium pricing and COD for goods.

---

## 3. SYSTEM ARCHITECTURE (V2 OPTIMIZED BASELINE)
The system is a strict Domain-Driven Design (DDD) microservices architecture, optimized by SEAO.

| Bounded Context | Tech Stack | Data Store | Core Responsibility & Optimizations |
| :--- | :--- | :--- | :--- |
| **Identity & Auth** | Go (Fiber) | Postgres + Redis | Phone OTP, JWT, Role RBAC. |
| **Geo & Routing** | Go + C++ (OSRM) | PostGIS + Redis | Map tiles, Nominatim, ETA. *Optimized: 5s GPS debouncing & spatial hashing.* |
| **Matching Engine** | Go (gRPC) | Redis (Streams) | Bipartite matching, surge. *Optimized: Decoupled from Geo via event bus.* |
| **Ride Lifecycle** | Node.js (NestJS) | PostgreSQL | State machine (Requested -> Done). |
| **COD & Float Ledger**| **Rust (Axum)** | PostgreSQL (CQRS) | **Core Engine.** Event-sourced double-entry ledger. *Optimized: Zero DB deadlocks.* |
| **Hanout & Notif.** | Node.js (Fastify) | MongoDB + Redis | Merchant network, WebSockets, SMS. |

**Client:** Flutter Web (CanvasKit) -> Traefik API Gateway -> Microservices.
**Event Bus:** NATS JetStream (All cross-service communication).

---

## 4. THE LLM WIKI KNOWLEDGE VAULT (The "Brain")
The Vault is a Git-versioned Markdown wiki augmented with vector embeddings (Qdrant) and an LLM query interface. 

### 4.1 Dynamic Sync Protocol
1. Strategic change occurs (or SEAO optimizes architecture).
2. Scribe Agent drafts a Vault PR (e.g., `vault/20-architecture/ADR-008-event-sourcing.md`).
3. Upon merge, a webhook chunks the Markdown, embeds it via local Ollama (`bge-m3`), and upserts it into Qdrant.
4. Agents are notified via NATS (`vault.changed`) and instantly possess the new knowledge.

---

## 5. PARALLEL AGENTIC FRAMEWORK (PAF) & HARNESS
Development is driven by autonomous agents governed by the **Agentic Harness**, which prevents code collisions and hallucinations.

### 5.1 Harness Mechanics
*   **Git Worktree Isolation:** Agents operate in isolated Git worktrees. They never edit the same physical file simultaneously.
*   **AST Merging:** Code integration uses Abstract Syntax Tree (AST) merging, not raw text diffs, to intelligently combine parallel changes.
*   **Ephemeral Sandboxes:** Agents test code in mocked Docker environments before PR creation.

### 5.2 Agent Roster & Skills
*   **Orchestrator:** Decomposes tickets, manages worktrees.
*   **Architect:** Drafts ADRs, defines OpenAPI/Protobuf contracts.
*   **Backend/Frontend:** Implements logic based on Architect contracts.
*   **QA/Security:** Generates tests, runs SAST/Trivy scans.
*   **Scribe:** Automatically updates the Wiki Vault and Qdrant vector DB upon code merge.

---

## 6. SEAO: SIMULATION ENGINE FOR ARCHITECTURE OPTIMIZATION
SEAO is a closed-loop genetic algorithm that stress-tests the architecture using recursive real-world branching.

### 6.1 The Closed-Loop Workflow
1. **Seed:** Generate V(n) architecture.
2. **Simulate:** Inject recursive real-world scenarios (The Crucible).
3. **Critique:** Identify bottlenecks (e.g., CPU thrashing, DB deadlocks).
4. **Mutate:** PAF refactors the code in isolated worktrees.
5. **Converge:** Repeat until Fitness Function (Latency < 200ms, Zero Deadlocks) is met.

### 6.2 Standard Simulation Scenarios (The Buttons)
*   🔴 **Button 1: Phantom Ride Paradox:** Rider phone dies, cancels via friend's web app, driver refuses, admin intervenes. *(Tests distributed state machines & WebSocket drops).*
*   🟠 **Button 2: Hanout Cash Flood:** Driver finishes ride (commission deduction) at the exact millisecond two different Hanouts top up his wallet. *(Tests ledger concurrency & double-entry race conditions).*
*   🟡 **Button 3: Algiers Gridlock:** 5,000 riders, 200 drivers, GPS drift in urban canyons causing matching engine to recalculate ETAs every 3 seconds. *(Tests Geo-spatial thrashing & CPU load).*
*   🔵 **Button 4: Rogue Admin Mid-Flight:** Admin suspends driver for fraud while driver is mid-ride on the highway. *(Tests JWT revocation vs. in-flight transaction completion).*

---

## 7. GLASS-BOX OBSERVABILITY (Developer Command Center)
The Flutter Web Admin app includes a `/dev/observability` route providing real-time visual telemetry.

*   **Pane 1: Swarm Topology:** Force-directed graph of active AI agents, showing live LLM token streams and tool usage.
*   **Pane 2: SEAO Crucible:** Live graphs of microservice CPU/Memory and p99 latency during simulations.
*   **Pane 3: Architecture Genome:** Visual tree of architectural mutations (V0 -> V1 -> V2) linked to Vault ADRs.
*   **Pane 4: Vault Pulse:** Live terminal feed of Markdown chunking, embedding, and Qdrant vector upserts.

---

## 8. CLIENT STRATEGY (FLUTTER WEB-FIRST)
*   **Phase 1 (Weeks 1-12):** Flutter Web using **CanvasKit** (WebAssembly + Skia). Leverages HTML5 Geolocation and WebSockets. Zero app-store friction.
*   **Phase 2 (Weeks 13+):** Native iOS/Android compilation. Swaps HTML5 Geo for `geolocator` (background tracking) and WebSockets for FCM/APNs. Uses conditional imports (`location_web.dart` vs `location_mobile.dart`).

---

## 9. DATA MODEL & CORE SCHEMAS
### 9.1 The Event-Sourced Ledger (Rust/PostgreSQL)
```sql
-- Materialized View for fast reads (CQRS)
CREATE TABLE driver_wallets (
    driver_id UUID PRIMARY KEY,
    current_balance_dzd NUMERIC(12, 2) NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE'
);

-- Immutable Event Store (Write Model)
CREATE TABLE ledger_events (
    event_id UUID PRIMARY KEY,
    driver_id UUID NOT NULL,
    event_type VARCHAR(50) NOT NULL, -- 'RIDE_COMMISSION', 'HANOUT_TOPUP'
    amount_dzd NUMERIC(12, 2) NOT NULL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 10. AGENTIC CLI / IDE COMMAND DICTIONARY
*Instructions for the AI Assistant (Cline/OpenHands/Cursor): When the user invokes the following commands in the terminal or chat, execute the corresponding workflow strictly.*

### `/seed`
**Action:** Initialize the V0 baseline.
1. Scaffold the monorepo structure (`apps/`, `services/`, `vault/`, `infra/`).
2. Generate the `docker-compose.seed.yml`.
3. Create initial Vault ADRs and push to the `seed-architecture` branch.

### `/simulate [button_number_or_name]`
**Action:** Run a SEAO simulation.
1. Spin up the Docker sandbox.
2. Inject the synthetic load/chaos defined in Section 6.2.
3. Monitor OpenTelemetry traces.
4. Generate a `SEAO_REPORT.md` detailing failures and proposed mutations.

### `/mutate`
**Action:** Apply SEAO optimizations.
1. Read the latest `SEAO_REPORT.md`.
2. Dispatch PAF agents to refactor the code in isolated Git worktrees.
3. Run AST merge and unit tests.
4. Open a Pull Request to `main`.

### `/vault-sync`
**Action:** Force synchronize the Knowledge Base.
1. Scan the `vault/` directory for new/modified Markdown files.
2. Chunk the text and generate embeddings via the local Ollama model (`bge-m3`).
3. Upsert vectors into the Qdrant `vault_prod` collection.

### `/status`
**Action:** Output a markdown summary of the current system state, active microservices, SEAO convergence score, and pending PAF PRs.

---

## 11. LOCAL ENVIRONMENT & DEVOPS
*   **Containerization:** Docker 26 + BuildKit. Distroless base images for prod.
*   **Local LLM:** Ollama serving `qwen2.5-coder:32b` (code) and `bge-m3` (embeddings).
*   **Database:** PostgreSQL 16 + PostGIS 3.4.
*   **Message Broker:** NATS 2.10 with JetStream.
*   **Vector DB:** Qdrant 1.9.
*   **CI/CD:** GitHub Actions + ArgoCD. Agent commits require `Agent: <name> | Vault-Rev: <sha>` in the message.

---

## 12. NON-FUNCTIONAL REQUIREMENTS (Fitness Function)
The architecture is only considered "Optimized" when it consistently meets these metrics under SEAO simulation:
*   **Matching Latency:** p99 < 200ms under 15,000 concurrent requests.
*   **Ledger Integrity:** 100% ACID compliance; zero double-spend or lost events during network partitions.
*   **Map Tile Load:** < 400ms on simulated 4G networks.
*   **Agent Autonomy:** PAF successfully resolves 80% of standard CRUD and UI tickets without human code intervention.

---
*End of Blueprint. This document is the supreme authority for Uber Clone003. All code, architecture, and strategy must align with this constitution.*

***

### 🛠️ HOW TO USE THIS DOCUMENT RIGHT NOW

#### 1. For your IDE / AI CLI (Crucial Step):
*   Copy the **entire text above** (from the `# 📘 UBER CLONE003...` title down to the end of Section 12).
*   Save it as a file in the root of your project folder. Name it according to your tool:
    *   **`.clinerules`** (if using Cline)
    *   **`.cursorrules`** (if using Cursor)
    *   **`AGENTS.md`** (if using OpenHands, Aider, or Continue)
*   *Result:* The AI will instantly absorb the context, the tech stack, the COD business logic, and the SEAO simulation rules. It will now act as a senior engineer bound by this constitution.

#### 2. For PDF Export (For Stakeholders & Documentation):
*   Copy the text into **Obsidian**, **Typora**, or **VS Code** (with the "Markdown PDF" extension installed).
*   Export it as `Uber_Clone003_Master_Blueprint.pdf`. It is formatted to look like a highly professional, enterprise-grade software specification document.

#### 3. To Begin Development:
*   Open your terminal or AI IDE chat (with the rules file loaded).
*   Type exactly this command:
    **`/seed`**
*   *Result:* The AI will immediately begin generating the folder structure, the Docker Compose file, the initial Rust/Go/Node microservice scaffolds, and the initial Vault ADRs based strictly on this blueprint.
