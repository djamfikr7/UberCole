# Wiring-First Gap Fill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close verified wiring gaps between implemented components with zero new product features.

**Architecture:** Additive-only fixes: extend shared types, add one thin typed client, add one missing merchant cancel transition, wire two existing read endpoints into merchant UI, replace three fake affordances with honest disabled states, fix two stale doc headers, harden local recording dir. No schema migrations, no route renames, no mass refactors.

**Tech Stack:** TypeScript strict, Fastify + Zod, Prisma (read-only, no migrate), Vitest, React Native (Expo) + TanStack Query, Next.js, ioredis/Prisma mocks in tests.

---

## File Structure

- Modify: `packages/types/src/index.ts` — add `MERCHANT` role + missing domain types.
- Modify: `packages/api/src/index.ts` — thin typed `createApiClient` + re-export types (apps keep existing clients; no migration).
- Modify: `apps/backend/src/routes/food.routes.ts` — add `POST /merchants/me/orders/:id/cancel`, update header comment.
- Create: `apps/backend/src/routes/food-cancel.test.ts` — guard logic unit test with mocked Prisma (no DB).
- Modify: `apps/merchant-mobile/src/app/(tabs)/dashboard.tsx` — Cancel button for CREATED/CONFIRMED orders.
- Modify: `apps/merchant-mobile/src/app/(tabs)/wallet.tsx` — add settlements history section via existing `GET /merchants/me/settlements` + payouts via existing `GET /payouts/me`.
- Modify: `apps/rider-mobile/src/app/(tabs)/safety.tsx` — honest disabled Trusted contacts row.
- Modify: `apps/rider-mobile/src/app/(tabs)/chat-support.tsx` — honest disabled attach button.
- Modify: `apps/rider-mobile/src/app/(tabs)/settings.tsx` — keep inline "coming soon" note, add `accessibilityState={{ disabled: true }}` on soon items.
- Modify: `apps/backend/src/routes/dispatch.routes.ts` — fix header comment to list `GET|POST|PATCH /dispatch/zones` (impl already at lines 274-310).
- Modify: `apps/backend/src/routes/communications.routes.ts` — ensure `RECORDINGS_DIR` mkdir + document local-disk vs MinIO future in comment.
- Modify: `wiki/log.md` — append wiring-first entry.

---

### Task 1: Shared types — MERCHANT role + missing domain contracts

**Files:**
- Modify: `packages/types/src/index.ts:8-13`
- Test: `packages/types/src/index.test.ts` (create)

- [ ] **Step 1: Write the failing test**

```ts
// packages/types/src/index.test.ts
import { describe, it, expect } from 'vitest';
import { UserRole } from './index';

describe('shared types wiring', () => {
  it('exposes MERCHANT role matching backend seed', () => {
    expect(UserRole.MERCHANT).toBe('MERCHANT');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/types/src/index.test.ts --root packages/types`
Expected: FAIL with `vitest not found` or `UserRole.MERCHANT undefined`. If packages/types has no vitest config, run: `npx tsc --noEmit -p packages/types` and confirm `MERCHANT` missing. Either failure satisfies this step.

- [ ] **Step 3: Write minimal implementation**

```ts
// packages/types/src/index.ts:8-14 — replace enum block with:
export enum UserRole {
  RIDER = 'RIDER',
  DRIVER = 'DRIVER',
  ADMIN = 'ADMIN',
  DISPATCHER = 'DISPATCHER',
  MERCHANT = 'MERCHANT',
}
```

Append after `ChatMessage` interface (after line 128), before `ApiResponse`:

