# Trip-Start PIN Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Random 4-digit pickup PIN per trip; driver enters it to start (`POST /trips/:id/start`); PIN never visible to drivers.

**Architecture:** New `trip-pin.ts` service (generate/format/attempts/redact pure helpers) + one migration (`startPin`, `pinAttempts`) + PIN at creation + role redaction on trip GETs + dedicated start endpoint (also the real production start transition) + rider card + driver entry with existing fallbacks kept.

**Tech Stack:** Prisma migrate, Fastify + Zod, `node:crypto`, Vitest, Expo RN.

---

## File Structure

- Modify: `apps/backend/prisma/schema.prisma` — Trip += `startPin String?`, `pinAttempts Int @default(0)`.
- Create: migration via `npx prisma migrate dev --name trip_start_pin` (dev DB only).
- Create: `apps/backend/src/services/trip-pin.ts` + `apps/backend/src/services/trip-pin.test.ts`.
- Modify: `apps/backend/src/routes/trip.routes.ts` — creation, GET redaction, `POST /:id/start`.
- Modify: `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx` — PIN card.
- Modify: `apps/driver-mobile/src/app/(tabs)/active-trip.tsx` — PIN entry, real-endpoint-first.
- Modify: `wiki/log.md` — append entry.

---

### Task 1: Migration + PIN helpers + unit tests

**Files:**
- Modify: `apps/backend/prisma/schema.prisma`
- Create: `apps/backend/prisma/migrations/<ts>_trip_start_pin/migration.sql` (via migrate dev)
- Create: `apps/backend/src/services/trip-pin.ts`
- Create: `apps/backend/src/services/trip-pin.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// apps/backend/src/services/trip-pin.test.ts
import { describe, it, expect } from 'vitest';
import { generateStartPin, isPinFormat, canAttemptPin, redactStartPin } from './trip-pin';

describe('trip PIN helpers', () => {
  it('generates 4-digit PINs', () => {
    for (let i = 0; i < 50; i++) {
      const pin = generateStartPin();
      expect(pin).toMatch(/^\d{4}$/);
    }
  });
  it('validates format', () => {
    expect(isPinFormat('1234')).toBe(true);
    expect(isPinFormat('123')).toBe(false);
    expect(isPinFormat('abcd')).toBe(false);
    expect(isPinFormat('')).toBe(false);
  });
  it('locks out after 5 attempts', () => {
    expect(canAttemptPin(0)).toBe(true);
    expect(canAttemptPin(4)).toBe(true);
    expect(canAttemptPin(5)).toBe(false);
  });
  it('redacts PIN from non-riders and pre-match riders', () => {
    const trip = { id: 't', riderId: 'r1', status: 'MATCHED', startPin: '1234' } as any;
    expect((redactStartPin(trip, { role: 'RIDER', userId: 'r1' }) as any).startPin).toBe('1234');
    expect((redactStartPin(trip, { role: 'DRIVER', userId: 'd1' }) as any).startPin).toBeNull();
    const early = { ...trip, status: 'MATCHING' };
    expect((redactStartPin(early, { role: 'RIDER', userId: 'r1' }) as any).startPin).toBeNull();
    const admin = redactStartPin(trip, { role: 'ADMIN', userId: 'a' }) as any;
    expect(admin.startPin).toBe('1234');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w @ubercole/backend -- trip-pin`
Expected: FAIL (no such file / not a function).

- [ ] **Step 3: Write minimal implementation**

(a) `schema.prisma` Trip model: read the Status & Timing block (lines ~375-383: `cancelReason String?`), insert after it:

```prisma
  // Pickup PIN verification (rider shows, driver enters to start)
  startPin    String?
  pinAttempts Int     @default(0)
```

(b) Generate the migration against the DEV database only (from `apps/backend` dir, dev `DATABASE_URL` from its `.env` — do NOT point at staging here):

```bash
npx prisma migrate dev --name trip_start_pin
```

Verify: new dir `apps/backend/prisma/migrations/<timestamp>_trip_start_pin/migration.sql` contains `startPin` + `pinAttempts`. If migrate prompts and hangs, use non-interactive env `CHECKPOINT_DISABLE=1` — never pass `--create-only` without applying (dev DB must have the columns for tests/typecheck).

(c) `apps/backend/src/services/trip-pin.ts`:

