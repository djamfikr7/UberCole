/**
 * negotiation.service.test.ts — Unit tests for inDrive-style fare bargaining.
 *
 * Covers the business rules from CompetitiveFeatures §3 / ADR-0017:
 *  - offers below the system floor (70% of algorithmic fare) are rejected
 *  - one active offer per rider
 *  - driver eligibility (ONLINE + ACTIVE vehicle of the offered type)
 *  - one response per driver; counters may not go below the floor
 *  - rider pick → Trip created in MATCHED with the agreed amount, surge bypassed
 *
 * Uses a mock PrismaClient + mock Redis — no database needed.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import {
  createNegotiationOffer,
  respondToOffer,
  acceptOfferResponse,
  withdrawOffer,
  expireOffer,
  NEGOTIATION_OFFER_TTL_MS,
} from './negotiation.service';
import { BusinessRuleError, ConflictError, ForbiddenError } from '../utils/app-error.js';

// ─── Test fixtures ──────────────────────────────────────────

const BASE_INPUT = {
  riderId: 'rider-1',
  pickupLat: 36.7538,
  pickupLng: 3.0588,
  pickupAddress: '1 Rue Didouche Mourad, Algiers',
  destinationLat: 36.7739,
  destinationLng: 3.0886,
  destinationAddress: 'Bastion 23, Algiers',
  vehicleType: 'ECONOMY' as const,
  paymentMethod: 'CASH' as const,
  offeredAmount: 8.0,
};

const OPEN_OFFER = {
  id: 'offer-1',
  riderId: 'rider-1',
  pickupLat: 36.7538,
  pickupLng: 3.0588,
  pickupAddress: '1 Rue Didouche Mourad, Algiers',
  destinationLat: 36.7739,
  destinationLng: 3.0886,
  destinationAddress: 'Bastion 23, Algiers',
  vehicleType: 'ECONOMY',
  paymentMethod: 'CASH',
  offeredAmount: 4.5 as never,
  floorAmount: 3.15 as never,
  status: 'OPEN',
  expiresAt: new Date(Date.now() + NEGOTIATION_OFFER_TTL_MS),
  acceptedResponseId: null,
  tripId: null,
  responses: [],
};

const ELIGIBLE_DRIVER = {
  id: 'driver-profile-1',
  userId: 'driver-user-1',
  status: 'ONLINE',
  activeVehicle: { type: 'ECONOMY', status: 'ACTIVE' },
};

// ─── Mock Prisma + Redis ────────────────────────────────────

/** Shared publish spy so tests can assert on negotiation:events payloads. */
const publishCalls: unknown[] = [];

