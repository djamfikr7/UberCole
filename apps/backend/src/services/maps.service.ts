/**
 * maps.service.ts — Geocoding (Photon) and Routing (OSRM) integration.
 *
 * Photon ( Nominatim-compatible ): forward geocode (address → lat/lng)
 *   and reverse geocode (lat/lng → address).
 * OSRM: route between two coordinates → distance (m) + duration (s).
 */

import { z } from 'zod';
import { logger } from '../utils/logger.js';
import { photonBreaker, osrmBreaker, osrmFallbackBreaker } from '../utils/circuit-breaker.js';

const PHOTON_URL = process.env.PHOTON_URL ?? 'http://localhost:2322';
// Public Photon instance used as a dev fallback when the local Photon container
// is not running (or has no data). Set PHOTON_FALLBACK_URL=none to disable.
const PHOTON_FALLBACK_URL = process.env.PHOTON_FALLBACK_URL ?? 'https://photon.komoot.io';
const OSRM_URL = process.env.OSRM_URL ?? 'http://localhost:5000';
// Public OSRM demo used as a dev fallback when the local OSRM container is not running.
// Set OSRM_FALLBACK_URL=none to disable the fallback.
const OSRM_FALLBACK_URL = process.env.OSRM_FALLBACK_URL ?? 'https://router.project-osrm.org';
// Nominatim (OSM) is used when both Photon instances are unreachable so address
// search keeps working with Algeria-first results instead of returning empty hits.
const NOMINATIM_URL = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface GeoFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    name: string;
    city?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    postcode?: string;
  };
}

export interface GeocodeResult {
  query: string;
  hits: GeoFeature[];
  /** True when the geocoder is unavailable and the response is empty (degraded). */
  degraded?: boolean;
}

export interface ReverseGeocodeResult {
  lat: number;
  lon: number;
  displayName: string;
  city?: string;
  country?: string;
}

export interface RouteResult {
  distanceMeters: number;
  durationSeconds: number;
  geometry?: string; // encoded polyline
  /** True when this is a straight-line haversine estimate (OSRM unavailable). */
  approximate?: boolean;
  /** Straight-line distance in km (present when approximate). */
  distanceKm?: number;
  /** Estimated duration in minutes (present when approximate). */
  durationMin?: number;
}

/** A single waypoint on a route (pickup, stop, or destination). */
export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Joins waypoints into an OSRM `route/v1/driving` coordinates string
 * (`lng,lat;lng,lat;…`). Exported for unit testing.
 */
export function buildOsrmCoords(points: LatLng[]): string {
  return points.map((p) => `${p.lng},${p.lat}`).join(';');
}

// ─── Schemas (for Zod parsing) ─────────────────────────────────────────────────

const photonFeatureSchema = z.object({
  geometry: z.object({
    coordinates: z.tuple([z.number(), z.number()]),
  }),
  properties: z.object({
    name: z.string(),
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    countrycode: z.string().optional(),
    postcode: z.string().optional(),
  }),
});

const photonResponseSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(photonFeatureSchema),
});

const osrmRouteSchema = z.object({
  distance: z.number(),
  duration: z.number(),
  geometry: z.string().optional(),
});

const osrmResponseSchema = z.object({
  code: z.literal('Ok'),
  routes: z.array(osrmRouteSchema),
});

// ─── Error type ───────────────────────────────────────────────────────────────

export class MapsServiceError extends Error {
  constructor(
    message: string,
    public readonly service: 'photon' | 'osrm',
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'MapsServiceError';
  }
}

// ─── Geocoding ───────────────────────────────────────────────────────────────

/**
 * Fetch a Photon GeoJSON FeatureCollection, trying the local instance first and
 * falling back to the public Photon demo when the local one is unavailable
 * (container down or no data) — mirroring the OSRM fallback in getRoute().
 * `buildPath` maps a base URL to the request path (the public Photon API uses
 * different paths than the bundled photon-api image).
 */
