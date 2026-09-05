# Scheduled Rides Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Book 1h–7d ahead; BullMQ delayed job starts matching 15 min before pickup; cancellable; counts as active trip.

**Architecture:** One migration (`SCHEDULED` status + `scheduledFor`) + pure helpers (`scheduled-ride.ts`) + creation branch (immediate vs delayed `find-driver` with `jobId match-<id>`) + worker due-gate + cancel job-removal + rider Now/Later UI. No sweeper.

**Tech Stack:** Prisma migrate, BullMQ delayed jobs + `jobId`, Fastify + Zod, Vitest, Expo RN datetime picker (use `@react-native-community/datetimepicker` if present in rider-mobile package.json, else plain text input `YYYY-MM-DD HH:mm` — CHECK first, no new deps).

---

## File Structure

- Modify: `apps/backend/prisma/schema.prisma` — `TripStatus += SCHEDULED`, `Trip.scheduledFor DateTime?`.
- Create: migration `trip_scheduled` (dev DB).
- Create: `apps/backend/src/services/scheduled-ride.ts` + `scheduled-ride.test.ts`.
- Modify: `apps/backend/src/routes/trip.routes.ts` — create schema/branch, active guard, cancel.
- Modify: `apps/backend/src/workers/matching.worker.ts` — due-gate at job start.
- Modify: `apps/rider-mobile/src/app/(tabs)/request-ride.tsx` — Now/Later + picker; badge in lists (`trip-history.tsx` if trivial, else skip list badge — see Task 4).
- Modify: `wiki/log.md`.

---

### Task 1: Migration + scheduling helpers + unit tests

**Files:**
- Modify: `apps/backend/prisma/schema.prisma`
- Create: migration `trip_scheduled`
- Create: `apps/backend/src/services/scheduled-ride.ts`
- Create: `apps/backend/src/services/scheduled-ride.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/backend/src/services/scheduled-ride.test.ts
import { describe, it, expect } from 'vitest';
import { SCHEDULE_MIN_LEAD_MS, SCHEDULE_MAX_AHEAD_MS, MATCH_LEAD_MS, validateScheduledFor, computeMatchDelayMs } from './scheduled-ride';

describe('scheduled rides', () => {
  it('exposes window constants (60min / 7d / 15min lead)', () => {
    expect(SCHEDULE_MIN_LEAD_MS).toBe(60 * 60 * 1000);
    expect(SCHEDULE_MAX_AHEAD_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(MATCH_LEAD_MS).toBe(15 * 60 * 1000);
  });
  it('accepts in-window times', () => {
    const now = Date.now();
    expect(validateScheduledFor(new Date(now + 2 * 60 * 60 * 1000), now)).toBeNull();
  });
  it('rejects too-soon, too-far, past, invalid', () => {
    const now = Date.now();
    expect(validateScheduledFor(new Date(now + 30 * 60 * 1000), now)).toBe('SCHEDULE_TOO_SOON');
    expect(validateScheduledFor(new Date(now + 8 * 24 * 60 * 60 * 1000), now)).toBe('SCHEDULE_TOO_FAR');
    expect(validateScheduledFor(new Date(now - 1000), now)).toBe('SCHEDULE_TOO_SOON');
    expect(validateScheduledFor(new Date('invalid'), now)).toBe('SCHEDULE_INVALID');
  });
  it('computes delay until match-lead moment', () => {
    const now = Date.now();
    const at = new Date(now + 2 * 60 * 60 * 1000);
    expect(computeMatchDelayMs(at, now)).toBe(2 * 60 * 60 * 1000 - 15 * 60 * 1000);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w @ubercole/backend -- scheduled-ride`
Expected: FAIL (no such module).

- [ ] **Step 3: Write minimal implementation**

(a) `schema.prisma`: add `SCHEDULED` to the `TripStatus` enum (find it ~line 31; keep alphabetical-ish existing order — append `SCHEDULED` after existing values, verify exact block first) and add to Trip model after `cancelReason String?` (verify context):

```prisma
  // Scheduled rides (null = ASAP)
  scheduledFor DateTime?
```

(b) Dev-only migration from `apps/backend`:

```bash
npx prisma migrate dev --name trip_scheduled
```

Verify migration SQL contains `SCHEDULED` + `scheduledFor`. Dev DB only here.

