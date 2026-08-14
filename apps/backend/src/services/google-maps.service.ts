/**
 * google-maps.service.ts — Google Maps Platform integration.
 *
 * Server-side proxy for the Google Places API (and Geocoding), so the browser
 * and native clients never hold the server key. The Maps JavaScript API / Maps
 * SDK for Android use a *separate* browser/native key (referrer- or
 * app-restricted), exposed through the /config endpoint only when configured.
 *
 * Key handling (secure-by-default):
 *   - GOOGLE_API_KEY        → server key (Places/Geocoding proxy) — never sent to clients
 *   - GOOGLE_MAPS_WEB_KEY   → browser key for Maps JS (HTTP-referrer restricted)
 *   - GOOGLE_MAPS_MAP_ID    → Cloud Map ID with 3D/WebGL enabled (required for 3D tilt)
 *
 * When GOOGLE_API_KEY is absent, every call degrades to a stable 503 envelope
 * (GoogleMapsError code CONFIG) instead of leaking or crashing — the app keeps
 * working on its existing Photon/OSRM providers.
 */

import { CircuitBreaker } from '../utils/circuit-breaker.js';

const GOOGLE_PLACES_BASE = 'https://maps.googleapis.com/maps/api';

// ─── Error type ──────────────────────────────────────────────────────────────

export type GoogleMapsErrorCode =
  | 'NOT_CONFIGURED'      // GOOGLE_API_KEY missing
  | 'UPSTREAM_UNAVAILABLE' // network/HTTP failure
  | 'INVALID_RESPONSE'     // unexpected payload
  | 'GOOGLE_REJECTED';     // Google returned a non-OK status (bad key, quota, etc.)

export class GoogleMapsError extends Error {
  constructor(
    message: string,
    public readonly code: GoogleMapsErrorCode,
    public readonly statusCode: number = 502,
  ) {
    super(message);
    this.name = 'GoogleMapsError';
  }
}

// ─── Circuit breaker (per-service, matches Photon/OSRM pattern) ─────────────

const googleBreaker = new CircuitBreaker('google-maps', {
  timeoutMs: 6000,
  failureThreshold: 3,
  maxRetries: 0,
});

// ─── Config ─────────────────────────────────────────────────────────────────

export interface GoogleMapsConfig {
  configured: boolean;
  hasWebKey: boolean;
  mapId: string | null;
}

/** Read the server key at call time so a restart isn't required to pick it up. */
function serverKey(): string | undefined {
  return process.env.GOOGLE_API_KEY?.trim() || undefined;
}

export function googleConfig(): GoogleMapsConfig {
  const webKey = process.env.GOOGLE_MAPS_WEB_KEY?.trim() || serverKey() || '';
  return {
    configured: Boolean(serverKey()),
    hasWebKey: Boolean(webKey),
    mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || null,
  };
}

/**
 * Browser-safe public config: never expose the server key. Returns the web key
 * (falling back to the server key in dev so a single key works) — production
 * should set GOOGLE_MAPS_WEB_KEY separately.
 */
export function googlePublicConfig(): { configured: boolean; webKey: string | null; mapId: string | null } {
  const cfg = googleConfig();
  return {
    configured: cfg.configured,
    webKey: cfg.hasWebKey ? (process.env.GOOGLE_MAPS_WEB_KEY?.trim() || serverKey() || null) : null,
    mapId: cfg.mapId,
  };
}

// ─── Shared fetch helper ────────────────────────────────────────────────────

