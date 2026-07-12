/**
 * pricing.service.ts — Fare calculation engine for UberCole.
 *
 * Implements the MVP fare formula per wiki/BusinessRules.md:
 *
 *   Fare = (Base + DistanceKm × DistanceRate + TimeMin × TimeRate + BookingFee)
 *           × SurgeMultiplier
 *           × (1 - PromoDiscount)
 *
 * Then clamped to `minFare` (AFTER surge + promo, per industry standard).
 *
 * Business rules enforced (see wiki/BusinessRules.md):
 *  - Surge capped at `maxSurgeMultiplier` (default 3.0x)
 *  - Surge disabled for new users (first 3 trips)
 *  - Night surcharge added to base if hour is within nightSurcharge window
 *  - Promo: PERCENTAGE (capped at maxDiscount), FIXED, or FREE_RIDE (capped $10)
 *  - One promo per trip
 *  - Booking fee is flat, added before surge
 *
 * Domain-only: no Fastify/HTTP, no Prisma directly. Callers pass the data in.
 */

import type { PrismaClient } from '@prisma/client';
import type { VehicleType } from '@prisma/client';

// ─── Types ───────────────────────────────────────────────────

export interface FareEstimateInput {
  pickupLat: number;
  pickupLng: number;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  /** Rider's trip count — surge is disabled for first 3 trips. */
  riderTripCount?: number;
  /** Optional promo code to validate + apply. */
  promoCode?: string;
  /** Rider's userId — needed for promo per-user-limit check. */
  userId?: string;
}

export interface FareEstimateResult {
  distanceMeters: number;
  estimatedDurationSec: number;
  vehicleType: VehicleType;
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  bookingFee: number;
  nightSurcharge: number;
  surgeMultiplier: number;
  surgeFareAdjustment: number;
  promoDiscount: number;
  promoCode?: string;
  fareEstimate: number;
  minFare: number;
  currency: string;
  /** Breakdown for debugging / rider receipt. */
  breakdown: FareLineItem[];
}

export interface FareLineItem {
  label: string;
  amount: number;
}

// ─── Haversine distance ──────────────────────────────────────

/**
 * Returns distance in meters between two coordinates using the Haversine formula.
 */
export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371e3; // Earth radius in meters
  const toRad = (d: number): number => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Rough duration estimate: assume average 30 km/h (8.3 m/s) urban speed.
 */
export function estimateDurationSec(distanceMeters: number): number {
  const AVG_SPEED_MS = 8.3; // ~30 km/h
  return Math.round(distanceMeters / AVG_SPEED_MS);
}

// ─── Surge lookup ────────────────────────────────────────────

/**
 * Finds the surge multiplier for a given pickup coordinate.
 * Checks active SurgeZones — if the pickup point falls inside a zone's GeoJSON
 * polygon, returns that zone's multiplier. Otherwise 1.0.
 *
 * NOTE: This does a simple bounding-box check for MVP. A production version
 * would use PostGIS ST_Contains on the actual polygon.
 */
export async function getSurgeMultiplier(
  prisma: PrismaClient,
  lat: number,
  lng: number,
): Promise<number> {
  const zones = await prisma.surgeZone.findMany({
    where: { isActive: true },
    select: { multiplier: true, zoneGeo: true },
  });

  for (const zone of zones) {
    if (isPointInGeoJsonBbox(lat, lng, zone.zoneGeo)) {
      return zone.multiplier;
    }
  }
  return 1.0;
}

/**
 * Bounding-box check against a GeoJSON polygon string.
 * MVP: parses the bbox of the polygon coordinates.
 */
function isPointInGeoJsonBbox(lat: number, lng: number, geojsonStr: string): boolean {
  try {
    const geo = JSON.parse(geojsonStr) as {
      type: string;
      coordinates: number[][][] | number[][][][];
    };
    // Flatten all coordinates to find bbox
    const coords = flattenCoords(geo.coordinates);
    if (coords.length === 0) return false;

    let minLat = Infinity, maxLat = -Infinity;
    let minLng = Infinity, maxLng = -Infinity;
    for (const [cLng, cLat] of coords) {
      if (cLat < minLat) minLat = cLat;
      if (cLat > maxLat) maxLat = cLat;
      if (cLng < minLng) minLng = cLng;
      if (cLng > maxLng) maxLng = cLng;
    }
    return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
  } catch {
    return false;
  }
}