(c) `apps/backend/src/services/scheduled-ride.ts`:

```ts
/** Minimum advance booking: 60 minutes. */
export const SCHEDULE_MIN_LEAD_MS = 60 * 60 * 1000;
/** Maximum advance booking: 7 days. */
export const SCHEDULE_MAX_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;
/** Matching starts this long before pickup. */
export const MATCH_LEAD_MS = 15 * 60 * 1000;

export type ScheduleError = 'SCHEDULE_INVALID' | 'SCHEDULE_TOO_SOON' | 'SCHEDULE_TOO_FAR';

/** Null when the pickup time is bookable, else the error code. */
export function validateScheduledFor(at: Date, nowMs: number): ScheduleError | null {
  const t = at.getTime();
  if (!Number.isFinite(t)) return 'SCHEDULE_INVALID';
  const diff = t - nowMs;
  if (diff < SCHEDULE_MIN_LEAD_MS) return 'SCHEDULE_TOO_SOON';
  if (diff > SCHEDULE_MAX_AHEAD_MS) return 'SCHEDULE_TOO_FAR';
  return null;
}

/** Milliseconds until matching should start (pickup minus lead). Assumes validated. */
export function computeMatchDelayMs(at: Date, nowMs: number): number {
  return Math.max(0, at.getTime() - nowMs - MATCH_LEAD_MS);
}

/** True when pickup is within the match-lead window → run immediate flow. */
export function isWithinMatchLead(at: Date, nowMs: number): boolean {
  return at.getTime() - nowMs <= MATCH_LEAD_MS;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -w @ubercole/backend -- scheduled-ride`
