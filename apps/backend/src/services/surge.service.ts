/**
 * UberCole Surge Service — Dynamic supply/demand surge pricing
 *
 * Computes a real-time surge multiplier based on the ratio of active trip
 * requests (demand) to available ONLINE drivers (supply) within a radius
 * of the pickup location.
 *
 * Formula:
 *   ratio = demand / max(supply, 1)
 *   dynamicMultiplier = 1 + max(0, ratio - 1) * DAMPENING_FACTOR
 *   Clamped to [1.0, MAX_DYNAMIC_SURGE]
 *
 * The final surge applied to a fare is: max(zoneSurge, dynamicSurge)
 * — zone-based surge (admin-configured polygons) acts as a floor.
 *
 * Data sources:
 *   - Demand: Redis set `surge:demand:{geohash}` or DB count of MATCHING trips
 *   - Supply: Redis GEO set `drivers:locations` (GEORADIUS count)
 */

import type Redis from 'ioredis';
import { logger } from '../utils/logger.js';

// ─── Configuration ─────────────────────────────────────────
const SURGE_RADIUS_KM = 5; // Area to consider around pickup
const DAMPENING_FACTOR = 0.5; // Smooths the ratio → multiplier curve
const MAX_DYNAMIC_SURGE = 2.5; // Cap for dynamic component
const MIN_DEMAND_FOR_SURGE = 3; // Don't surge if fewer than N active requests

/**
 * Compute the dynamic supply/demand surge multiplier for a location.
 * Returns 1.0 (no surge) when Redis is unavailable or data is insufficient.
 */
export async function getDynamicSurgeMultiplier(
  redis: Redis | null | undefined,
  lat: number,
  lng: number,
): Promise<{ multiplier: number; demand: number; supply: number }> {
  if (!redis) {
    return { multiplier: 1.0, demand: 0, supply: 0 };
  }

  try {
    // Supply: count ONLINE drivers within radius (Redis GEO)
    const supplyResult = await redis.georadius(
      'drivers:locations',
      lng,
      lat,
      SURGE_RADIUS_KM,
      'km',
    ) as string[];
    const supply = supplyResult?.length ?? 0;

    // Demand: count active trip requests in the area.
    // We use a Redis sorted set `surge:active-trips` scored by timestamp.
    // Each entry is a tripId with its pickup coords stored in a hash.
    // For MVP simplicity, we count entries in the geo set `surge:demand`.
    const demandResult = await redis.georadius(
      'surge:demand',
      lng,
      lat,
      SURGE_RADIUS_KM,
      'km',
    ) as string[];
    const demand = demandResult?.length ?? 0;

    // Don't surge for trivially low demand
    if (demand < MIN_DEMAND_FOR_SURGE) {
      return { multiplier: 1.0, demand, supply };
    }

    // Compute ratio and apply dampening
    const ratio = demand / Math.max(supply, 1);
    let multiplier = 1.0;
    if (ratio > 1.0) {
      multiplier = 1.0 + (ratio - 1.0) * DAMPENING_FACTOR;
    }
    multiplier = Math.min(multiplier, MAX_DYNAMIC_SURGE);
    multiplier = Math.max(multiplier, 1.0);

    // Round to 1 decimal for clean display (1.2×, 1.5×, 2.0×)
    multiplier = Math.round(multiplier * 10) / 10;

    logger.debug({ lat, lng, demand, supply, ratio, multiplier }, 'Dynamic surge computed');
    return { multiplier, demand, supply };
  } catch (err) {
    logger.warn({ err, lat, lng }, 'Dynamic surge computation failed — defaulting to 1.0');
    return { multiplier: 1.0, demand: 0, supply: 0 };
  }
}

/**
 * Register a trip request in the demand geo set.
 * Called when a trip enters MATCHING status.
 */
export async function registerDemand(redis: Redis, tripId: string, lat: number, lng: number): Promise<void> {
  try {
    await redis.geoadd('surge:demand', lng, lat, tripId);
    // Auto-expire: remove after 10 minutes (matching shouldn't take longer)
    // We use a separate cleanup or TTL on the key level isn't possible per-member,
    // so we rely on the matching worker removing it on completion.
  } catch (err) {
    logger.warn({ err, tripId }, 'Failed to register demand for surge');
  }
}

/**
 * Remove a trip from the demand geo set.
 * Called when a trip leaves MATCHING (matched, cancelled, no-driver-found).
 */
export async function removeDemand(redis: Redis, tripId: string): Promise<void> {
  try {
    await redis.zrem('surge:demand', tripId);
  } catch (err) {
    logger.warn({ err, tripId }, 'Failed to remove demand from surge');
  }
}