function flattenCoords(coords: unknown): number[][] {
  const result: number[][] = [];
  if (!Array.isArray(coords)) return result;
  for (const item of coords) {
    if (Array.isArray(item) && item.length >= 2 && typeof item[0] === 'number') {
      result.push([item[0] as number, item[1] as number]);
    } else if (Array.isArray(item)) {
      result.push(...flattenCoords(item));
    }
  }
  return result;
}

// ─── Promo validation ────────────────────────────────────────

export type PromoResult =
  | { valid: true; discountRate: number; fixedDiscount: number; promoId: string }
  | { valid: false; error: string };

/**
 * Validates a promo code and returns the discount rate (0-1) + fixed amount.
 *
 * Rules (per wiki/BusinessRules.md):
 *  - One promo per trip
 *  - PERCENTAGE: X% off, capped at maxDiscount
 *  - FIXED: flat $$ off
 *  - FREE_RIDE: first trip free, capped at $10
 *  - Max uses per user + global enforced
 *  - Promo locked once validated
 */
export async function validatePromo(
  prisma: PrismaClient,
  code: string,
  userId: string,
  tripFareBeforePromo: number,
  vehicleType: VehicleType,
): Promise<PromoResult> {
  const promo = await prisma.promotion.findUnique({
    where: { code },
    include: { usedPromotions: { where: { userId } } },
  });

  if (!promo || !promo.isActive) {
    return { valid: false, error: 'PROMO_NOT_FOUND' };
  }

  const now = new Date();
  if (now < promo.validFrom || now > promo.validTo) {
    return { valid: false, error: 'PROMO_EXPIRED' };
  }

  if (promo.usesCount >= promo.maxUses) {
    return { valid: false, error: 'PROMO_MAX_USES_REACHED' };
  }

  if (promo.usedPromotions.length >= promo.perUserLimit) {
    return { valid: false, error: 'PROMO_USER_LIMIT_REACHED' };
  }

  // Vehicle type eligibility
  if (
    promo.applicableVehicleTypes.length > 0 &&
    !promo.applicableVehicleTypes.includes(vehicleType)
  ) {
    return { valid: false, error: 'PROMO_NOT_APPLICABLE_TO_VEHICLE' };
  }

  // Min trip fare check
  if (promo.minTripFare && tripFareBeforePromo < Number(promo.minTripFare)) {
    return { valid: false, error: 'PROMO_MIN_FARE_NOT_MET' };
  }

  switch (promo.type) {
    case 'PERCENTAGE': {
      const pct = Math.min(promo.value, 100) / 100;
      let discount = tripFareBeforePromo * pct;
      if (promo.maxDiscount) {
        discount = Math.min(discount, Number(promo.maxDiscount));
      }
      return {
        valid: true,
        discountRate: discount / tripFareBeforePromo,
        fixedDiscount: 0,
        promoId: promo.id,
      };
    }
    case 'FIXED': {
      const discount = Math.min(promo.value, tripFareBeforePromo);
      return {
        valid: true,
        discountRate: discount / tripFareBeforePromo,
        fixedDiscount: discount,
        promoId: promo.id,
      };
    }
    case 'FREE_RIDE': {
      const cap = 10; // wiki: capped at $10
      const discount = Math.min(tripFareBeforePromo, cap);
      return {
        valid: true,
        discountRate: discount / tripFareBeforePromo,
        fixedDiscount: discount,
        promoId: promo.id,
      };
    }
    default:
      return { valid: false, error: 'PROMO_UNKNOWN_TYPE' };
  }
}

// ─── Main fare calculation ───────────────────────────────────

/**
 * Calculate a fare estimate per the MVP formula in wiki/BusinessRules.md.
 *
 *   Fare = (Base + DistanceKm × DistanceRate + TimeMin × TimeRate + BookingFee + NightSurcharge)
 *           × SurgeMultiplier
 *           × (1 - PromoDiscount)
 *
 * Then clamped to `minFare` (AFTER surge + promo).
 */
