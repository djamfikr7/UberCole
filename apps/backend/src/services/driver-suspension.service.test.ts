/**
 * driver-suspension.service.test.ts — Unit tests for automated driver suspension.
 *
 * Tests evaluateSuspension thresholds (rating, unconfirmed payments, complaints,
 * cancellation rate), escalation from temporary to permanent, applySuspension,
 * liftSuspension, processExpiredSuspensions, and getDriverPerformance.
 *
 * Uses a mock PrismaClient — no database needed.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  evaluateSuspension,
  applySuspension,
  liftSuspension,
  checkAndApplyAutoSuspension,
  getDriverPerformance,
  processExpiredSuspensions,
} from './driver-suspension.service.js';
import type { PrismaClient } from '@prisma/client';

// ─── Threshold constants (must match payments.service.ts) ───
const LOW_RATING_THRESHOLD = 3.0;
const UNCONFIRMED_PAYMENT_THRESHOLD = 15;
const COMPLAINT_THRESHOLD = 10;
const ESCALATION_TO_PERMANENT = 3;

// ─── Mock Prisma Factory ─────────────────────────────────────

function createMockPrisma(overrides: {
  driver?: Record<string, unknown> | null;
  pastTempSuspensions?: number;
  totalSuspensions?: number;
  activeSuspensions?: Array<Record<string, unknown>>;
  suspendedDriver?: Record<string, unknown> | null;
  /** Live count of PENDING cash payments (authoritative for the rule). */
  unconfirmedPayments?: number;
} = {}): PrismaClient {
  const defaultDriver = {
    id: 'driver-1',
    userId: 'user-1',
    status: 'ONLINE',
    ratingAvg: 4.5,
    totalTrips: 50,
    completedTrips30d: 40,
    cancelledTrips30d: 5,
    unconfirmedPayments: 0,
    lateConfirmations: 0,
    complaintCount: 0,
    acceptanceRate: 0.9,
    cancellationsRate: 0,
    suspensions: overrides.activeSuspensions ?? [],
    ...overrides.driver,
  };

  return {
    driverProfile: {
      findUnique: vi.fn().mockResolvedValue(
        overrides.driver === null ? null : { ...defaultDriver, ...(overrides.driver ?? {}) },
      ),
      update: vi.fn().mockResolvedValue({}),
    },
    payment: {
      count: vi.fn().mockResolvedValue(overrides.unconfirmedPayments ?? 0),
    },
    driverSuspension: {
      count: vi.fn().mockResolvedValue(overrides.pastTempSuspensions ?? 0),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockImplementation((args: { where: { id: string } }) => {
        if (args.where.id === 'suspension-lifted') {
          return Promise.resolve({ id: 'suspension-lifted', driverId: 'driver-1', liftedAt: new Date(), liftedBy: 'admin-1' });
        }
        if (args.where.id === 'suspension-active') {
          return Promise.resolve({ id: 'suspension-active', driverId: 'driver-1', liftedAt: null, type: 'TEMPORARY' });
        }
        return Promise.resolve(null);
      }),
      create: vi.fn().mockResolvedValue({ id: 'new-suspension' }),
      update: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockImplementation(async (fn: any) => {
      return fn({
        driverSuspension: {
          create: vi.fn().mockResolvedValue({ id: 'new-suspension' }),
          update: vi.fn().mockResolvedValue({}),
        },
        driverProfile: {
          update: vi.fn().mockResolvedValue({}),
        },
      });
    }),
  } as unknown as PrismaClient;
}

// ─── evaluateSuspension ──────────────────────────────────────

describe('evaluateSuspension', () => {
  it('returns null when driver not found', async () => {
    const prisma = createMockPrisma({ driver: null });
    const result = await evaluateSuspension(prisma, 'nonexistent');
    expect(result).toBeNull();
  });

  it('returns null when driver already has an active suspension', async () => {
    const prisma = createMockPrisma({
      activeSuspensions: [{ id: 's1', type: 'TEMPORARY', liftedAt: null }],
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('returns null when driver status is SUSPENDED_TEMPORARY', async () => {
    const prisma = createMockPrisma({
      driver: { status: 'SUSPENDED_TEMPORARY', suspensions: [] },
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('returns null for a healthy driver (no threshold breaches)', async () => {
    const prisma = createMockPrisma();
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('recommends TEMPORARY suspension for low rating (< 3.0) with 10+ trips', async () => {
    const prisma = createMockPrisma({
      driver: { ratingAvg: 2.5, totalTrips: 15, suspensions: [] },
      pastTempSuspensions: 0,
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.shouldSuspend).toBe(true);
    expect(result!.type).toBe('TEMPORARY');
    expect(result!.reason).toContain('Rating');
  });

  it('does not suspend for low rating with fewer than 10 trips (insufficient data)', async () => {
    const prisma = createMockPrisma({
      driver: { ratingAvg: 2.0, totalTrips: 5, suspensions: [] },
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('recommends suspension for 15+ live unconfirmed cash payments', async () => {
    const prisma = createMockPrisma({
      driver: { suspensions: [] },
      unconfirmedPayments: 15, // authoritative live count
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.shouldSuspend).toBe(true);
    expect(result!.reason).toContain('unconfirmed');
  });

  it('does NOT suspend on a drifted counter when the ledger shows no pending cash payments', async () => {
    // Regression (live audit 2026-09-25): the cached field said 15 while every
    // payment had been confirmed → false-positive suspension.
    const prisma = createMockPrisma({
      driver: { unconfirmedPayments: 15, suspensions: [] },
      unconfirmedPayments: 0, // ledger truth
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    if (result) {
      expect(result.reason).not.toContain('unconfirmed');
    } else {
      expect(result).toBeNull();
    }
  });

  it('recommends suspension for 10+ complaints', async () => {
    const prisma = createMockPrisma({
      driver: { complaintCount: 10, suspensions: [] },
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.shouldSuspend).toBe(true);
    expect(result!.reason).toContain('complaint');
  });

  it('recommends suspension for >40% cancellation rate with 20+ trips', async () => {
    const prisma = createMockPrisma({
      driver: { completedTrips30d: 10, cancelledTrips30d: 15, suspensions: [] },
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.shouldSuspend).toBe(true);
    expect(result!.reason).toContain('Cancellation');
  });

  it('does not suspend for high cancellation rate with fewer than 20 recent trips', async () => {
    const prisma = createMockPrisma({
      driver: { completedTrips30d: 5, cancelledTrips30d: 10, suspensions: [] },
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('escalates to PERMANENT after 3+ past temporary suspensions', async () => {
    const prisma = createMockPrisma({
      driver: { ratingAvg: 2.0, totalTrips: 50, suspensions: [] },
      pastTempSuspensions: ESCALATION_TO_PERMANENT,
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.shouldSuspend).toBe(true);
    expect(result!.type).toBe('PERMANENT');
  });

  it('combines multiple reasons in suspension recommendation', async () => {
    const prisma = createMockPrisma({
      driver: {
        ratingAvg: 2.5,
        totalTrips: 50,
        complaintCount: 12,
        suspensions: [],
      },
      unconfirmedPayments: 15,
    });
    const result = await evaluateSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.reason).toContain('Rating');
    expect(result!.reason).toContain('unconfirmed');
    expect(result!.reason).toContain('complaint');
  });
});

// ─── applySuspension ─────────────────────────────────────────

describe('applySuspension', () => {
  it('creates a TEMPORARY suspension and updates driver status', async () => {
    const prisma = createMockPrisma();
    const result = await applySuspension(prisma, 'driver-1', 'TEMPORARY', 'Low rating', 'SYSTEM');
    expect(result.suspensionId).toBe('new-suspension');

    // Verify $transaction was called (atomic operation)
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('creates a PERMANENT suspension (no expiry)', async () => {
    const prisma = createMockPrisma();
    const result = await applySuspension(prisma, 'driver-1', 'PERMANENT', 'Escalated', 'admin-1');
    expect(result.suspensionId).toBe('new-suspension');
  });
});

// ─── liftSuspension ──────────────────────────────────────────

describe('liftSuspension', () => {
  it('returns error for non-existent suspension', async () => {
    const prisma = createMockPrisma();
    const result = await liftSuspension(prisma, 'nonexistent', 'admin-1');
    expect(result.lifted).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('returns error for already-lifted suspension', async () => {
    const prisma = createMockPrisma();
    const result = await liftSuspension(prisma, 'suspension-lifted', 'admin-1');
    expect(result.lifted).toBe(false);
    expect(result.error).toContain('already lifted');
  });

  it('lifts an active suspension', async () => {
    const prisma = createMockPrisma();
    const result = await liftSuspension(prisma, 'suspension-active', 'admin-1');
    expect(result.lifted).toBe(true);
  });
});

// ─── checkAndApplyAutoSuspension ─────────────────────────────

describe('checkAndApplyAutoSuspension', () => {
  it('returns null when no thresholds are breached', async () => {
    const prisma = createMockPrisma();
    const result = await checkAndApplyAutoSuspension(prisma, 'driver-1');
    expect(result).toBeNull();
  });

  it('applies suspension when thresholds are breached', async () => {
    const prisma = createMockPrisma({
      driver: { ratingAvg: 2.0, totalTrips: 50, suspensions: [] },
      pastTempSuspensions: 0,
    });
    const result = await checkAndApplyAutoSuspension(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.type).toBe('TEMPORARY');
    expect(result!.reason).toContain('Rating');
  });
});

// ─── getDriverPerformance ────────────────────────────────────

describe('getDriverPerformance', () => {
  it('returns null for non-existent driver', async () => {
    const prisma = createMockPrisma({ driver: null });
    const result = await getDriverPerformance(prisma, 'nonexistent');
    expect(result).toBeNull();
  });

  it('returns performance metrics with cancellation rate calculation', async () => {
    const prisma = createMockPrisma({
      driver: { completedTrips30d: 30, cancelledTrips30d: 10 },
    });
    const result = await getDriverPerformance(prisma, 'driver-1');
    expect(result).not.toBeNull();
    expect(result!.completedTrips30d).toBe(30);
    expect(result!.cancelledTrips30d).toBe(10);
    expect(result!.cancellationRate).toBe(0.25); // 10 / (30+10)
  });

  it('returns 0 cancellation rate when no recent trips', async () => {
    const prisma = createMockPrisma({
      driver: { completedTrips30d: 0, cancelledTrips30d: 0 },
    });
    const result = await getDriverPerformance(prisma, 'driver-1');
    expect(result!.cancellationRate).toBe(0);
  });

  it('includes active suspension info when present', async () => {
    const prisma = createMockPrisma({
      activeSuspensions: [
        { id: 's1', type: 'TEMPORARY', reason: 'Low rating', startedAt: new Date(), expiresAt: new Date(), liftedAt: null },
      ],
    });
    const result = await getDriverPerformance(prisma, 'driver-1');
    expect(result!.activeSuspension).not.toBeNull();
    expect(result!.activeSuspension!.type).toBe('TEMPORARY');
  });
});

// ─── processExpiredSuspensions ───────────────────────────────

describe('processExpiredSuspensions', () => {
  it('lifts expired temporary suspensions', async () => {
    const expiredSuspension = {
      id: 'expired-1',
      driverId: 'driver-1',
      type: 'TEMPORARY',
      liftedAt: null,
      expiresAt: new Date(Date.now() - 86400000), // expired yesterday
    };

    const prisma = {
      driverSuspension: {
        findMany: vi.fn().mockResolvedValue([expiredSuspension]),
        findUnique: vi.fn().mockResolvedValue(expiredSuspension),
        update: vi.fn().mockResolvedValue({}),
      },
      driverProfile: {
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn().mockImplementation(async (fn: any) => {
        return fn({
          driverSuspension: { update: vi.fn().mockResolvedValue({}) },
          driverProfile: { update: vi.fn().mockResolvedValue({}) },
        });
      }),
    } as unknown as PrismaClient;

    const result = await processExpiredSuspensions(prisma);
    expect(result.lifted).toBe(1);
  });

  it('returns 0 when no suspensions have expired', async () => {
    const prisma = {
      driverSuspension: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as unknown as PrismaClient;

    const result = await processExpiredSuspensions(prisma);
    expect(result.lifted).toBe(0);
  });
});