async function fetchPhotonFeatures(
  buildPath: (base: string) => string,
): Promise<z.infer<typeof photonResponseSchema>['features']> {
  return photonBreaker.exec(async () => {
    const bases = [PHOTON_URL];
    if (PHOTON_FALLBACK_URL.toLowerCase() !== 'none') bases.push(PHOTON_FALLBACK_URL);

    let lastErr: unknown;
    for (const base of bases) {
      try {
        const res = await fetch(`${base}${buildPath(base)}`, {
          signal: AbortSignal.timeout(5_000),
        });
        if (!res.ok) {
          lastErr = new MapsServiceError(`Photon returned ${res.status}`, 'photon', res.status);
          continue;
        }
        const data: unknown = await res.json();
        const parsed = photonResponseSchema.safeParse(data);
        if (!parsed.success) {
          lastErr = new MapsServiceError('Photon response shape unexpected', 'photon');
          continue;
        }
        return parsed.data.features;
      } catch (err) {
        if (err instanceof MapsServiceError) {
          lastErr = err;
          continue;
        }
        lastErr = new MapsServiceError(`Photon unreachable: ${String(err)}`, 'photon');
      }
    }
    throw lastErr instanceof MapsServiceError
      ? lastErr
      : new MapsServiceError('Photon unreachable', 'photon');
  });
}

/**
 * Nominatim GeoJSON-compatible fallback for forward geocoding when Photon is
 * down (e.g. outbound access to photon.komoot.io is blocked). Returns the same
 * GeoFeature shape so callers need no changes.
 */
async function fetchNominatimFeatures(
  query: string,
  opts: { limit: number; lang: string; countrycode?: string },
): Promise<z.infer<typeof photonResponseSchema>['features']> {
  const p = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    addressdetails: '1',
    limit: String(opts.limit),
    'accept-language': opts.lang,
  });
  if (opts.countrycode) p.set('countrycodes', opts.countrycode);
  const res = await fetch(`${NOMINATIM_URL}/search?${p}`, {
    signal: AbortSignal.timeout(6_000),
    headers: { 'User-Agent': 'UberCole/1.0 (local-first geocoding)' },
  });
  if (!res.ok) throw new MapsServiceError(`Nominatim returned ${res.status}`, 'photon', res.status);
  const data: unknown = await res.json();
  if (!Array.isArray(data)) throw new MapsServiceError('Nominatim response shape unexpected', 'photon');
  return data.flatMap((item: unknown) => {
    const row = item as {
      lat?: string;
      lon?: string;
      name?: string;
      address?: Record<string, string | undefined>;
    };
    const lat = Number(row.lat);
    const lon = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const addr = row.address ?? {};
    return [{
      geometry: { coordinates: [lon, lat] as [number, number] },
      properties: {
        name: row.name ?? addr.city ?? addr.town ?? addr.village ?? addr.state ?? query,
        city: addr.city ?? addr.town ?? addr.village,
        state: addr.state,
        country: addr.country,
        countrycode: addr.country_code?.toUpperCase(),
        postcode: addr.postcode,
      },
    }];
  });
}

/**
 * Forward geocode: free-text address → sorted list of GeoFeature hits.
 * Respects `limit` (default 5), `lang` (default 'en') and `countrycode`
 * (default: 'dz' — Algeria-first, per the market; falls back to a global
 * search when the filtered query has zero hits, so international lookups
 * still resolve).
 */
export async function forwardGeocode(
  query: string,
  opts: { limit?: number; lang?: string; layer?: string; countrycode?: string } = {},
): Promise<GeocodeResult> {
  const { limit = 5, lang = 'en', layer, countrycode } = opts;
  const cc = countrycode ?? process.env.GEOCOUNTRY ?? 'dz';

  const fetchHits = (params: URLSearchParams) =>
    fetchPhotonFeatures((base) =>
      base === PHOTON_FALLBACK_URL ? `/api?${params}` : `/api/1/lookup?${params}`,
    );

  let features: z.infer<typeof photonResponseSchema>['features'];
  try {
    const params = new URLSearchParams({ q: query, limit: String(limit), lang });
    if (layer) params.set('layer', layer);
    if (cc) params.set('countrycode', cc);
    try {
      features = await fetchHits(params);
      // Algeria-first: empty country-filtered result → retry without the filter
      // so non-Algerian addresses still resolve.
      if (features.length === 0 && cc) {
        const globalParams = new URLSearchParams({ q: query, limit: String(limit), lang });
        if (layer) globalParams.set('layer', layer);
        features = await fetchHits(globalParams);
      }
    } catch (photonErr) {
      logger.warn({ err: photonErr, query }, 'Photon unavailable — trying Nominatim');
      features = await fetchNominatimFeatures(query, { limit, lang, countrycode: cc });
      if (features.length === 0 && cc) {
        features = await fetchNominatimFeatures(query, { limit, lang });
      }
    }
  } catch (err) {
    // Both Photon instances down (or circuit open) — degrade to an empty hit
    // list instead of failing the request (ResilienceAudit #18). Reverse
    // geocode already degrades to a coordinate label; this makes forward
    // geocode degrade consistently.
    logger.warn({ err, query }, 'Geocoding unavailable — returning empty hits');
    return { query, hits: [], degraded: true };
  }

  if (features.length === 0) {
    return { query, hits: [], degraded: true };
  }

  return {
    query,
    hits: features.map((f) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: f.geometry.coordinates as [number, number] },
      properties: {
        name: f.properties.name,
        city: f.properties.city,
        state: f.properties.state,
        country: f.properties.country,
        countrycode: f.properties.countrycode,
        postcode: f.properties.postcode,
      },
    })),
  };
}

