/**
 * pricing.service.ts — Fare calculation engine for UberCole.
 *
 * Implements the MVP fare formula per wiki/BusinessRules.md:
 *
 *   RawFare = (Base + DistanceKm × DistanceRate + TimeMin × TimeRate + BookingFee + NightSurcharge)
 *             × SurgeMultiplier
 *             Then clamped to `minFare`.
 *
 * NOTE: Promo discounts are NOT applied here — call promotions.service.validatePromo
 * separately after getting the raw fare. This keeps pricing and promotions concerns separated.
 *
 * Business rules enforced (see wiki/BusinessRules.md):
 *  - Surge capped at `maxSurgeMultiplier` (default 3.0x)
 *  - Surge disabled for new users (first 3 trips)
 *  - Night surcharge added to base if hour is within nightSurcharge window
 *  - Booking fee is flat, added before surge
 */

import type { PrismaClient, VehicleType } from '@prisma/client';
import type Redis from 'ioredis';
import { getDynamicSurgeMultiplier } from './surge.service.js';

// ─── Types ───────────────────────────────────────────────────

export interface FareEstimateInput {
  pickupLat: number;
  pickupLng: number;
  destinationLat: number;
  destinationLng: number;
  vehicleType: VehicleType;
  /** Rider's trip count — surge is disabled for first 3 trips. */
  riderTripCount?: number;
  /** Tier benefit (P04): % off the booking fee (0-50). */
  bookingFeeDiscountPct?: number;
  /** Optional Redis instance for dynamic supply/demand surge. */
  redis?: Redis | null;
  /**
   * Multi-stop override (leg-chain totals for pickup→stops→destination).
   * When set, the fare formula runs unchanged over these values instead of
   * the direct pickup→destination haversine.
   */
  distanceMetersOverride?: number;
  estimatedDurationSecOverride?: number;
}

/** A single point on a trip leg chain (pickup, stop, or destination). */
export interface LegPoint {
  lat: number;
  lng: number;
}

/** Max intermediate stops allowed on a multi-stop trip. */
export const MAX_TRIP_STOPS = 2;

/**
 * Sums haversine distances over a leg chain (pickup→stop₁→…→destination).
 * Returns metres. A 2-point chain equals the direct haversine distance.
 */
export function sumLegDistanceMeters(points: LegPoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistance(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  }
  return total;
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

/**
 * Recursively flattens GeoJSON coordinates into [lng, lat] pairs.
 */
function flattenCoords(coords: number[][][] | number[][][][]): [number, number][] {
  const result: [number, number][] = [];
  function recurse(arr: number[] | number[][] | number[][][] | number[][][][]): void {
    if (Array.isArray(arr)) {
      if (arr.length > 0 && typeof arr[0] === 'number') {
        // [lng, lat] pair
        result.push([(arr as number[])[0], (arr as number[])[1]]);
      } else {
        for (const sub of arr as number[][]) {
          recurse(sub);
        }
      }
    }
  }
  recurse(coords);
  return result;
}

// ─── Main fare calculation ───────────────────────────────────

/**
 * Calculate a raw fare estimate per the MVP formula in wiki/BusinessRules.md.
 *
 *   RawFare = (Base + DistanceKm × DistanceRate + TimeMin × TimeRate + BookingFee + NightSurcharge)
 *             × SurgeMultiplier
 *             Then clamped to `minFare`.
 *
 * NOTE: Promo discounts are NOT applied here — call promotions.service.validatePromo
 * separately after getting the raw fare. This keeps pricing and promotions concerns separated.
 */
export async function calculateFareEstimate(
  prisma: PrismaClient,
  input: FareEstimateInput,
): Promise<FareEstimateResult> {
  const { pickupLat, pickupLng, destinationLat, destinationLng, vehicleType } = input;

  // 1. Distance + duration (multi-stop overrides take precedence when set)
  const distanceMeters = input.distanceMetersOverride
    ?? haversineDistance(pickupLat, pickupLng, destinationLat, destinationLng);
  const estimatedDurationSec = input.estimatedDurationSecOverride
    ?? estimateDurationSec(distanceMeters);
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
  const bookingFeeBase = pricing ? Number(pricing.bookingFee) : 1.0;
  // Tier privilege: percentage off the booking fee (feeReductionPct)
  const bookingFee = round2(bookingFeeBase * (1 - (input.bookingFeeDiscountPct ?? 0) / 100));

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

  // 4. Surge multiplier (zone-based + dynamic supply/demand)
  let surgeMultiplier = 1.0;
  const surgeEnabled = pricing?.surgeEnabled ?? true;
  const riderTripCount = input.riderTripCount ?? 0;
  const isNewUser = riderTripCount < 3; // wiki: surge disabled for first 3 trips

  if (surgeEnabled && !isNewUser) {
    // Zone-based surge (admin-configured polygons)
    const zoneSurge = await getSurgeMultiplier(prisma, pickupLat, pickupLng);
    // Dynamic supply/demand surge (Redis GEO)
    const { multiplier: dynamicSurge } = await getDynamicSurgeMultiplier(
      input.redis ?? null,
      pickupLat,
      pickupLng,
    );
    // Final surge = max(zone, dynamic) — zone acts as a floor
    surgeMultiplier = Math.max(zoneSurge, dynamicSurge);
    const maxSurge = pricing?.maxSurgeMultiplier ?? 3.0;
    surgeMultiplier = Math.min(surgeMultiplier, maxSurge);
    surgeMultiplier = Math.max(surgeMultiplier, 1.0);
  }

  // 5. Subtotal and fare (no promo — promotions are applied by the caller)
  const subtotal = baseFare + distanceFare + timeFare + bookingFee + nightSurcharge;
  const surgeFareAdjustment = subtotal * (surgeMultiplier - 1.0);
  const afterSurge = subtotal * surgeMultiplier;
  const fareEstimate = Math.max(afterSurge, minFare);

  // 6. Build breakdown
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
  if (fareEstimate === minFare && afterSurge < minFare) {
    breakdown.push({ label: 'Minimum fare applied', amount: 0 });
  }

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
    promoDiscount: 0,
    promoCode: undefined,
    fareEstimate: round2(fareEstimate),
    minFare: round2(minFare),
    currency: 'DZD',
    breakdown,
  };
}

// ─── Negotiation floor (inDrive-style fare bargaining) ─────

/**
 * Floor factor for negotiable pricing (CompetitiveFeatures §3): riders may
 * not offer below this fraction of the algorithmic fare, so bargaining
 * can't sink fares below cost. Configurable per city later (admin).
 */
export const NEGOTIATION_FLOOR_FACTOR = 0.7;

/**
 * Computes the system floor for a negotiable-pricing offer:
 * floor = NEGOTIATION_FLOOR_FACTOR × algorithmic fare (surge included).
 * Returns both so the client can show the rider the market price vs floor.
 */
export async function computeNegotiationFloor(
  prisma: PrismaClient,
  input: FareEstimateInput,
): Promise<{ floorAmount: number; algorithmicFare: number }> {
  const fare = await calculateFareEstimate(prisma, input);
  return {
    floorAmount: round2(fare.fareEstimate * NEGOTIATION_FLOOR_FACTOR),
    algorithmicFare: fare.fareEstimate,
  };
}

// ─── Helpers ─────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