function createMockPrisma(overrides: {
  activeOffer?: boolean;
  offer?: Record<string, unknown> | null;
  driver?: Record<string, unknown> | null;
  fare?: number;
} = {}): {
  prisma: PrismaClient;
  calls: {
    tripCreate: Record<string, unknown>[];
    offerUpdate: Record<string, unknown>[];
    responseUpdate: Record<string, unknown>[];
    responseUpdateMany: Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>;
  };
} {
  const calls = {
    tripCreate: [] as Record<string, unknown>[],
    offerUpdate: [] as Record<string, unknown>[],
    responseUpdate: [] as Record<string, unknown>[],
    responseUpdateMany: [] as Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>,
  };

  const prisma = {
    negotiationOffer: {
      findFirst: vi.fn().mockResolvedValue(overrides.activeOffer ? { id: 'offer-active' } : null),
      findUnique: vi.fn().mockResolvedValue(overrides.offer ?? null),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
        id: 'offer-new',
        expiresAt: data.expiresAt,
      })),
      update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
        calls.offerUpdate.push(data);
        return { id: 'offer-1', ...data };
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    negotiationResponse: {
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
        id: 'response-new',
        ...data,
      })),
      update: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
        calls.responseUpdate.push(data);
        return { id: 'response-1', ...data };
      }),
      updateMany: vi.fn().mockImplementation((args: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        calls.responseUpdateMany.push(args);
        return { count: 1 };
      }),
    },
    trip: {
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => {
        calls.tripCreate.push(data);
        return { id: 'trip-new', ...data };
      }),
    },
    driverProfile: {
      findUnique: vi.fn().mockResolvedValue(overrides.driver ?? null),
    },
    pricingRule: {
      findFirst: vi.fn().mockResolvedValue(overrides.fare === undefined ? {
        id: 'rule-1',
        vehicleType: 'ECONOMY',
        baseFare: 1.5 as never,
        perKmRate: 0.85 as never,
        perMinRate: 0.18 as never,
        minFare: 3.0 as never,
        bookingFee: 1.0 as never,
        cancellationFee: 2.0 as never,
        surgeEnabled: false,
        maxSurgeMultiplier: 3.0,
        nightSurcharge: null,
        nightSurchargeStartHour: 22,
        nightSurchargeEndHour: 5,
        cityId: null,
        isActive: true,
        effectiveFrom: new Date(),
        effectiveTo: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } : null),
    },
    surgeZone: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as PrismaClient;

  // $transaction supports both forms the service uses:
  //  - callback form: (tx) => ... — tx mirrors the prisma mocks
  //  - array form: [update, updateMany] — resolves the op promises
  (prisma as unknown as Record<string, unknown>).$transaction = vi
    .fn()
    .mockImplementation((arg: unknown) => {
      if (typeof arg === 'function') {
        return Promise.resolve(arg(prisma));
      }
      return Promise.all(arg as Promise<unknown>[]);
    });

  return { prisma, calls };
}

function createMockRedis() {
  return {
    publish: vi.fn().mockImplementation((...args: unknown[]) => {
      publishCalls.push(args);
      return Promise.resolve(1);
    }),
  } as unknown as import('ioredis').default;
}

function lastPublishEvent(): { type: string; [key: string]: unknown } | null {
  const last = publishCalls[publishCalls.length - 1];
  if (!last) return null;
  return JSON.parse((last as [string, string])[1]) as { type: string; [key: string]: unknown };
}

// ─── Tests ──────────────────────────────────────────────────

describe('createNegotiationOffer', () => {
  beforeEach(() => { publishCalls.length = 0; });

  it('creates an OPEN offer with floor + expiry when amount is at/above floor', async () => {
    const { prisma } = createMockPrisma();
    const result = await createNegotiationOffer(prisma, BASE_INPUT);
    expect(result.offerId).toBe('offer-new');
    expect(result.floorAmount).toBeGreaterThan(0);
    expect(result.floorAmount).toBeLessThanOrEqual(result.algorithmicFare);
    expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects offers below the floor (OFFER_BELOW_FLOOR)', async () => {
    const { prisma } = createMockPrisma();
    const lowOffer = { ...BASE_INPUT, offeredAmount: 0.5 };
    await expect(createNegotiationOffer(prisma, lowOffer)).rejects.toMatchObject({
      code: 'OFFER_BELOW_FLOOR',
      statusCode: 422,
    });
  });

  it('rejects a second offer while one is OPEN (ACTIVE_OFFER_EXISTS)', async () => {
    const { prisma } = createMockPrisma({ activeOffer: true });
    await expect(createNegotiationOffer(prisma, BASE_INPUT)).rejects.toMatchObject({
      code: 'ACTIVE_OFFER_EXISTS',
      statusCode: 409,
    });
  });
});