export async function calculateFareEstimate(
  prisma: PrismaClient,
  input: FareEstimateInput,
): Promise<FareEstimateResult> {
  const { pickupLat, pickupLng, destinationLat, destinationLng, vehicleType } = input;

  // 1. Distance + duration
  const distanceMeters = haversineDistance(pickupLat, pickupLng, destinationLat, destinationLng);
  const estimatedDurationSec = estimateDurationSec(distanceMeters);
  const distanceKm = distanceMeters / 1000;
  const timeMin = estimatedDurationSec / 60;

  // 2. Fetch pricing rule for vehicle type
  const pricing = await prisma.pricingRule.findFirst({
    where: { vehicleType, isActive: true },
  });

  const baseFare = pricing ? Number(pricing.baseFare) : 1.5;
  const perKmRate = pricing ? Number(pricing.perKmRate) : 0.85;
  const perMinRate = pricing ? Number(pricing.perMinRate) : 0.18;
  const minFare = pricing ? Number(pricing.minFare) : 3.0;
  const bookingFee = pricing ? Number(pricing.bookingFee) : 1.0;

  const distanceFare = distanceKm * perKmRate;
  const timeFare = timeMin * perMinRate;

  // 3. Night surcharge
  const now = new Date();
  const hour = now.getHours();
  let nightSurcharge = 0;
  if (pricing?.nightSurcharge) {
    const start = pricing.nightSurchargeStartHour;
    const end = pricing.nightSurchargeEndHour;
    const inNightWindow = start > end
      ? hour >= start || hour < end  // wraps midnight (e.g. 22-5)
      : hour >= start && hour < end; // same-day window
    if (inNightWindow) {
      nightSurcharge = Number(pricing.nightSurcharge);
    }
  }

  // 4. Surge multiplier
  let surgeMultiplier = 1.0;
  const surgeEnabled = pricing?.surgeEnabled ?? true;
  const riderTripCount = input.riderTripCount ?? 0;
  const isNewUser = riderTripCount < 3; // wiki: surge disabled for first 3 trips

  if (surgeEnabled && !isNewUser) {
    surgeMultiplier = await getSurgeMultiplier(prisma, pickupLat, pickupLng);
    const maxSurge = pricing?.maxSurgeMultiplier ?? 3.0;
    surgeMultiplier = Math.min(surgeMultiplier, maxSurge);
    surgeMultiplier = Math.max(surgeMultiplier, 1.0);
  }

  // 5. Subtotal (pre-surge, pre-promo)
  const subtotal = baseFare + distanceFare + timeFare + bookingFee + nightSurcharge;
  const surgeFareAdjustment = subtotal * (surgeMultiplier - 1.0);
  const afterSurge = subtotal * surgeMultiplier;

  // 6. Promo
  let promoDiscount = 0;
  let promoCode: string | undefined;
  if (input.promoCode && input.userId) {
    const promo = await validatePromo(
      prisma,
      input.promoCode,
      input.userId,
      afterSurge,
      vehicleType,
    );
    if (promo.valid) {
      promoDiscount = promo.fixedDiscount > 0
        ? promo.fixedDiscount
        : afterSurge * promo.discountRate;
      promoCode = input.promoCode;
    }
    // If invalid, we silently ignore — the estimate still returns without promo.
    // The actual error surfaces on trip creation, not on estimate.
  }

  const afterPromo = Math.max(afterSurge - promoDiscount, 0);

  // 7. Apply minFare (AFTER surge + promo)
  const fareEstimate = Math.max(afterPromo, minFare);

  // 8. Build breakdown
  const breakdown: FareLineItem[] = [
    { label: 'Base fare', amount: round2(baseFare) },
    { label: `Distance (${distanceKm.toFixed(2)} km)`, amount: round2(distanceFare) },
    { label: `Time (${Math.round(timeMin)} min)`, amount: round2(timeFare) },
    { label: 'Booking fee', amount: round2(bookingFee) },
  ];
  if (nightSurcharge > 0) {
    breakdown.push({ label: 'Night surcharge', amount: round2(nightSurcharge) });
  }
  if (surgeMultiplier > 1.0) {
    breakdown.push({
      label: `Surge (${surgeMultiplier.toFixed(1)}×)`,
      amount: round2(surgeFareAdjustment),
    });
  }
  if (promoDiscount > 0) {
    breakdown.push({ label: `Promo ${promoCode ?? ''}`, amount: -round2(promoDiscount) });
  }
  breakdown.push({ label: 'Minimum fare floor', amount: round2(minFare) });

  return {
    distanceMeters: Math.round(distanceMeters),
    estimatedDurationSec,
    vehicleType,
    baseFare: round2(baseFare),
    distanceFare: round2(distanceFare),
    timeFare: round2(timeFare),
    bookingFee: round2(bookingFee),
    nightSurcharge: round2(nightSurcharge),
    surgeMultiplier,
    surgeFareAdjustment: round2(surgeFareAdjustment),
    promoDiscount: round2(promoDiscount),
    promoCode,
    fareEstimate: round2(fareEstimate),
    minFare: round2(minFare),
    currency: 'USD',
    breakdown,
  };
}

// ─── Helpers ─────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