/**
 * Reverse geocode: lat/lng → human-readable address.
 */
export async function reverseGeocode(lat: number, lon: number): Promise<ReverseGeocodeResult> {
  let features: z.infer<typeof photonResponseSchema>['features'];
  try {
    features = await fetchPhotonFeatures((base) => {
      if (base === PHOTON_FALLBACK_URL) {
        // Public Photon dedicated reverse endpoint (lat/lon query params).
        const p = new URLSearchParams({ lat: String(lat), lon: String(lon), limit: '1', lang: 'en' });
        return `/reverse?${p}`;
      }
      // Local photon-api image: nearest feature via a tight bbox (±0.005°).
      const bbox = `${lon - 0.005},${lat - 0.005},${lon + 0.005},${lat + 0.005}`;
      const p = new URLSearchParams({ q: 'node', bbox, limit: '1', lang: 'en' });
      return `/api/1/lookup?${p}`;
    });
  } catch {
    // Geocoder unavailable — fall back to a plain coordinate label.
    return { lat, lon, displayName: `${lat.toFixed(6)}, ${lon.toFixed(6)}` };
  }

  if (features.length === 0) {
    return { lat, lon, displayName: `${lat.toFixed(6)}, ${lon.toFixed(6)}` };
  }

  const hit = features[0];
  const [hitLon, hitLat] = hit.geometry.coordinates;
  const props = hit.properties;
  const parts = [
    props.name,
    props.city,
    props.state,
    props.country,
  ].filter(Boolean);

  return {
    lat: hitLat,
    lon: hitLon,
    displayName: parts.join(', ') || `${lat.toFixed(6)}, ${lon.toFixed(6)}`,
    city: props.city,
    country: props.country,
  };
}

// ─── Routing ──────────────────────────────────────────────────────────────────

/**
 * Fetch a route from a specific OSRM base URL given a pre-joined coordinates
 * string. Returns distance (m), duration (s), and the encoded polyline
 * geometry. Throws MapsServiceError on any failure.
 */
async function fetchOsrmRouteCoords(baseUrl: string, coords: string): Promise<RouteResult> {
  // Per-upstream breaker: the local container being down must not open the
  // circuit for the public fallback.
  const breaker = baseUrl === OSRM_URL ? osrmBreaker : osrmFallbackBreaker;
  return breaker.exec(async () => {
    const url =
      `${baseUrl}/route/v1/driving/${coords}` +
      `?overview=simplified&geometries=polyline`;

    let data: unknown;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      if (!res.ok) {
        throw new MapsServiceError(`OSRM returned ${res.status}`, 'osrm', res.status);
      }
      data = await res.json();
    } catch (err) {
      if (err instanceof MapsServiceError) throw err;
      throw new MapsServiceError(`OSRM unreachable: ${String(err)}`, 'osrm');
    }

    const parsed = osrmResponseSchema.safeParse(data);
    if (!parsed.success || parsed.data.routes.length === 0) {
      const code = (data as { code?: string })?.code;
      throw new MapsServiceError(
        code === 'NoRoute' ? 'No route found between the two points' : 'OSRM response unexpected',
        'osrm',
      );
    }

    const route = parsed.data.routes[0];

    // Guard against empty/degenerate routes (e.g. local OSRM with wrong map data
    // returning distance=0, duration=0). Treat these as failures so the caller
    // can fall through to the fallback OSRM instance.
    if (route.distance <= 0 && route.duration <= 0) {
      throw new MapsServiceError('OSRM returned empty route (distance=0, duration=0)', 'osrm');
    }

    return {
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      geometry: route.geometry,
    };
  });
}

