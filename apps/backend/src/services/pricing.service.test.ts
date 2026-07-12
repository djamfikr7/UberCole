/**
 * pricing.service.test.ts — Unit tests for the fare calculation engine.
 *
 * Tests the MVP fare formula per wiki/BusinessRules.md:
 *   Fare = (Base + Dist×perKm + Time×perMin + BookingFee + NightSurcharge)
 *           × Surge × (1 - PromoDiscount)
 *
 * Uses a mock PrismaClient — no database needed for these unit tests.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  haversineDistance,
  estimateDurationSec,
  calculateFareEstimate,
} from './pricing.service';
import { validatePromo } from './promotions.service';
import type { PrismaClient, VehicleType } from '@prisma/client';

// ─── Mock Prisma ─────────────────────────────────────────────

function createMockPrisma(overrides: {
  pricingRule?: Partial<import('@prisma/client').PricingRule> | null;
  surgeZones?: Array<{ multiplier: number; zoneGeo: string }>;
  promotion?: import('@prisma/client').Promotion | null;
  usedPromotions?: import('@prisma/client').UsedPromotion[];
} = {}): PrismaClient {
  const defaultPricing = {
    id: 'test-rule',
    vehicleType: 'ECONOMY' as VehicleType,
    baseFare: 1.5 as never,
    perKmRate: 0.85 as never,
    perMinRate: 0.18 as never,
    minFare: 3.0 as never,
    bookingFee: 1.0 as never,
    cancellationFee: 5.0 as never,
    surgeEnabled: true,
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
  };

  return {
    pricingRule: {
      findFirst: vi.fn().mockResolvedValue(overrides.pricingRule === null ? null : { ...defaultPricing, ...overrides.pricingRule }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    surgeZone: {
      findMany: vi.fn().mockResolvedValue(overrides.surgeZones ?? []),
    },
    promotion: {
      findUnique: vi.fn().mockResolvedValue(overrides.promotion ?? null),
    },
    usedPromotion: {
      count: vi.fn().mockResolvedValue(0),
    },
  } as unknown as PrismaClient;
}

// ─── Haversine ───────────────────────────────────────────────

describe('haversineDistance', () => {
  it('returns 0 for identical coordinates', () => {
    expect(haversineDistance(40.7128, -74.006, 40.7128, -74.006)).toBe(0);
  });

  it('calculates NYC → Brooklyn distance (~5-10km)', () => {
    const dist = haversineDistance(40.7128, -74.006, 40.6782, -73.9442);
    expect(dist).toBeGreaterThan(5000);
    expect(dist).toBeLessThan(10000);
  });

  it('calculates long distance NYC → LA (~4000km)', () => {
    const dist = haversineDistance(40.7128, -74.006, 34.0522, -118.2437);
    expect(dist).toBeGreaterThan(3_900_000);
    expect(dist).toBeLessThan(4_100_000);
  });
});

describe('estimateDurationSec', () => {
  it('estimates ~480 seconds for 4km at 30km/h', () => {
    const sec = estimateDurationSec(4000);
    expect(sec).toBeGreaterThan(400);
    expect(sec).toBeLessThan(600);
  });
});

// ─── Fare calculation ────────────────────────────────────────

describe('calculateFareEstimate', () => {
  it('calculates economy fare for a 5km trip', async () => {
    const prisma = createMockPrisma();
    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7500,
      destinationLng: -73.9700,
      vehicleType: 'ECONOMY',
    });

    const expectedKm = result.distanceMeters / 1000;
    const expectedBase = 1.5 + expectedKm * 0.85 + (result.estimatedDurationSec / 60) * 0.18 + 1.0;
    expect(result.fareEstimate).toBeCloseTo(Math.max(expectedBase, 3.0), 1);
    expect(result.baseFare).toBe(1.5);
    expect(result.bookingFee).toBe(1.0);
    expect(result.surgeMultiplier).toBe(1.0);
    expect(result.promoDiscount).toBe(0);
    expect(result.currency).toBe('USD');
  });

  it('respects minimum fare floor', async () => {
    const prisma = createMockPrisma({
      pricingRule: { minFare: 50.0 as never },
    });

    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7130,
      destinationLng: -74.0061, // very short trip
      vehicleType: 'ECONOMY',
    });

    expect(result.fareEstimate).toBe(50.0);
    expect(result.minFare).toBe(50.0);
  });

  it('applies surge when surgeZone contains the pickup point', async () => {
    const zoneGeo = JSON.stringify({
      type: 'Polygon',
      coordinates: [[
        [-74.1, 40.65], [-74.1, 40.80], [-73.9, 40.80], [-73.9, 40.65], [-74.1, 40.65],
      ]],
    });
    const prisma = createMockPrisma({
      surgeZones: [{ multiplier: 2.0, zoneGeo }],
    });

    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7500,
      destinationLng: -73.9700,
      vehicleType: 'ECONOMY',
      riderTripCount: 10, // not a new user — surge applies
    });

    expect(result.surgeMultiplier).toBe(2.0);
    expect(result.surgeFareAdjustment).toBeGreaterThan(0);
  });

  it('disables surge for new users (first 3 trips)', async () => {
    const zoneGeo = JSON.stringify({
      type: 'Polygon',
      coordinates: [[
        [-74.1, 40.65], [-74.1, 40.80], [-73.9, 40.80], [-73.9, 40.65], [-74.1, 40.65],
      ]],
    });
    const prisma = createMockPrisma({
      surgeZones: [{ multiplier: 2.5, zoneGeo }],
    });

    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7500,
      destinationLng: -73.9700,
      vehicleType: 'ECONOMY',
      riderTripCount: 2, // new user (trip 3 is the 4th)
    });

    expect(result.surgeMultiplier).toBe(1.0); // no surge for new users
  });

  it('caps surge at maxSurgeMultiplier', async () => {
    const zoneGeo = JSON.stringify({
      type: 'Polygon',
      coordinates: [[
        [-74.1, 40.65], [-74.1, 40.80], [-73.9, 40.80], [-73.9, 40.65], [-74.1, 40.65],
      ]],
    });
    const prisma = createMockPrisma({
      pricingRule: { maxSurgeMultiplier: 1.5 },
      surgeZones: [{ multiplier: 5.0, zoneGeo }],
    });

    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7500,
      destinationLng: -73.9700,
      vehicleType: 'ECONOMY',
      riderTripCount: 10, // not a new user
    });

    expect(result.surgeMultiplier).toBe(1.5); // capped
  });

  it('returns a breakdown array with all line items', async () => {
    const prisma = createMockPrisma();
    const result = await calculateFareEstimate(prisma, {
      pickupLat: 40.7128,
      pickupLng: -74.006,
      destinationLat: 40.7500,
      destinationLng: -73.9700,
      vehicleType: 'ECONOMY',
    });

    expect(result.breakdown.length).toBeGreaterThanOrEqual(4);
    expect(result.breakdown[0].label).toContain('Base');
    expect(result.breakdown[1].label).toContain('Distance');
    expect(result.breakdown[2].label).toContain('Time');
    expect(result.breakdown[3].label).toContain('Booking');
  });
});

// ─── Promo validation ────────────────────────────────────────

describe('validatePromo', () => {
  const basePromo = {
    id: 'promo-1',
    code: 'SAVE10',
    type: 'PERCENTAGE' as const,
    value: 10,
    maxDiscount: null,
    maxUses: 100,
    usesCount: 0,
    perUserLimit: 1,
    validFrom: new Date('2025-01-01'),
    validTo: new Date('2027-12-31'),
    isActive: true,
    applicableVehicleTypes: [],
    minTripFare: null,
    cityId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    usedPromotions: [],
  };

  it('accepts a valid percentage promo', async () => {
    const prisma = createMockPrisma({
      promotion: { ...basePromo, usedPromotions: [] } as unknown as import('@prisma/client').Promotion,
    });

    const result = await validatePromo(prisma as unknown as PrismaClient, 'SAVE10', 'user-1', {
      tripFare: 20.0,
      vehicleType: 'ECONOMY',
      isFirstTrip: false,
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.discountApplied).toBeCloseTo(2.0, 1);
      expect(result.promotion.code).toBe('SAVE10');
    }
  });

  it('rejects an invalid promo code', async () => {
    const prisma = createMockPrisma({ promotion: null });
    const result = await validatePromo(prisma as unknown as PrismaClient, 'NOPE', 'user-1', {
      tripFare: 20.0,
      vehicleType: 'ECONOMY',
      isFirstTrip: false,
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error).toBe('PROMO_NOT_FOUND');
    }
  });

  it('rejects promo for wrong vehicle type', async () => {
    const prisma = createMockPrisma({
      promotion: {
        ...basePromo,
        applicableVehicleTypes: ['LUX', 'PREMIUM'],
      } as unknown as import('@prisma/client').Promotion,
    });

    const result = await validatePromo(prisma as unknown as PrismaClient, 'SAVE10', 'user-1', {
      tripFare: 50.0,
      vehicleType: 'ECONOMY',
      isFirstTrip: false,
    });

    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.error).toBe('PROMO_NOT_APPLICABLE_TO_VEHICLE');
    }
  });
});
