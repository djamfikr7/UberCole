/**
 * payments.service.test.ts — Unit tests for the payments service.
 *
 * Tests settlement math, cash charge flow, wallet charge flow,
 * idempotency, driver confirmation, and refund logic.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { calculateSettlement, chargeTrip, refundTrip } from './payments.service.js';
import type { PrismaClient, Payment, Trip } from '@prisma/client';

// ─── Mock Prisma ─────────────────────────────────────────────

/**
 * Minimal in-memory ledger mock: enough for postWalletMovement to run inside
 * the mocked transactions (wallet/account upserts, optimistic update, entry
 * creation). Accounts start funded so debit postings do not overdraw.
 */
function createLedgerMock() {
  const accounts = new Map<string, { id: string; kind: string; balance: string; version: number }>();
  let txnSeq = 0;

  return {
    ledgerWallet: {
      upsert: vi.fn(async ({ create }: any) => ({ id: `lw-${create.ownerType}-${create.ownerId}` })),
    },
    ledgerAccount: {
      upsert: vi.fn(async ({ create }: any) => {
        const id = `la-${create.walletId}-${create.kind}`;
        if (!accounts.has(id)) accounts.set(id, { id, kind: create.kind, balance: '1000.00', version: 0 });
        return accounts.get(id);
      }),
      findMany: vi.fn(async ({ where }: any) =>
        where.id.in.map((id: string) => accounts.get(id)).filter(Boolean),
      ),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const account = accounts.get(where.id);
        if (!account || account.version !== where.version) return { count: 0 };
        account.balance = data.balance;
        account.version = data.version;
        return { count: 1 };
      }),
    },
    ledgerTxn: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: `lt-${++txnSeq}`, ...data })),
    },
    ledgerEntry: {
      createMany: vi.fn(async () => ({ count: 1 })),
    },
  };
}