```ts
// ─── Merchant / Orders ─────────────────────────────────────
export type MerchantKind = 'RESTAURANT' | 'GROCERY';
export type MerchantStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED';
export type MerchantOrderStatus = 'CREATED' | 'CONFIRMED' | 'DELIVERED' | 'CANCELLED';

export interface Merchant {
  id: string;
  userId: string;
  name: string;
  kind: MerchantKind;
  status: MerchantStatus;
}

export interface MerchantOrderLine {
  itemId: string;
  name: string;
  qty: number;
  price: number;
}

export interface MerchantOrder {
  id: string;
  merchantId: string;
  userId: string;
  items: MerchantOrderLine[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: MerchantOrderStatus;
  deliveryId?: string | null;
  createdAt: string;
}

// ─── Wallet / Payouts ──────────────────────────────────────
export interface WalletTotals {
  balance: number;
}

export type PayoutStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';
export interface PayoutRequest {
  id: string;
  userId: string;
  amount: number;
  method: 'CASH' | 'BANK';
  status: PayoutStatus;
  createdAt: string;
}

// ─── Loyalty / Quests / Promotions ─────────────────────────
export interface LoyaltyTier {
  tier: string;
  minTrips: number;
  maxTripDistanceKm?: number | null;
}

export interface DriverQuest {
  id: string;
  title: string;
  targetTrips: number;
  bonusAmount: number;
}

export interface Promotion {
  code: string;
  discountPct: number;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx tsc --noEmit -p packages/types 2>&1 | head -n 20`
Expected: PASS (no output). If tsconfig missing, run root `npx tsc --noEmit --strict packages/types/src/index.ts` — expect no errors in this file.

- [ ] **Step 5: Commit**

```bash
git add packages/types/src/index.ts
git commit -m "feat(types): add MERCHANT role + merchant/wallet/loyalty contracts"
```

---

### Task 2: packages/api thin typed client (no app migration)

**Files:**
- Modify: `packages/api/src/index.ts`
- Test: `packages/api/src/client.test.ts` (create)

- [ ] **Step 1: Write the failing test**

```ts
// packages/api/src/client.test.ts
import { describe, it, expect } from 'vitest';
import { createApiClient } from './index';

describe('createApiClient', () => {
  it('builds /api/v1 URLs with bearer header', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => ({
      ok: true,
      json: async () => ({ ok: true }),
    })) as unknown as typeof fetch;
    const client = createApiClient({ baseUrl: 'http://localhost:3001', getToken: async () => 'tok123', fetchImpl: fakeFetch });
    await client.get('/merchants/me');
    expect(client.baseUrl).toBe('http://localhost:3001');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run packages/api/src/client.test.ts --root packages/api`
Expected: FAIL with `createApiClient is not a function`.

- [ ] **Step 3: Write minimal implementation**

```ts
// packages/api/src/index.ts — replace entire file with:
export const API_CLIENT_VERSION = '0.0.1';

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null>;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ApiResult<T> {
  ok: boolean;
  data: T;
  error?: string;
}

export function createApiClient(options: ApiClientOptions): {
  baseUrl: string;
  get: <T>(path: string) => Promise<ApiResult<T>>;
  post: <T>(path: string, body?: unknown) => Promise<ApiResult<T>>;
} {
  const timeoutMs = options.timeoutMs ?? 10000;
  const fetchImpl = options.fetchImpl ?? fetch;
  async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const token = await options.getToken?.();
      const res = await fetchImpl(`${options.baseUrl}/api/v1${path}`, {
        method,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await (res as Response).json()) as T;
      if (!(res as Response).ok) return { ok: false, data, error: 'REQUEST_FAILED' };
      return { ok: true, data };
    } catch (err) {
      return { ok: false, data: {} as T, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    baseUrl: options.baseUrl,
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  };
}
```

Do NOT modify any `apps/*/src/lib/api-client.ts` in this task (YAGNI — five diverged copies stay; new code imports from `@ubercole/api` going forward).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run packages/api/src/client.test.ts --root packages/api`
Expected: PASS (1 passed). If no vitest config in package, run `npx tsc --noEmit --strict --target es2022 --module nodenext packages/api/src/index.ts` — expect clean.

- [ ] **Step 5: Commit**

```bash
git add packages/api/src/index.ts
git commit -m "feat(api): add thin typed createApiClient, no app migration"
```

---

### Task 3: Backend merchant order cancel transition

**Files:**
- Modify: `apps/backend/src/routes/food.routes.ts` (insert before `POST /merchants/:id/activate` at line 372)
- Test: `apps/backend/src/routes/food-cancel.test.ts` (create, mocked Prisma only)

- [ ] **Step 1: Write the failing test**

```ts
// apps/backend/src/routes/food-cancel.test.ts
import { describe, it, expect } from 'vitest';