/**
 * Fetch a route between two points from a specific OSRM base URL.
 * Thin wrapper over fetchOsrmRouteCoords (keeps existing call sites unchanged).
 */
async function fetchOsrmRoute(
  baseUrl: string,
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): Promise<RouteResult> {
  return fetchOsrmRouteCoords(
    baseUrl,
    buildOsrmCoords([
      { lat: fromLat, lng: fromLon },
      { lat: toLat, lng: toLon },
    ]),
  );
}

/**
 * Get route between two points via OSRM (driving profile).
 * Returns distance in metres, duration in seconds, and the encoded polyline geometry.
 *
 * Tries the local OSRM instance first; if it is unreachable (e.g. the docker container
 * is not running), falls back to the public OSRM demo so routing/geometry still works
 * in local development. Disable the fallback with OSRM_FALLBACK_URL=none.
 */
export async function getRoute(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
): Promise<RouteResult> {
  try {
    return await fetchOsrmRoute(OSRM_URL, fromLat, fromLon, toLat, toLon);
  } catch (primaryErr) {
    if (OSRM_FALLBACK_URL.toLowerCase() === 'none') {
      // No fallback configured — degrade to a straight-line estimate once the
      // breaker is open; otherwise surface the error for the route layer.
      if (osrmBreaker.getState() === 'OPEN') return haversineRoute(fromLat, fromLon, toLat, toLon);
      throw primaryErr;
    }
    try {
      // Local OSRM unavailable — retry against the public demo (dev convenience).
      return await fetchOsrmRoute(OSRM_FALLBACK_URL, fromLat, fromLon, toLat, toLon);
    } catch (fallbackErr) {
      // Both instances down AND the breaker has opened (repeated failures) —
      // degrade to a straight-line haversine estimate instead of 502ing
      // clients (ResilienceAudit #7).
      if (osrmBreaker.getState() === 'OPEN') return haversineRoute(fromLat, fromLon, toLat, toLon);
      throw fallbackErr;
    }
  }
}

/**
 * Get route through multiple waypoints (pickup→stops→destination) via OSRM
 * (driving profile). Keeps the first geometry; fallback behavior is identical
 * to the 2-point getRoute (public demo, then straight-line estimate once the
 * breaker is open).
 */
export async function getRouteViaLatLngs(points: LatLng[]): Promise<RouteResult> {
  const coords = buildOsrmCoords(points);
  try {
    return await fetchOsrmRouteCoords(OSRM_URL, coords);
  } catch (primaryErr) {
    if (OSRM_FALLBACK_URL.toLowerCase() === 'none') {
      if (osrmBreaker.getState() === 'OPEN') return haversineRouteVia(points);
      throw primaryErr;
    }
    try {
      return await fetchOsrmRouteCoords(OSRM_FALLBACK_URL, coords);
    } catch (fallbackErr) {
      if (osrmBreaker.getState() === 'OPEN') return haversineRouteVia(points);
      throw fallbackErr;
    }
  }
}

/**
 * Straight-line route estimate used when OSRM is unavailable and the circuit
 * breaker is open. Assumes ~25 km/h average urban driving speed for the
 * duration estimate; flagged `approximate: true` so clients can distinguish
 * it from a real drivable route (ResilienceAudit #7).
 */
function haversineRoute(fromLat: number, fromLon: number, toLat: number, toLon: number): RouteResult {
  return haversineRouteVia([
    { lat: fromLat, lng: fromLon },
    { lat: toLat, lng: toLon },
  ]);
}

/**
 * Multi-waypoint straight-line estimate: sums per-leg haversine distances.
 * A 2-point chain is identical to haversineRoute.
 */
function haversineRouteVia(points: LatLng[]): RouteResult {
  let distanceKm = 0;
  for (let i = 1; i < points.length; i++) {
    distanceKm += haversineDistance(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng) / 1000;
  }
  const durationMin = (distanceKm / 25) * 60;
  return {
    distanceMeters: Math.round(distanceKm * 1000),
    durationSeconds: Math.round(durationMin * 60),
    geometry: undefined,
    approximate: true,
    distanceKm: Math.round(distanceKm * 100) / 100,
    durationMin: Math.round(durationMin * 100) / 100,
  };
}

/**
 * Estimate fare distance between two lat/lng points using haversine.
 * Used as fallback when OSRM is unavailable.
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6_371_000; // Earth radius in metres
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}