describe('respondToOffer', () => {
  beforeEach(() => { publishCalls.length = 0; });
  const params = { offerId: 'offer-1', driverId: 'driver-profile-1', type: 'ACCEPT' as const };

  it('driver ACCEPT records the offered amount and publishes a response event', async () => {
    const { prisma } = createMockPrisma({ offer: OPEN_OFFER, driver: ELIGIBLE_DRIVER });
    const redis = createMockRedis();
    const result = await respondToOffer(prisma, redis, params);
    expect(result.type).toBe('ACCEPT');
    expect(result.amount).toBe(4.5);
    expect(publishCalls.length).toBe(1);
    expect(lastPublishEvent()?.type).toBe('response');
  });

  it('rejects counter offers below the floor (OFFER_BELOW_FLOOR)', async () => {
    const { prisma } = createMockPrisma({ offer: OPEN_OFFER, driver: ELIGIBLE_DRIVER });
    const redis = createMockRedis();
    await expect(
      respondToOffer(prisma, redis, { ...params, type: 'COUNTER', amount: 2.0 }),
    ).rejects.toMatchObject({ code: 'OFFER_BELOW_FLOOR', statusCode: 422 });
  });

  it('rejects closed offers (OFFER_CLOSED)', async () => {
    const { prisma } = createMockPrisma({ offer: { ...OPEN_OFFER, status: 'ACCEPTED' }, driver: ELIGIBLE_DRIVER });
    const redis = createMockRedis();
    await expect(respondToOffer(prisma, redis, params)).rejects.toMatchObject({
      code: 'OFFER_CLOSED',
      statusCode: 409,
    });
  });

  it('rejects expired offers (OFFER_EXPIRED)', async () => {
    const { prisma } = createMockPrisma({
      offer: { ...OPEN_OFFER, expiresAt: new Date(Date.now() - 1000) },
      driver: ELIGIBLE_DRIVER,
    });
    const redis = createMockRedis();
    await expect(respondToOffer(prisma, redis, params)).rejects.toMatchObject({
      code: 'OFFER_EXPIRED',
      statusCode: 409,
    });
  });

  it('rejects drivers who are offline (DRIVER_NOT_ELIGIBLE)', async () => {
    const { prisma } = createMockPrisma({
      offer: OPEN_OFFER,
      driver: { ...ELIGIBLE_DRIVER, status: 'OFFLINE' },
    });
    const redis = createMockRedis();
    await expect(respondToOffer(prisma, redis, params)).rejects.toMatchObject({
      code: 'DRIVER_NOT_ELIGIBLE',
    });
  });

  it('rejects drivers whose active vehicle type mismatches the offer', async () => {
    const { prisma } = createMockPrisma({
      offer: OPEN_OFFER,
      driver: { ...ELIGIBLE_DRIVER, activeVehicle: { type: 'LUX', status: 'ACTIVE' } },
    });
    const redis = createMockRedis();
    await expect(respondToOffer(prisma, redis, params)).rejects.toMatchObject({
      code: 'DRIVER_NOT_ELIGIBLE',
    });
  });

  it('rejects a second response from the same driver (ALREADY_RESPONDED)', async () => {
    const { prisma } = createMockPrisma({
      offer: {
        ...OPEN_OFFER,
        responses: [{ id: 'r1', driverId: 'driver-profile-1', type: 'COUNTER', amount: 5, status: 'PENDING' }],
      },
      driver: ELIGIBLE_DRIVER,
    });
    const redis = createMockRedis();
    await expect(respondToOffer(prisma, redis, params)).rejects.toMatchObject({
      code: 'ALREADY_RESPONDED',
      statusCode: 409,
    });
  });
});

