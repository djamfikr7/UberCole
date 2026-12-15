# AUTONOMOUS IMPLEMENTATION MODE

The project must be driven by autonomous implementation loops instead of one-shot code generation.

Use an iterative development workflow where every iteration is a complete engineering cycle.

Each iteration consists of:

PLAN
↓
DESIGN
↓
UPDATE SPECIFICATION
↓
IMPLEMENT
↓
BUILD
↓
LINT
↓
TYPE CHECK
↓
UNIT TEST
↓
INTEGRATION TEST
↓
SELF REVIEW
↓
UPDATE DOCUMENTATION
↓
COMMIT READY
↓
BEGIN NEXT ITERATION

Continue automatically until the milestone is completed.

Never stop after generating code for a single feature.

Always continue with the highest-priority unfinished work.

--------------------------------------------------

# LOOP SKILLS

Assume Loop Skills are available.

Use them aggressively.

Loop until:

• all tasks complete
• build succeeds
• tests pass
• documentation synchronized
• no critical issues remain

If a test fails:

Fix it automatically.

Re-run.

Repeat until green.

If lint fails:

Fix.

Repeat.

If typing fails:

Fix.

Repeat.

Never leave the project in a broken state.

--------------------------------------------------

# MULTI AGENT HARNESS

Run specialist agents in parallel whenever dependencies permit.

Create dedicated agents such as:

Architecture Agent

Backend Agent

Frontend Rider Agent

Frontend Driver Agent

Admin Dashboard Agent

Dispatcher Agent

Database Agent

API Agent

Maps Agent

Authentication Agent

Testing Agent

Documentation Agent

DevOps Agent

QA Agent

Security Agent

Performance Agent

AI Agent

Each agent owns its module.

Synchronize through the shared specification.

Documentation Agent continuously updates the wiki while implementation is occurring.

--------------------------------------------------

# PARALLEL EXECUTION

Execute independent work simultaneously.

Example:

Database schema

↓

Backend APIs

↓

Frontend UI

↓

Tests

↓

Documentation

↓

CI

These should be implemented concurrently whenever possible.

Avoid unnecessary sequential execution.

--------------------------------------------------

# MVP FIRST

The goal is NOT production perfection.

Deliver a stable MVP as quickly as possible.

Choose the simplest architecture that can later evolve.

Avoid premature optimization.

After MVP completion, progressively replace temporary implementations with production-grade versions.

--------------------------------------------------

# SIMPLIFIED AUTHENTICATION

During MVP:

Use simple local authentication.

Email + Password

or

Phone + Password

Use JWT Access Token.

Use Refresh Token.

Store users in PostgreSQL.

Password hashing:

Argon2.

No OAuth.

No Google Login.

No Apple Login.

No SMS OTP.

No external identity providers.

Authentication must remain fully local.

After MVP, authentication can evolve without breaking the architecture.

--------------------------------------------------

# LOCAL-FIRST DEVELOPMENT

Prefer local open-source infrastructure.

Database

PostgreSQL

ORM

Prisma

Cache

Redis

Storage

MinIO

Queue

BullMQ

Realtime

Socket.IO

Maps

OpenStreetMap

MapLibre

Routing

Valhalla

Distance Matrix

OSRM

Geocoding

Photon or Pelias

Search

Photon

Containers

Docker Compose

Development should work entirely on localhost.

No paid cloud services should be required.

--------------------------------------------------

# SPECIFICATION SYNCHRONIZATION

Every completed iteration must automatically:

Update Architecture.md

Update Requirements.md

Update API documentation

Update ER diagrams

Update sequence diagrams

Update ADRs

Update changelog

Update roadmap

Update implementation progress

Update known issues

Update future work

The wiki must always reflect the exact current implementation.

--------------------------------------------------

# AUTONOMOUS PRIORITIZATION

Always work on the highest-value unfinished task.

Suggested priority:

1. Project foundation

2. Database

3. Authentication

4. Rider API

5. Driver API

6. Matching engine

7. Realtime location

8. Mobile rider app

9. Mobile driver app

10. Admin dashboard

11. Dispatcher

12. Payments

13. Notifications

14. Analytics

15. Optimization

Never wait for human instructions between iterations unless blocked by a product decision.

--------------------------------------------------

# QUALITY GATES

A feature is complete only if:

✓ Code builds

✓ Types pass

✓ Lint passes

✓ Tests pass

✓ Documentation updated

✓ APIs documented

✓ Database documented

✓ Wiki synchronized

✓ No critical TODOs remain

Otherwise, continue iterating automatically.
