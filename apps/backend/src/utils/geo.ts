/**
 * geo.ts — G4 fleet parking-zone geometry helpers
 *
 * Minimal GeoJSON point-in-polygon support (ray casting). Supports both
 * `Polygon` and `Feature` (with geometry) shapes stored in ParkingZone.zoneGeo.
 */

export interface Point {
  lat: number;
  lng: number;
}

function parsePolygon(zoneGeo: string): number[][][] | null {
  try {
    const parsed = JSON.parse(zoneGeo) as {
      type?: string;
      geometry?: { type?: string; coordinates?: unknown };
      coordinates?: unknown;
    };
    const geometry = parsed.type === 'Feature' ? parsed.geometry : parsed;
    if (geometry?.type !== 'Polygon' || !Array.isArray(geometry.coordinates)) return null;
    return geometry.coordinates as number[][][];
  } catch {
    return null;
  }
}

/**
 * Ray-casting point-in-polygon test. Coordinates are [lng, lat] GeoJSON rings.
 * Returns false for malformed data — callers decide the fallback policy.
 */
export function isPointInZone(point: Point, zoneGeo: string): boolean {
  const rings = parsePolygon(zoneGeo);
  if (!rings || rings.length === 0 || rings[0].length < 4) return false;
  const ring = rings[0]; // exterior ring; holes ignored for scooter zones
  const { lng, lat } = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