async function callGoogle<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  parse: (data: unknown) => T,
): Promise<T> {
  const key = serverKey();
  if (!key) {
    throw new GoogleMapsError('Google Maps API key is not configured', 'NOT_CONFIGURED', 503);
  }

  return googleBreaker.exec(async () => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    }
    qs.set('key', key);

    let res: Response;
    try {
      res = await fetch(`${GOOGLE_PLACES_BASE}${path}?${qs.toString()}`, {
        signal: AbortSignal.timeout(6000),
      });
    } catch (err) {
      throw new GoogleMapsError(`Google unreachable: ${String(err)}`, 'UPSTREAM_UNAVAILABLE');
    }
    if (!res.ok) {
      throw new GoogleMapsError(`Google returned ${res.status}`, 'UPSTREAM_UNAVAILABLE', res.status);
    }

    const data: unknown = await res.json().catch(() => null);
    if (data === null) throw new GoogleMapsError('Google returned non-JSON', 'INVALID_RESPONSE');

    // Google surfaces errors inside a 200 response with a `status` field.
    const status = (data as { status?: string })?.status;
    if (status && status !== 'OK' && status !== 'ZERO_RESULTS') {
      throw new GoogleMapsError(`Google API rejected request: ${status}`, 'GOOGLE_REJECTED', 502);
    }

    return parse(data);
  });
}

// ─── Places Autocomplete ─────────────────────────────────────────────────────

export interface PlacePrediction {
  placeId: string;
  description: string;
  mainText?: string;
  secondaryText?: string;
}

export async function googlePlacesAutocomplete(
  input: string,
  opts: { location?: string; radius?: number; sessiontoken?: string } = {},
): Promise<{ predictions: PlacePrediction[]; provider: 'google' }> {
  const data = await callGoogle<{ predictions?: Array<Record<string, unknown>> }>(
    '/place/autocomplete/json',
    {
      input,
      location: opts.location,
      radius: opts.radius,
      sessiontoken: opts.sessiontoken,
    },
    (d) => d as { predictions?: Array<Record<string, unknown>> },
  );

  const predictions = (data.predictions ?? []).map((p) => ({
    placeId: String(p.place_id ?? ''),
    description: String(p.description ?? ''),
    mainText: p.structured_formatting
      ? String((p.structured_formatting as { main_text?: string }).main_text ?? '')
      : undefined,
    secondaryText: p.structured_formatting
      ? String((p.structured_formatting as { secondary_text?: string }).secondary_text ?? '')
      : undefined,
  }));

  return { predictions, provider: 'google' };
}

// ─── Places Details ──────────────────────────────────────────────────────────

export interface PlaceDetails {
  placeId: string;
  name: string;
  formattedAddress?: string;
  lat?: number;
  lng?: number;
  types?: string[];
}

export async function googlePlacesDetails(placeId: string): Promise<{ details: PlaceDetails; provider: 'google' }> {
  const data = await callGoogle<{ result?: Record<string, unknown> }>(
    '/place/details/json',
    { place_id: placeId, fields: 'name,formatted_address,geometry,types' },
    (d) => d as { result?: Record<string, unknown> },
  );

  const r = data.result ?? {};
  const loc = (r.geometry as { location?: { lat?: number; lng?: number } })?.location;
  return {
    details: {
      placeId,
      name: String(r.name ?? ''),
      formattedAddress: r.formatted_address ? String(r.formatted_address) : undefined,
      lat: loc?.lat,
      lng: loc?.lng,
      types: Array.isArray(r.types) ? (r.types as string[]) : undefined,
    },
    provider: 'google',
  };
}

// ─── Geocoding (forward only — supplements Photon) ───────────────────────────

export async function googleForwardGeocode(query: string): Promise<{
  hits: Array<{ lat: number; lng: number; formattedAddress: string }>;
  provider: 'google';
}> {
  const data = await callGoogle<{ results?: Array<Record<string, unknown>> }>(
    '/geocode/json',
    { address: query },
    (d) => d as { results?: Array<Record<string, unknown>> },
  );

  const hits = (data.results ?? []).map((r) => {
    const loc = (r.geometry as { location?: { lat?: number; lng?: number } })?.location;
    return {
      lat: loc?.lat ?? 0,
      lng: loc?.lng ?? 0,
      formattedAddress: String(r.formatted_address ?? ''),
    };
  });

  return { hits, provider: 'google' };
}