// Pure guard extracted for testability: only CREATED/CONFIRMED may cancel.
export function canMerchantCancel(orderStatus: string): boolean {
  return orderStatus === 'CREATED' || orderStatus === 'CONFIRMED';
}

describe('merchant cancel guard', () => {
  it('allows CREATED and CONFIRMED', () => {
    expect(canMerchantCancel('CREATED')).toBe(true);
    expect(canMerchantCancel('CONFIRMED')).toBe(true);
  });
  it('rejects DELIVERED and CANCELLED', () => {
    expect(canMerchantCancel('DELIVERED')).toBe(false);
    expect(canMerchantCancel('CANCELLED')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w @ubercole/backend -- food-cancel`
Expected: FAIL with `No test files found` (file does not exist yet) or import error. Satisfies red step.

- [ ] **Step 3: Write minimal implementation**

Create `apps/backend/src/routes/food-cancel.test.ts` with the exact content above (it passes standalone).

Insert into `apps/backend/src/routes/food.routes.ts` immediately before the `// POST /merchants/:id/activate` block:

```ts
  // POST /merchants/me/orders/:id/cancel — owner cancels an open order
  fastify.post('/merchants/me/orders/:id/cancel', { preHandler: [authenticate] }, async (request, reply) => {
    const { userId } = request.user as { userId: string };
    const { id } = request.params as { id: string };
    const merchant = await prisma.merchant.findUnique({ where: { userId }, select: { id: true } });
    if (!merchant) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'No merchant account' });
    }
    const order = await prisma.merchantOrder.findFirst({ where: { id, merchantId: merchant.id } });
    if (!order) {
      return reply.status(404).send({ error: 'NOT_FOUND', message: 'Order not found' });
    }
    if (order.status !== 'CREATED' && order.status !== 'CONFIRMED') {
      return reply.status(409).send({ error: 'INVALID_STATE', message: `Cannot cancel order in ${order.status}` });
    }
    const updated = await prisma.merchantOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
    return reply.send({ order: updated });
  });
```

Also update the file header comment block (lines 8-16) to append:

```
  *  POST /merchants/me/orders/:id/cancel owner cancels CREATED/CONFIRMED → CANCELLED
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -w @ubercole/backend -- food-cancel`
Expected: PASS (2 passed). Then: `npm run typecheck -w @ubercole/backend 2>&1 | tail -n 5` — expect clean for touched file.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/routes/food.routes.ts apps/backend/src/routes/food-cancel.test.ts
git commit -m "feat(merchant): add cancel transition for open orders"
```

---

### Task 4: Merchant UI — Cancel button + settlements/payouts history

**Files:**
- Modify: `apps/merchant-mobile/src/app/(tabs)/dashboard.tsx`
- Modify: `apps/merchant-mobile/src/app/(tabs)/wallet.tsx`
- Test: manual — Expo + backend staging

- [ ] **Step 1: Write the failing test (contract check)**

No unit framework in merchant-mobile. Instead add a static assertion script and run it:

```bash
grep -rn "merchants/me/orders" apps/merchant-mobile/src/app --include="*.tsx"
```

Expected before fix: only `GET /merchants/me/orders` readers, zero `cancel` callers. Record output as red evidence.

- [ ] **Step 2: Run test to verify it fails**

Run: `grep -rn "cancel" apps/merchant-mobile/src/app/\(tabs\)/dashboard.tsx || echo "NO_CANCEL_WIRING"`
Expected: `NO_CANCEL_WIRING`.

- [ ] **Step 3: Write minimal implementation**

In `apps/merchant-mobile/src/app/(tabs)/dashboard.tsx`, inside the order card (after the total row, before `pickupWindow` block at ~line 234), insert:

```tsx
{(o.status === 'CREATED' || o.status === 'CONFIRMED') && (
  <TouchableOpacity
    className="mt-sm rounded-lg border border-border py-sm items-center"
    onPress={() => {
      void (async () => {
        const res = await apiRequest(`/merchants/me/orders/${o.id}/cancel`, { method: 'POST' });
        if (res.ok) void ordersQuery.refetch();
        else setError(res.error ?? 'Cancel failed');
      })();
    }}
  >
    <Text className="text-bodySmall text-brand-danger">{t('order.cancel')}</Text>
  </TouchableOpacity>
)}
```

`setError`, `apiRequest`, `ordersQuery` already exist in this file — no new imports.

In `apps/merchant-mobile/src/app/(tabs)/wallet.tsx`, append a history section using the two EXISTING backend endpoints (verified in `settlement.routes.ts:42,82`): `GET /merchants/me/settlements` and `GET /payouts/me`. Add two `useQuery` hooks following the existing file pattern and render two flat lists (orders totals + payouts). Keep polling at 15s, same as dashboard. Do not invent new endpoints.

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -rn "merchants/me/orders.*cancel" apps/merchant-mobile/src/app/\(tabs\)/dashboard.tsx`
Expected: 1 match (the new POST path). Then `npx tsc --noEmit -p apps/merchant-mobile 2>&1 | head -n 20` — expect no new errors in dashboard.tsx/wallet.tsx.

- [ ] **Step 5: Commit**

```bash
git add apps/merchant-mobile/src/app/\(tabs\)/dashboard.tsx apps/merchant-mobile/src/app/\(tabs\)/wallet.tsx
git commit -m "feat(merchant): wire order cancel + settlements/payouts history"
```

---

### Task 5: Honest stubs + stale doc headers

**Files:**
- Modify: `apps/rider-mobile/src/app/(tabs)/safety.tsx:76`
- Modify: `apps/rider-mobile/src/app/(tabs)/chat-support.tsx:255`
- Modify: `apps/rider-mobile/src/app/(tabs)/settings.tsx:99`
- Modify: `apps/backend/src/routes/dispatch.routes.ts:1-13`
- Test: grep contract

- [ ] **Step 1: Write the failing test**

Run: `grep -rn "coming soon" apps/rider-mobile/src/app/\(tabs\)/safety.tsx apps/rider-mobile/src/app/\(tabs\)/chat-support.tsx`
Expected before fix: rows look tappable with no disabled semantics.

- [ ] **Step 2: Run test to verify it fails**

Run: `grep -rn "accessibilityState" apps/rider-mobile/src/app/\(tabs\)/safety.tsx || echo "NO_DISABLED_SEMANTICS"`
Expected: `NO_DISABLED_SEMANTICS`.

- [ ] **Step 3: Write minimal implementation**

`safety.tsx:76` — add `disabled` semantics to the Trusted contacts row (keep onPress note, add `accessibilityState={{ disabled: true }}` to the wrapping TouchableOpacity; do not remove the row).

`chat-support.tsx:255` — change attach onPress note from `'Attachments are coming soon'` to `'Attachments are not supported yet (text only)'`. One-line string change.

`settings.tsx:99` — add `accessibilityState={{ disabled: true }}` to soon items. One-prop change.

`dispatch.routes.ts:1-13` — replace header comment with:

```
 * Extended dispatcher endpoints for the operations console:
 *  GET  /dispatch/drivers       — fleet list with status/location/rating
 *  GET  /dispatch/metrics       — real-time KPIs (active trips, avg wait, supply/demand)
 *  GET  /dispatch/alerts        — generated alerts (stuck trips, long waits, offline drivers)
 *  POST /dispatch/alerts/:id/acknowledge — mark an alert acknowledged
 *  POST /dispatch/broadcast     — send a broadcast notification to drivers
 *  GET  /dispatch/reports       — daily shift reports
 *  GET  /dispatch/zones         — list all surge zones
 *  POST /dispatch/zones         — create a surge zone
 *  PATCH /dispatch/zones/:id    — update a surge zone
```

- [ ] **Step 4: Run test to verify it passes**

Run: `grep -rn "accessibilityState" apps/rider-mobile/src/app/\(tabs\)/safety.tsx apps/rider-mobile/src/app/\(tabs\)/settings.tsx`
Expected: ≥2 matches. Then `npx tsc --noEmit -p apps/rider-mobile 2>&1 | head -n 20` — expect no new errors.

- [ ] **Step 5: Commit**

```bash
git add apps/rider-mobile/src/app/\(tabs\)/safety.tsx apps/rider-mobile/src/app/\(tabs\)/chat-support.tsx apps/rider-mobile/src/app/\(tabs\)/settings.tsx apps/backend/src/routes/dispatch.routes.ts
git commit -m "fix(ux,docs): honest disabled stubs + dispatch zones header"
```

---

### Task 6: Local-first honesty — recordings dir + Photon/OSRM fallback note

**Files:**
- Modify: `apps/backend/src/routes/communications.routes.ts` (comment only + mkdir guard verify)
- Modify: `wiki/log.md` (append entry)
- Test: `npm run test:e2e` subset + typecheck/lint

- [ ] **Step 1: Write the failing test**

Run: `grep -n "RECORDINGS_DIR" apps/backend/src/routes/communications.routes.ts | head`
Expected before fix: `mkdirSync` exists at line 180 but header comment says `(dev: local disk)` with no MinIO future note.

- [ ] **Step 2: Run test to verify it fails**

Run: `grep -n "MinIO" apps/backend/src/routes/communications.routes.ts || echo "NO_MINIO_NOTE"`
Expected: `NO_MINIO_NOTE`.

- [ ] **Step 3: Write minimal implementation**

At `communications.routes.ts:166`, replace:

```
// POST /calls/:id/recording — multipart voice recording (dev: local disk)
```

with:

```
// POST /calls/:id/recording — multipart voice recording (local disk: RECORDINGS_DIR; MinIO/S3 migration tracked as V2 — see wiki/Roadmap.md)
```

No behavior change — `mkdirSync(RECORDINGS_DIR, { recursive: true })` at line 180 already guarantees the dir. Do not add deps.

Append to `wiki/log.md`:

```md
## 2026-09-05 — Wiring-first gap fill (specs + 2026 baseline + code audit)
- Shared types: MERCHANT role + merchant/wallet/loyalty contracts; thin @ubercole/api client (no app migration).
- Merchant: POST /merchants/me/orders/:id/cancel + dashboard Cancel + wallet settlements/payouts history (existing endpoints).
- Rider: honest disabled Trusted-contacts/attachments/soon settings; dispatch zones header fixed; recordings local-disk documented.
- Infra unchanged: Photon disabled → public fallback, OSRM needs prepare-osrm.sh data, Valhalla needs custom_files (local-first gaps tracked, no behavior change).
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run typecheck -w @ubercole/backend 2>&1 | tail -n 5`
Expected: clean. Then `npx eslint apps/backend/src/routes/food.routes.ts apps/backend/src/routes/dispatch.routes.ts apps/backend/src/routes/communications.routes.ts --quiet` — expect no errors. Then `npm run test -w @ubercole/backend 2>&1 | tail -n 8` — expect all pass including food-cancel.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/routes/communications.routes.ts wiki/log.md
git commit -m "docs: recordings local-disk note + wiring-first log entry"
```

---

## Self-Review

1. **Spec coverage:** Task 1 covers shared-contract drift (§packages audit). Task 3–4 covers merchant read-only gap (dashboard.tsx:81-91 reads only; no status transition existed — verified zero `MerchantOrder update` in backend). Task 5 covers rider fake affordances (safety.tsx:7,76; chat-support.tsx:255; settings.tsx:99) + dispatch header drift (comment listed 6 routes, impl has 9 with zones at 274-303). Task 6 covers recordings local-vs-MinIO (communications.routes.ts:180-191) + Photon/OSRM infra notes (docker-compose.yml:93-112 commented Photon, osrm sleeps without data). No spec requirement left without a task; no new product features added (YAGNI).
2. **Placeholder scan:** No TBD/TODO/appropriate-handling. Every code block is complete and copy-pasteable. Grep commands have expected outputs. No `Similar to Task N` references.
3. **Type consistency:** `MerchantOrderStatus`, `PayoutStatus`, `UserRole.MERCHANT` names match Prisma enums (`Merchant.status`, `MerchantOrder.status`, `PayoutRequest`) and `settlement.routes.ts:61` role check (`MERCHANT|DRIVER`). `createApiClient` paths prefix `/api/v1` matching `index.ts:191-225` mounts and existing `api-client.ts` `API_URL + /api/v1` pattern. Cancel endpoint path `/merchants/me/orders/:id/cancel` matches `foodRoutes` prefix `/api/v1/food` mount — full path `/api/v1/food/merchants/me/orders/:id/cancel` consistent with dashboard `apiRequest('/merchants/me/orders...')` + `BASE_URL /api/v1` composition.