Expected: PASS (4 passed). Then typecheck clean.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/prisma/schema.prisma apps/backend/prisma/migrations/*_trip_scheduled apps/backend/src/services/scheduled-ride.ts apps/backend/src/services/scheduled-ride.test.ts
git commit -m "feat(schedule): SCHEDULED status/column + window helpers"
```

---

### Task 2: Creation branch + guards + cancel removal

**Files:**
- Modify: `apps/backend/src/routes/trip.routes.ts`
- Test: existing suite

- [ ] **Step 1: Write the failing test**

Run: `grep -n "scheduledFor\|SCHEDULED" apps/backend/src/routes/trip.routes.ts || echo "NO_SCHEDULE_WIRING"`
Expected: `NO_SCHEDULE_WIRING`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

(a) Import (after trip-pin import):

```ts
import { validateScheduledFor, computeMatchDelayMs, isWithinMatchLead } from '../services/scheduled-ride.js';
```

(b) `createTripSchema`: add optional field:

```ts
scheduledFor: z.string().datetime().optional(),
```

(c) Active-trip guard (line ~93 status list): add `'SCHEDULED'` to the `in` array.

(d) Creation: after promo block, before route-geometry (or right after `const data`), parse:

```ts
let scheduledFor: Date | null = null;
if (data.scheduledFor !== undefined) {
  const at = new Date(data.scheduledFor);
  const err = validateScheduledFor(at, Date.now());
  if (err) {
    return reply.status(422).send({ error: err, message: 'Pickup must be 1 hour to 7 days ahead' });
  }
  scheduledFor = at;
}
const immediate = scheduledFor === null || isWithinMatchLead(scheduledFor, Date.now());
```

In `tx.trip.create data`: add `...(scheduledFor !== null ? { scheduledFor } : {}),` and `status: immediate ? 'MATCHING' : 'SCHEDULED',` (replacing `status: 'MATCHING'`).

Replace the enqueue block:

```ts
// Enqueue matching job (delayed for scheduled rides)
const queues = (fastify as unknown as { queues: { matching: { add: (name: string, data: unknown, opts?: unknown) => Promise<void> } } }).queues;
if (immediate) {
  await queues.matching.add('find-driver', {
    tripId: trip.id,
    pickupLat: data.pickupLat,
    pickupLng: data.pickupLng,
    vehicleType: data.vehicleType,
  });
  void registerDemand(redis, trip.id, data.pickupLat, data.pickupLng);
} else {
  const delay = computeMatchDelayMs(scheduledFor as Date, Date.now());
  await queues.matching.add(
    'find-driver',
    { tripId: trip.id, pickupLat: data.pickupLat, pickupLng: data.pickupLng, vehicleType: data.vehicleType },
    { delay, jobId: `match-${trip.id}` },
  );
}
```

Keep the `trackEvent trip_requested` call as-is. The 201 response: include `scheduledFor` via the trip object (already serialized) — no extra work.

(e) Cancel: add `'SCHEDULED'` to `cancellableStatuses`; after the status update, if the trip WAS scheduled (`trip.status === 'SCHEDULED'` — the pre-update row), best-effort remove the delayed job:

```ts
if (trip.status === 'SCHEDULED') {
  try {
    const q = (fastify as unknown as { queues: { matching: { getJob: (id: string) => Promise<{ remove: () => Promise<void> } | undefined> } } }).queues.matching;
    const job = await q.getJob(`match-${id}`);
    if (job) await job.remove();
  } catch (err) {
    logger.warn({ err, tripId: id }, 'Scheduled match job removal failed (worker guards stale jobs)');
  }
}
```

`logger` already imported (line 25) — verify. Do NOT touch surge-demand removal logic (SCHEDULED never registers demand).

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "scheduledFor\|SCHEDULED" apps/backend/src/routes/trip.routes.ts | head`
Expected: ≥6 matches. Then typecheck clean + full suite green.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/routes/trip.routes.ts
git commit -m "feat(schedule): delayed matching at creation, cancel removes job"
```

---

### Task 3: Worker due-gate

**Files:**
- Modify: `apps/backend/src/workers/matching.worker.ts`
- Test: existing suite

- [ ] **Step 1: Write the failing test**

Run: `grep -n "SCHEDULED" apps/backend/src/workers/matching.worker.ts || echo "NO_WORKER_GATE"`
Expected: `NO_WORKER_GATE`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

At the TOP of the worker processor (right after `const { tripId, ... } = data` + the processing log line — read exact lines first), insert:

```ts
// Scheduled-ride due gate: delayed jobs fire at pickup−15min.
const dueTrip = await prisma.trip.findUnique({ where: { id: tripId }, select: { status: true, riderId: true, pickupLat: true, pickupLng: true } });
if (!dueTrip || (dueTrip.status !== 'SCHEDULED' && dueTrip.status !== 'MATCHING')) {
  logger.info({ tripId, status: dueTrip?.status ?? 'MISSING' }, 'Matching: trip no longer matchable, skipping');
  return;
}
if (dueTrip.status === 'SCHEDULED') {
  await prisma.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'MATCHING' } });
  void registerDemand(redis, tripId, dueTrip.pickupLat, dueTrip.pickupLng);
  io.to(`user:${dueTrip.riderId}`).emit('trip:status', { tripId, status: 'MATCHING' });
  void notifyUser(prisma, dueTrip.riderId, {
    type: 'RIDE_MATCHING_STARTED',
    title: 'Finding your driver',
    body: 'Your scheduled ride is now being matched',
    data: { tripId },
  }).catch((err) => {
    logger.warn({ err, tripId }, 'RIDE_MATCHING_STARTED notification failed');
  });
}
```

Check imports at file top: `registerDemand` — file imports `removeDemand` from surge.service (line 17 area) — extend to `{ removeDemand, registerDemand }` (verify export exists — creation route imports it from same module, so yes). `notifyUser` already imported. `logger`, `io`, `prisma`, `redis` in scope (verify names vs processor signature).

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "SCHEDULED" apps/backend/src/workers/matching.worker.ts`
Expected: ≥3 matches. Then typecheck clean + full suite green.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/workers/matching.worker.ts
git commit -m "feat(schedule): worker due-gate flips SCHEDULED to MATCHING"
```

---

### Task 4: Rider Now/Later UI

**Files:**
- Modify: `apps/rider-mobile/src/app/(tabs)/request-ride.tsx`
- Test: rider tsc new-errors-only

- [ ] **Step 1: Write the failing test**

Run: `grep -n "scheduledFor\|Later\|datetime" "apps/rider-mobile/src/app/(tabs)/request-ride.tsx" | head || echo "NO_SCHEDULE_UI"`
Expected: `NO_SCHEDULE_UI` (verify the head output is empty of schedule concepts; record actual).

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

FIRST check: `grep -n "datetimepicker" apps/rider-mobile/package.json` — if `@react-native-community/datetimepicker` is a dependency, use it; else use a plain `TextInput` placeholder `YYYY-MM-DD HH:mm` + `new Date()` parse with invalid-format error. NO new deps.

Read the submit/request section of request-ride.tsx first (find where `apiRequest('/trips'` POST body is built). Requirements:
- `when: 'now' | 'later'` state (default now) + `laterText` state; segmented toggle above the request button.
- On submit with later: parse → validate finite + in-window client-side (mirror: ≥60min, ≤7d; message `Pickup must be 1 hour to 7 days ahead`) → include `scheduledFor: date.toISOString()` in POST body.
- Success: same navigation as now-flow (verify what now-flow does — mirror it; scheduled trip appears via existing active-trip polling since SCHEDULED counts server-side... verify tracking screen handles SCHEDULED status: if its status map lacks it, map SCHEDULED → searching/waiting UI. Read trip-tracking status mapping and add SCHEDULED alongside searching if missing — small, in-scope).
- Show a clock badge when the created trip is scheduled (use response `trip.scheduledFor` — verify response shape includes trip; else skip badge, note it).
- No new i18n keys (literals + existing keys).

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "scheduledFor" "apps/rider-mobile/src/app/(tabs)/request-ride.tsx"`
Expected: ≥2 matches. Then tsc new-errors-only clean.

- [ ] **Step 5: Commit**

```bash
git add "apps/rider-mobile/src/app/(tabs)/request-ride.tsx" "apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx"
git commit -m "feat(rider): Now/Later scheduling on request screen"
```

(Stage trip-tracking.tsx ONLY if the SCHEDULED-status mapping touch was needed; if untouched, stage request-ride.tsx alone — verify with git status first.)

---

### Task 5: Staging deploy + docs + final verify

**Files:**
- Modify: `wiki/log.md`
- Deploy: staging migrate
- Test: full matrix

- [ ] **Step 1: Write the failing test**

Run: `grep -n "Scheduled rides\|scheduledFor" wiki/log.md || echo "NO_SCHEDULE_LOG"`
Expected: `NO_SCHEDULE_LOG`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

(a) Staging (from `apps/backend`):

```bash
DATABASE_URL=postgresql://ubercole:ubercole_stg_pw@localhost:5433/ubercole_staging npx prisma migrate deploy
```

Verify no pending migrations. Unreachable → BLOCKED, stop (no workarounds, no prod).

(b) Append:

```md
## 2026-09-05 — Scheduled rides (7-day window, 15-min lead, delayed jobs)
- Backend: trip_scheduled migration (SCHEDULED + scheduledFor), window helpers, delayed find-driver (jobId match-<id>), worker due-gate + RIDE_MATCHING_STARTED notify, cancel removes job, SCHEDULED counts as active. Staging deployed.
- Rider: Now/Later toggle + picker on request screen; scheduled badge; tracking handles SCHEDULED.
```

Stage only your hunk if others' hunks present.

- [ ] **Step 4: Run test to verify it passes**

Backend suite green, backend typecheck clean, rider tsc no-new-errors, eslint on backend touched files quiet.

- [ ] **Step 5: Commit**

```bash
git add wiki/log.md
git commit -m "docs: scheduled rides log entry"
```

---

## Self-Review

1. **Spec coverage:** Migration+fields → T1. Window/lead → T1 helpers + T2 validation. Delayed job + jobId → T2. Worker flip+notify → T3. Cancel+removal → T2. Active guard → T2. Fare locked → untouched (existing). Rider toggle/picker/badge → T4. Driver unchanged → no task (stated). Staging → T5. Out-of-scope (recurring, advance assign, dynamic lead, editing) → no tasks.
2. **Placeholder scan:** No TBD/TODO. Code complete. Datetimepicker branch resolved at implementation (check-then-act, both paths specified). Trip-tracking touch conditional with staging rule.
3. **Type consistency:** `scheduledFor: z.string().datetime().optional()` → `new Date(str)` → Prisma `DateTime`; `SCHEDULED` added to Prisma enum — TS status literals: creation `status: immediate ? 'MATCHING' : 'SCHEDULED'` — verify no exhaustive switch on TripStatus breaks (grep `status ===` switches in backend after edit via typecheck). Delay `number` ms fits BullMQ `delay` option. `jobId` string.
