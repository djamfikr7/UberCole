// Shared types + helpers for the dispatcher dashboard.

export interface TripUser {
  id?: string;
  fullName: string;
  phone?: string | null;
}

export interface TripDriver {
  id: string;
  status: string;
  user?: TripUser | null;
  /** Last persisted GPS position (updated by driver:location). */
  currentLat?: number | null;
  currentLng?: number | null;
}

export interface ActiveTrip {
  id: string;
  riderId: string;
  driverId?: string | null;
  driver?: TripDriver | null;
  rider?: TripUser | null;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  status: string;
  vehicleType: string;
  // Decimal fields are serialized as strings by the backend.
  fareEstimate: number | string;
}

// Status → route/marker color (kept in sync with the mobile simulator palette).
export const STATUS_COLORS: Record<string, string> = {
  REQUESTED: '#60a5fa',
  SCHEDULED: '#a78bfa',
  MATCHING: '#60a5fa',
  MATCHED: '#6c63ff',
  DRIVER_ARRIVING: '#fbbf24',
  ARRIVED: '#fb923c',
  IN_PROGRESS: '#34d399',
  COMPLETED: '#34d399',
  CANCELLED_BY_RIDER: '#f87171',
  CANCELLED_BY_DRIVER: '#f87171',
  CANCELLED_BY_SYSTEM: '#f87171',
  NO_DRIVER_FOUND: '#f87171',
};

export function statusColor(status: string): string {
  return STATUS_COLORS[status] ?? '#8b90a0';
}

export function formatFare(fare: number | string | null | undefined): string {
  if (fare === null || fare === undefined) return '—';
  const n = typeof fare === 'number' ? fare : Number(fare);
  return Number.isFinite(n) ? `${n.toFixed(2)} DZD` : '—';
}

/** Decode a Google-encoded polyline into [lat, lng] pairs. */
export function decodePolyline(encoded: string): [number, number][] {
  const points: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    points.push([lat / 1e5, lng / 1e5]);
  }
  return points;
}
