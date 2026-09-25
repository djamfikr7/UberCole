---
title: IDE Reference Guide
last_updated: 2026-08-25
status: living
---

# IDE Reference Guide — Code → Wiki Mapping

**Purpose:** Quick reference for developers to identify which wiki pages to consult before making code changes. This guide maps code files to their authoritative wiki documentation.

---

## Critical Wiki Pages to Reference Before Code Changes

### Always Consult First

| Wiki Page | When to Consult |
|-----------|----------------|
| [[Architecture]] | Before any structural changes, new services, or Socket.IO modifications |
| [[BusinessRules]] | Before changing pricing, matching, suspension, or payment logic |
| [[ErrorHandling]] | Before adding new error codes or changing error responses |
| [[FunctionalRequirements]] | Before adding/removing features to verify requirements coverage |
| [[APIStandards]] | Before creating or modifying API endpoints |

### Domain-Specific References

| Domain | Primary Wiki Pages |
|--------|-------------------|
| **Trip lifecycle** | [[Trips]], [[Matching]], [[Realtime]] |
| **Payments & billing** | [[Payments]], [[BusinessRules]], [[Wallet]] |
| **Driver management** | [[Drivers]], [[Realtime]], [[BusinessRules]] |
| **Rider experience** | [[Trips]], [[Ratings]], [[FunctionalRequirements]] |
| **Real-time features** | [[Realtime]], [[Architecture]], [[Matching]] |
| **Maps & routing** | [[Maps]], [[Trips]], [[Deployment]] |

---

## Code File → Wiki Page Mapping

### Backend (`apps/backend/`)

#### Routes & API

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/routes/trip.routes.ts` | [[Trips]], [[ErrorHandling]], [[APIStandards]] |
| `src/routes/payment.routes.ts` | [[Payments]], [[ErrorHandling]], [[APIStandards]] |
| `src/routes/rating.routes.ts` | [[Ratings]], [[ErrorHandling]], [[APIStandards]] |
| `src/routes/driver.routes.ts` | [[Drivers]], [[ErrorHandling]], [[APIStandards]] |
| `src/routes/auth.routes.ts` | [[Authentication]], [[Security]], [[APIStandards]] |

#### Services & Business Logic

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/services/payments.service.ts` | [[Payments]], [[BusinessRules]] (suspension threshold) |
| `src/services/pricing.service.ts` | [[Pricing]], [[BusinessRules]] |
| `src/workers/matching.worker.ts` | [[Matching]], [[BusinessRules]], [[ErrorHandling]] |
| `src/realtime/socket.handlers.ts` | [[Realtime]], [[Architecture]] (Socket.IO flows) |