```ts
import { randomInt } from 'node:crypto';

/** Max wrong-PIN attempts before lockout. */
export const PIN_MAX_ATTEMPTS = 5;

/** Crypto-random 4-digit pickup PIN. */
export function generateStartPin(): string {
  return String(randomInt(1000, 10_000));
}

/** True for exactly 4 ASCII digits. */
export function isPinFormat(pin: unknown): boolean {
  return typeof pin === 'string' && /^\d{4}$/.test(pin);
}

/** False once attempts reach the lockout threshold. */
export function canAttemptPin(attempts: number): boolean {
  return attempts < PIN_MAX_ATTEMPTS;
}

export interface PinViewer {
  role: string;
  userId: string;
}

/**
 * Returns the trip with startPin nulled unless the viewer may see it:
 * the owning rider from MATCHED on, or ADMIN/DISPATCHER support roles.
 * Drivers NEVER receive the PIN through this helper.
 */
export function redactStartPin<T extends { riderId: string; status: string; startPin?: string | null }>(
  trip: T,
  viewer: PinViewer,
): T {
  const revealed =
    (viewer.role === 'RIDER' && trip.riderId === viewer.userId && trip.status !== 'REQUESTED' && trip.status !== 'MATCHING') ||
    viewer.role === 'ADMIN' ||
    viewer.role === 'DISPATCHER';
  if (revealed) return trip;
  return { ...trip, startPin: null };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -w @ubercole/backend -- trip-pin`
Expected: PASS (4 passed). Then `npm run typecheck -w @ubercole/backend` clean (Prisma client regenerates via migrate).

- [ ] **Step 5: Commit**

```bash
git add apps/backend/prisma/schema.prisma apps/backend/prisma/migrations/*_trip_start_pin apps/backend/src/services/trip-pin.ts apps/backend/src/services/trip-pin.test.ts
git commit -m "feat(pin): startPin migration + PIN helpers with redaction"
```

Use the exact migration dir name from Step 3 (glob `_trip_start_pin` is safe — only one such dir exists).

---

### Task 2: Creation wiring + GET redaction

**Files:**
- Modify: `apps/backend/src/routes/trip.routes.ts`
- Test: existing suite

- [ ] **Step 1: Write the failing test**

Run: `grep -n "startPin" apps/backend/src/routes/trip.routes.ts || echo "NO_PIN_WIRING"`
Expected: `NO_PIN_WIRING`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record `NO_PIN_WIRING`.

- [ ] **Step 3: Write minimal implementation**

(a) Add import (after line 16 chargeTrip import):

```ts
import { generateStartPin, redactStartPin } from '../services/trip-pin.js';
```

(b) Trip creation (line ~193 `routeEncoded,` inside `tx.trip.create data`): add `startPin: generateStartPin(),` after it.

(c) `GET /trips` list (after `prisma.trip.findMany`, before `return reply.send({ trips`): map results:

```ts
const viewer = { role, userId } as { role: string; userId: string };
const visibleTrips = trips.map((t) => redactStartPin(t, viewer));
```

and send `visibleTrips` instead of `trips` (keep pagination identical). `role`/`userId` are already destructured at the top of that handler — verify names before editing.

(d) `GET /trips/:id` (after the RIDER 403 check, before `return reply.send({ trip })`):

```ts
return reply.send({ trip: redactStartPin(trip, { role, userId }) });
```

`role`/`userId` already destructured there — verify.

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "startPin" apps/backend/src/routes/trip.routes.ts`
Expected: ≥4 matches (import, creation, 2× redact). Then typecheck clean + full backend suite green.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/routes/trip.routes.ts
git commit -m "feat(pin): issue PIN at creation, redact on trip reads"
```

---

### Task 3: POST /trips/:id/start endpoint

**Files:**
- Modify: `apps/backend/src/routes/trip.routes.ts`
- Test: existing suite (pure logic covered in Task 1)

- [ ] **Step 1: Write the failing test**

Run: `grep -n "'/:id/start'\|/start" apps/backend/src/routes/trip.routes.ts || echo "NO_START_ROUTE"`
Expected: `NO_START_ROUTE`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

(a) Header comment (line 9 area): after the rate line insert:
```
 * - POST   /trips/:id/start — driver starts trip with pickup PIN
```

(b) Schema after `tipTripSchema` (or after `rateTripSchema` if tips merged differently — read the file; place adjacent to rate/tip schemas):

```ts
const startTripSchema = z.object({
  pin: z.string().max(10).optional(),
});
```

(c) Insert after the rate block's closing `});` (and after the tip block if present — read the file; the start route goes right after tip/rate, before sim-assign):