function createMockPrisma(overrides: {
  trip?: Partial<Trip> | null;
  payment?: Partial<Payment> | null;
  wallet?: { id: string; userId: string; balance: number } | null;
} = {}): PrismaClient {
  const defaultTrip: Trip = {
    id: 'trip-1',
    riderId: 'rider-1',
    driverId: 'driver-1',
    pickupLat: 40.71,
    pickupLng: -74.0,
    pickupAddress: 'NYC',
    destinationLat: 40.75,
    destinationLng: -73.97,
    destinationAddress: 'Brooklyn',
    routeEncoded: null,
    distanceMeters: 5000,
    estimatedDurationSec: 600,
    actualDurationSec: null,
    vehicleType: 'ECONOMY',
    fareEstimate: 8.5 as unknown as Trip['fareEstimate'],
    fareFinal: 10.0 as unknown as Trip['fareFinal'],
    surgeMultiplier: 1.0,
    baseFare: 1.5 as unknown as Trip['baseFare'],
    distanceFare: 4.25 as unknown as Trip['distanceFare'],
    timeFare: 1.8 as unknown as Trip['timeFare'],
    surgeFare: 0 as unknown as Trip['surgeFare'],
    promoDiscount: null,
    status: 'COMPLETED' as Trip['status'],
    requestedAt: new Date(),
    matchedAt: null,
    driverArrivedAt: null,
    startedAt: null,
    completedAt: new Date(),
    cancelledAt: null,
    cancelReason: null,
    paymentMethod: 'CASH' as Trip['paymentMethod'],
    paymentStatus: 'PENDING' as Trip['paymentStatus'],
    paymentId: null,
    promoCode: null,
    riderRating: null,
    driverRating: null,
    conversationId: null,
    createdAt: new Date(),
    conversation: undefined as unknown,
    driver: undefined as unknown,
    payment: undefined as unknown,
    ratings: undefined as unknown,
    rider: undefined as unknown,
  } as unknown as Trip;

  const existingPayments = new Map<string, Payment>();
  const ledger = createLedgerMock();

  return {
    ...ledger,
    trip: {
      findUnique: vi.fn().mockResolvedValue(
        overrides.trip === null ? null : { ...defaultTrip, ...overrides.trip }
      ),
      update: vi.fn().mockResolvedValue({ ...defaultTrip, ...overrides.trip }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      count: vi.fn().mockResolvedValue(0),
    },
    payment: {
      findUnique: vi.fn().mockImplementation((args: { where: { tripId: string } }) => {
        const p = existingPayments.get(args.where.tripId);
        if (p) return p;
        return overrides.payment ?? null;
      }),
      upsert: vi.fn().mockImplementation((args: { where: { tripId: string }; create: Payment; update: Partial<Payment> }) => {
        const p = { ...(args.create ?? {}), ...(args.update ?? {}) } as Payment;
        existingPayments.set(args.where.tripId, p);
        return p;
      }),
      update: vi.fn().mockImplementation((args: { where: { tripId: string }; data: Partial<Payment> }) => {
        const existing = existingPayments.get(args.where.tripId);
        const updated = { ...existing, ...args.data } as Payment;
        existingPayments.set(args.where.tripId, updated);
        return updated;
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    wallet: {
      findUnique: vi.fn().mockResolvedValue(overrides.wallet ?? null),
      create: vi.fn().mockResolvedValue({ id: 'wallet-new', userId: 'rider-1', balance: 0 }),
      update: vi.fn().mockResolvedValue({}),
    },
    walletTransaction: {
      create: vi.fn().mockResolvedValue({}),
    },
    driverProfile: {
      findUnique: vi.fn().mockResolvedValue({ id: 'driver-1', userId: 'driver-user-1' }),
      update: vi.fn().mockResolvedValue({}),
    },
    // Loyalty tier lookup (P04 driver bonus wiring inside chargeTrip)
    loyaltyTier: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockImplementation(async (fn: any) => {
      // For simple mock, just call the function with the same prisma-like object
      const txWallet = {
        findUnique: vi.fn().mockResolvedValue(overrides.wallet ?? null),
        findUniqueOrThrow: vi.fn().mockResolvedValue(overrides.wallet ?? { id: 'w', balance: 0 }),
        create: vi.fn().mockResolvedValue({ id: 'w', balance: 0 }),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      };
      return fn({
        ...ledger,
        wallet: txWallet,
        walletTransaction: { create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: `wt-${Math.random().toString(36).slice(2)}`, ...data })) },
        driverProfile: { findUnique: vi.fn().mockResolvedValue({ id: 'driver-1', userId: 'driver-user-1' }), update: vi.fn().mockResolvedValue({}) },
        payment: {
          findUnique: vi.fn().mockResolvedValue(overrides.payment ?? null),
          create: vi.fn().mockImplementation(async ({ data }: any) => ({ id: 'payment-1', ...data })),
          update: vi.fn().mockResolvedValue({}),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          upsert: vi.fn().mockImplementation((args: { where: { tripId: string }; create: Payment; update: Partial<Payment> }) => ({ ...(args.create ?? {}), ...(args.update ?? {}) })),
        },
        trip: { update: vi.fn().mockResolvedValue({}) },
      });
    }),
  } as unknown as PrismaClient;
}

// ─── Settlement ──────────────────────────────────────────────

describe('calculateSettlement', () => {
  it('splits 75/25 correctly', () => {
    const result = calculateSettlement(10.0);
    expect(result.driverEarning).toBe(7.5);
    expect(result.platformFee).toBe(2.5);
  });

  it('handles fractional amounts', () => {
    const result = calculateSettlement(8.33);
    expect(result.driverEarning).toBeCloseTo(6.25, 2);
    expect(result.platformFee).toBeCloseTo(2.08, 2);
  });

  it('handles zero fare', () => {
    const result = calculateSettlement(0);
    expect(result.driverEarning).toBe(0);
    expect(result.platformFee).toBe(0);
  });
});

// ─── chargeTrip (CASH) ───────────────────────────────────────

describe('chargeTrip (CASH)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('creates a PENDING payment for cash trips', async () => {
    const prisma = createMockPrisma({
      trip: { paymentMethod: 'CASH', status: 'COMPLETED' },
    });

    const result = await chargeTrip(prisma, {
      tripId: 'trip-1',
      amount: 10.0,
      paymentMethod: 'CASH',
    });

    expect('error' in result).toBe(false);
    if (!('error' in result)) {
      expect(result.status).toBe('PENDING');
      expect(result.driverEarning).toBe(7.5);
      expect(result.platformFee).toBe(2.5);
    }
  });

  it('rejects charge for non-completed trip', async () => {
    const prisma = createMockPrisma({
      trip: { status: 'IN_PROGRESS' },
    });

    const result = await chargeTrip(prisma, {
      tripId: 'trip-1',
      amount: 10.0,
      paymentMethod: 'CASH',
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toBe('TRIP_NOT_COMPLETED');
    }
  });

  it('rejects charge for missing trip', async () => {
    const prisma = createMockPrisma({ trip: null });

    const result = await chargeTrip(prisma, {
      tripId: 'missing-trip',
      amount: 10.0,
      paymentMethod: 'CASH',
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toBe('TRIP_NOT_FOUND');
    }
  });

  it('is idempotent — rejects if already SUCCEEDED', async () => {
    const prisma = createMockPrisma({
      payment: { status: 'SUCCESS', tripId: 'trip-1' } as unknown as Payment,
    });

    const result = await chargeTrip(prisma, {
      tripId: 'trip-1',
      amount: 10.0,
      paymentMethod: 'CASH',
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toBe('PAYMENT_ALREADY_PROCESSED');
    }
  });
});

// ─── chargeTrip (WALLET) ─────────────────────────────────────

describe('chargeTrip (WALLET)', () => {
  it('rejects when rider has insufficient wallet balance', async () => {
    const prisma = createMockPrisma({
      trip: { paymentMethod: 'WALLET', status: 'COMPLETED', riderId: 'rider-1' },
      wallet: { id: 'w1', userId: 'rider-1', balance: 5 },
    });

    const result = await chargeTrip(prisma, {
      tripId: 'trip-1',
      amount: 10.0,
      paymentMethod: 'WALLET',
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toBe('INSUFFICIENT_WALLET_BALANCE');
    }
  });

  it('rejects invalid payment method', async () => {
    const prisma = createMockPrisma({
      trip: { status: 'COMPLETED' },
    });

    const result = await chargeTrip(prisma, {
      tripId: 'trip-1',
      amount: 10.0,
      paymentMethod: 'INVALID' as any,
    });

    expect('error' in result).toBe(true);
    if ('error' in result) {
      expect(result.error).toBe('INVALID_PAYMENT_METHOD');
    }
  });
});

// ─── refundTrip ──────────────────────────────────────────────

describe('refundTrip', () => {
  it('refuses refund for non-existent payment', async () => {
    const prisma = createMockPrisma({
      payment: null,
    });

    const result = await refundTrip(prisma, 'trip-1');
    expect(result.refunded).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('refuses refund for PENDING payment', async () => {
    const prisma = createMockPrisma({
      payment: { status: 'PENDING', tripId: 'trip-1' } as unknown as Payment,
    });

    const result = await refundTrip(prisma, 'trip-1');
    expect(result.refunded).toBe(false);
    expect(result.error).toContain('not in SUCCESS');
  });
});