describe('acceptOfferResponse', () => {
  beforeEach(() => { publishCalls.length = 0; });
  const params = { offerId: 'offer-1', riderId: 'rider-1', responseId: 'response-1' };
  const offerWithResponses = {
    ...OPEN_OFFER,
    responses: [
      { id: 'response-1', driverId: 'driver-profile-1', type: 'ACCEPT', amount: 4.5 as never, status: 'PENDING' },
      { id: 'response-2', driverId: 'driver-profile-2', type: 'COUNTER', amount: 5.0 as never, status: 'PENDING' },
    ],
  };

  it('creates a MATCHED trip at the agreed amount and closes the offer', async () => {
    const { prisma, calls: spyCalls } = createMockPrisma({ offer: offerWithResponses, driver: ELIGIBLE_DRIVER });
    const redis = createMockRedis();
    const result = await acceptOfferResponse(prisma, redis, params);

    expect(result.tripId).toBe('trip-new');
    expect(result.agreedAmount).toBe(4.5);
    expect(result.driverUserId).toBe('driver-user-1');

    // Trip: MATCHED, surge bypassed, agreed amount authoritative
    const trip = spyCalls.tripCreate[0];
    expect(trip.status).toBe('MATCHED');
    expect(trip.fareFinal).toBe(4.5);
    expect(trip.surgeMultiplier).toBe(1.0);
    expect(trip.surgeFare).toBe(0);
    expect(trip.negotiationOfferId).toBe('offer-1');
    expect(trip.driverId).toBe('driver-profile-1');

    // Offer closed + winning response CHOSEN + others DECLINED
    expect(spyCalls.offerUpdate[0].status).toBe('ACCEPTED');
    expect(spyCalls.offerUpdate[0].acceptedResponseId).toBe('response-1');
    expect(spyCalls.responseUpdate[0].status).toBe('CHOSEN');
    const decline = spyCalls.responseUpdateMany[0];
    expect(decline.data.status).toBe('DECLINED');
    expect((decline.where.id as { not: string }).not).toBe('response-1');

    // Rider + driver notified via bridge event
    expect(lastPublishEvent()?.type).toBe('accepted');
    expect(lastPublishEvent()?.agreedAmount).toBe(4.5);
  });

  it('rejects a response that is no longer PENDING (RESPONSE_NOT_AVAILABLE)', async () => {
    const { prisma } = createMockPrisma({
      offer: {
        ...offerWithResponses,
        responses: [{ ...offerWithResponses.responses[0], status: 'DECLINED' }],
      },
      driver: ELIGIBLE_DRIVER,
    });
    const redis = createMockRedis();
    await expect(acceptOfferResponse(prisma, redis, params)).rejects.toMatchObject({
      code: 'RESPONSE_NOT_AVAILABLE',
      statusCode: 409,
    });
  });

  it('rejects another rider accepting the offer (Forbidden)', async () => {
    const { prisma } = createMockPrisma({ offer: offerWithResponses, driver: ELIGIBLE_DRIVER });
    const redis = createMockRedis();
    await expect(
      acceptOfferResponse(prisma, redis, { ...params, riderId: 'rider-other' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('rejects when the chosen driver went offline (DRIVER_UNAVAILABLE)', async () => {
    const { prisma } = createMockPrisma({
      offer: offerWithResponses,
      driver: { ...ELIGIBLE_DRIVER, status: 'BUSY' },
    });
    const redis = createMockRedis();
    await expect(acceptOfferResponse(prisma, redis, params)).rejects.toMatchObject({
      code: 'DRIVER_UNAVAILABLE',
    });
  });
});

describe('withdrawOffer / expireOffer', () => {
  beforeEach(() => { publishCalls.length = 0; });

  it('withdraws an open offer and declines pending responses', async () => {
    const { prisma, calls: spyCalls } = createMockPrisma({ offer: OPEN_OFFER });
    const redis = createMockRedis();
    await withdrawOffer(prisma, redis, { offerId: 'offer-1', riderId: 'rider-1' });
    expect(spyCalls.offerUpdate[0].status).toBe('WITHDRAWN');
    expect(spyCalls.responseUpdateMany[0].data.status).toBe('DECLINED');
    expect(lastPublishEvent()?.type).toBe('withdrawn');
  });

  it('withdraw throws Forbidden for a non-owner rider', async () => {
    const { prisma } = createMockPrisma({ offer: OPEN_OFFER });
    const redis = createMockRedis();
    await expect(
      withdrawOffer(prisma, redis, { offerId: 'offer-1', riderId: 'rider-other' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('expireOffer is guarded: does not overwrite an already-accepted offer', async () => {
    const { prisma } = createMockPrisma({ offer: { ...OPEN_OFFER, status: 'ACCEPTED' } });
    const redis = createMockRedis();
    const expired = await expireOffer(prisma, redis, 'offer-1');
    expect(expired).toBe(false);
    expect(publishCalls.length).toBe(0);
  });
});