#### Domain & Infrastructure

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/domain/*.ts` | [[Architecture]] (hexagonal architecture) |
| `prisma/schema.prisma` | [[Trips]], [[Payments]], relevant module specs |
| `src/index.ts` | [[Architecture]], [[Deployment]] |

### Rider Mobile (`apps/rider-mobile/`)

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/app/(tabs)/trip-tracking.tsx` | [[Trips]], [[Realtime]] (Socket.IO location), [[Ratings]] (auto-nav) |
| `src/app/(tabs)/trip-summary.tsx` | [[Ratings]], [[Trips]] |
| `src/app/(tabs)/home.tsx` | [[FunctionalRequirements]], [[Trips]] |
| `src/store/trip-store.ts` | [[Trips]], [[Realtime]] |
| `src/lib/api-client.ts` | [[APIStandards]], [[ErrorHandling]] |

### Driver Mobile (`apps/driver-mobile/`)

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/app/(tabs)/home.tsx` | [[Drivers]], [[Realtime]] (Socket.IO) |
| `src/app/(tabs)/trip-active.tsx` | [[Trips]], [[Realtime]] |
| `src/store/driver-store.ts` | [[Drivers]], [[Realtime]] |
| `src/lib/socket.ts` | [[Realtime]], [[Architecture]] |

### Admin Web (`apps/admin-web/`)

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/app/admin/drivers/page.tsx` | [[Drivers]], [[BusinessRules]] (suspension) |
| `src/app/admin/trips/page.tsx` | [[Trips]], [[FunctionalRequirements]] |
| `src/app/admin/payments/page.tsx` | [[Payments]], [[BusinessRules]] |
| `src/lib/api.ts` | [[APIStandards]], [[ErrorHandling]] |

### Dispatcher Web (`apps/dispatcher-web/`)

| Code File | Wiki Pages to Consult |
|-----------|----------------------|
| `src/app/dispatcher/live-map/page.tsx` | [[Realtime]], [[Dispatcher]], [[Matching]] |
| `src/app/dispatcher/trips/page.tsx` | [[Trips]], [[Dispatcher]] |
| `src/lib/socket.ts` | [[Realtime]], [[Architecture]] |

---

## Prioritized Wiki Sections for Ongoing Attention

### High Priority (Review Weekly)

| Section | Why |
|---------|-----|
| [[BusinessRules]] § Driver Suspension Rules | Thresholds change based on testing/production needs |
| [[Payments]] § Unconfirmed payment tracking | Threshold and tracking logic evolves |
| [[Realtime]] § Connection Lifecycle | Socket.IO behavior refined based on real-world usage |
| [[Trips]] § Business Rules | Trip creation flow includes new steps (OSRM geometry) |
| [[ErrorHandling]] § Module-Specific Codes | New error codes added as features develop |

### Medium Priority (Review Monthly)

| Section | Why |
|---------|-----|
| [[Architecture]] § Realtime Infrastructure | Socket.IO patterns stabilize but may need updates |
| [[Matching]] § Algorithm | Matching logic refined based on success rates |
| [[FunctionalRequirements]] | New requirements added as features complete |
| [[TestingStrategy]] § Mobile App Testing via ADB | Testing workflows improve with experience |

### Low Priority (Review Quarterly)

| Section | Why |
|---------|-----|
| [[TechStack]] | Versions change slowly; major upgrades only |
| [[Deployment]] | Infrastructure stable unless scaling |
| [[APIStandards]] | Standards rarely change once established |

---

## Authoritative Sources per App Domain

### Trip Management

**Authoritative Source:** [[Trips]]

**Supporting Docs:**
- [[Matching]] — driver assignment algorithm
- [[Pricing]] — fare calculation
- [[Payments]] — post-trip settlement
- [[Ratings]] — post-trip feedback

**Key Code Files:**
- `apps/backend/src/routes/trip.routes.ts`
- `apps/backend/src/workers/matching.worker.ts`
- `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx`

### Real-Time Features

**Authoritative Source:** [[Realtime]]

**Supporting Docs:**
- [[Architecture]] § Realtime Infrastructure
- [[Matching]] § Realtime Events

**Key Code Files:**
- `apps/backend/src/realtime/socket.handlers.ts`
- `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx` (Socket.IO client)
- `apps/driver-mobile/src/lib/socket.ts`

### Payment Processing

**Authoritative Source:** [[Payments]]

**Supporting Docs:**
- [[BusinessRules]] § Cash Payment Rules
- [[Wallet]] — balance management

**Key Code Files:**
- `apps/backend/src/services/payments.service.ts`
- `apps/backend/src/routes/payment.routes.ts`

### Driver Management

**Authoritative Source:** [[Drivers]]

**Supporting Docs:**
- [[BusinessRules]] § Driver Suspension Rules
- [[Realtime]] — online/offline lifecycle

**Key Code Files:**
- `apps/backend/src/routes/driver.routes.ts`
- `apps/driver-mobile/src/store/driver-store.ts`

### Error Handling

**Authoritative Source:** [[ErrorHandling]]

**Supporting Docs:**
- [[APIStandards]] — error response format
- Module-specific error codes in each module spec

**Key Code Files:**
- `apps/backend/src/utils/errors.ts` (if exists)
- All route files (error throwing)
- `apps/rider-mobile/src/lib/api-client.ts` (error handling)

---

## Recommendations for Development Workflow

### Before Writing Code

1. **Identify the domain** (trips, payments, drivers, etc.)
2. **Consult the authoritative source** from the table above
3. **Check BusinessRules** for domain logic constraints
4. **Review ErrorHandling** for error codes and patterns
5. **Verify FunctionalRequirements** for feature coverage

### During Code Changes

1. **Follow patterns** documented in the wiki
2. **Use error codes** from [[ErrorHandling]]
3. **Adhere to state machines** in module specs
4. **Test according to** [[TestingStrategy]]

### After Code Changes

1. **Update the wiki** if behavior changed
2. **Add entry to [[log]]** with timestamp
3. **Update [[DecisionLog]]** if you made architectural decisions
4. **Revise error codes** if you added new ones
5. **Update this guide** if you added new code files

---

## Quick Links

- **Full wiki index:** [[index]]
- **Recent changes:** [[log]]
- **Architecture overview:** [[Architecture]]
- **All business rules:** [[BusinessRules]]
- **Error codes reference:** [[ErrorHandling]]
- **Module specifications:** See [[index]] § Modules

---

> **Remember:** The wiki is the source of truth. If the wiki and code disagree, one of them is wrong. Find out which one.