```ts
  // POST /trips/:id/start — driver starts trip with pickup PIN (also the
  // production start transition; sim-advance remains as legacy fallback)
  fastify.post('/:id/start', { preHandler: [authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parseResult = startTripSchema.safeParse(request.body ?? {});
    if (!parseResult.success) return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parseResult.error.flatten() });

    const { userId } = request.user as { userId: string };
    const trip = await prisma.trip.findUnique({ where: { id } });
    if (!trip) return reply.status(404).send({ error: 'NOT_FOUND', message: 'Trip not found' });

    const driverProfile = trip.driverId
      ? await prisma.driverProfile.findUnique({ where: { id: trip.driverId }, select: { userId: true } })
      : null;
    if (!driverProfile || driverProfile.userId !== userId) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Only the trip driver can start the trip' });
    }
    if (trip.status !== 'ARRIVED') {
      return reply.status(409).send({ error: 'TRIP_NOT_ARRIVED', message: 'Trip must be ARRIVED to start' });
    }

    // Legacy trips predate PINs — start without a check.
    if (trip.startPin == null) {
      const started = await prisma.trip.update({
        where: { id },
        data: { status: 'IN_PROGRESS', startedAt: new Date() },
      });
      emitToTripRoom(id, 'trip:status', { tripId: id, status: 'IN_PROGRESS' });
      return reply.send({ trip: redactStartPin(started, { role: 'DRIVER', userId }) });
    }

    if (!canAttemptPin(trip.pinAttempts)) {
      return reply.status(429).send({ error: 'PIN_ATTEMPTS_EXCEEDED', message: 'Too many wrong PIN attempts' });
    }
    if (!isPinFormat(parseResult.data.pin) || parseResult.data.pin !== trip.startPin) {
      await prisma.trip.update({ where: { id }, data: { pinAttempts: { increment: 1 } } });
      return reply.status(422).send({ error: 'PIN_MISMATCH', message: 'Wrong pickup PIN' });
    }
    const started = await prisma.trip.update({
      where: { id },
      data: { status: 'IN_PROGRESS', startedAt: new Date(), pinAttempts: 0 },
    });
    emitToTripRoom(id, 'trip:status', { tripId: id, status: 'IN_PROGRESS' });
    return reply.send({ trip: redactStartPin(started, { role: 'DRIVER', userId }) });
  });
```

Add `canAttemptPin, isPinFormat` to the trip-pin import from Task 2. `emitToTripRoom` already imported (line 21). Verify `startedAt` is a real Trip field (schema line 380: yes).

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "id/start" apps/backend/src/routes/trip.routes.ts`
Expected: ≥1 match. Then typecheck clean + full suite green.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/routes/trip.routes.ts
git commit -m "feat(pin): POST /trips/:id/start with PIN check + attempts lockout"
```

---

### Task 4: Rider PIN card

**Files:**
- Modify: `apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx`
- Test: `npx tsc --noEmit -p apps/rider-mobile` (new-errors-only)

- [ ] **Step 1: Write the failing test**

Run: `grep -n "startPin\|Pickup PIN" "apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx" || echo "NO_RIDER_PIN"`
Expected: `NO_RIDER_PIN`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

Read the arrived view (~line 631: `isArrived` block) and the StatusHeader/enroute section first. Requirements:
- Extend the trip type/interface in this file with `startPin?: string | null` (find the local Trip interface — do not touch shared packages).
- Render a PIN card when `status` is enroute (`driver_enroute`/`matched` per local `status` mapping at lines ~70-80 — verify exact local status strings) or `arrived` AND `trip.startPin` non-null: label `Pickup PIN — show it to your driver`, digits spaced (`startPin.split('').join(' ')`), large mono-ish text. Place above the driver sheet (line ~831) so it is visible in both phases.
- Hidden before MATCHED automatically (backend redacts pre-match → null → card hidden). No new imports unless needed. No new i18n keys (literals OK).

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "startPin" "apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx"`
Expected: ≥3 matches (type, card, guard). Then tsc new-errors-only clean.

- [ ] **Step 5: Commit**

```bash
git add "apps/rider-mobile/src/app/(tabs)/trip-tracking.tsx"
git commit -m "feat(rider): pickup PIN card on tracking screen"
```

---

### Task 5: Driver PIN entry (real-endpoint-first)

**Files:**
- Modify: `apps/driver-mobile/src/app/(tabs)/active-trip.tsx`
- Test: `npx tsc --noEmit -p apps/driver-mobile` (new-errors-only)

- [ ] **Step 1: Write the failing test**

Run: `grep -n "startPin\|/start\|Enter PIN" "apps/driver-mobile/src/app/(tabs)/active-trip.tsx" || echo "NO_DRIVER_PIN"`
Expected: `NO_DRIVER_PIN`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

Read the arrived frame (~line 471 `I've arrived at pickup` / line 478 Start trip button) and the `advance` + `api`/`emitTripStatusUpdate` helpers first. Requirements:
- Add `pin` state (string) + `pinError` state. In the ARRIVED frame, above the Start trip button, render a 4-digit `TextInput` (`keyboardType="numeric"`, `maxLength={4}`, placeholder `Pickup PIN from rider`).
- New `startWithPin` handler: `POST /api/v1/trips/${trip.id}/start { pin }` via existing `api.post`; on success `setPhase('IN_PROGRESS')` + `loadTrip()` (mirror `advance` success path); on PIN_MISMATCH show `Wrong PIN — X attempts left` (do not reveal remaining count from backend? backend gives no count — show generic `Wrong PIN, try again`); on 429 show `Too many attempts — contact dispatcher`; on 404 (endpoint absent on old backend) fall back to existing `advance('IN_PROGRESS')`; always `setBusy` guard like `advance`.
- Keep `advance` and its socket fallback untouched. No new imports beyond what's present (`TextInput` — verify import, add if missing). No new i18n keys.

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -n "/start" "apps/driver-mobile/src/app/(tabs)/active-trip.tsx"`
Expected: ≥1 match. Then tsc new-errors-only clean.

- [ ] **Step 5: Commit**

```bash
git add "apps/driver-mobile/src/app/(tabs)/active-trip.tsx"
git commit -m "feat(driver): pickup PIN entry with real start endpoint"
```

---

### Task 6: Staging deploy + docs + final verify

**Files:**
- Modify: `wiki/log.md` (append)
- Deploy: staging DB migrate (below)
- Test: full suite + typechecks + lint

- [ ] **Step 1: Write the failing test**

Run: `grep -n "start PIN\|startPin" wiki/log.md || echo "NO_PIN_LOG"`
Expected: `NO_PIN_LOG`.

- [ ] **Step 2: Run test to verify it fails**

Same command — record.

- [ ] **Step 3: Write minimal implementation**

(a) Deploy the migration to the STAGING database backing the live platform (local Docker, creds already committed in repo scripts — local-only, no cloud):

```bash
DATABASE_URL=postgresql://ubercole:ubercole_stg_pw@localhost:5433/ubercole_staging npx prisma migrate deploy
```

Run from `apps/backend`. Verify output ends with no pending migrations. If staging DB is unreachable, report BLOCKED (do not invent workarounds, do not touch prod — there is no prod).

(b) Append to `wiki/log.md`:

```md
## 2026-09-05 — Trip-start PIN verification (stored random PIN, 100% driver flow)
- Backend: trip_start_pin migration (startPin/pinAttempts), PIN issued at creation, redacted on reads except rider-owner/support, POST /trips/:id/start (ARRIVED→IN_PROGRESS, 5-attempt lockout, legacy null-PIN start, trip:status emit). Deployed to staging via migrate deploy.
- Rider: pickup PIN card on tracking (enroute/arrived). Driver: PIN entry, real-endpoint-first with sim-advance/socket fallbacks kept.
```

(c) If `wiki/log.md` has others' unstaged hunks, stage only your hunk.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -w @ubercole/backend 2>&1 | tail -n 4` (all green), `npm run typecheck -w @ubercole/backend` (clean), `npx tsc --noEmit -p apps/rider-mobile` + `-p apps/driver-mobile` (no new errors), `npx eslint apps/backend/src/services/trip-pin.ts apps/backend/src/services/trip-pin.test.ts apps/backend/src/routes/trip.routes.ts --quiet` (clean).

- [ ] **Step 5: Commit**

```bash
git add wiki/log.md
git commit -m "docs: trip-start PIN log entry"
```

---

## Self-Review

1. **Spec coverage:** Migration+fields → T1. Issue-at-creation → T2. Redaction incl. driver-never → T1 helper + T2 GETs. Start table (404/403/409/legacy/422/429/200+emit) → T3. Rider card enroute/arrived, hidden pre-match → T4 (backend null pre-match). Driver entry + fallback → T5. Staging deploy → T6. Out-of-scope items have no tasks (correct).
2. **Placeholder scan:** No TBD/TODO/appropriate-handling. Code complete. Grep red-steps exact. No cross-task shorthand.
3. **Type consistency:** `startPin String?` ↔ `string | null` in helper generics; `pinAttempts Int` ↔ `canAttemptPin(number)`; Zod `pin optional string` + `isPinFormat` narrows to 4 digits (plan Step T3 handles undefined via format check — `isPinFormat(undefined)` is false → mismatch path, correct). `redactStartPin` generic preserves trip type for both list and detail responses. `startedAt` exists (schema:380).
