/**
 * polyline.ts — Google-encoded polyline codec helpers.
 *
 * The backend `/maps/route` endpoint returns the drivable route geometry as a
 * Google-encoded polyline string (OSRM `geometries=polyline`). The driver
 * screens decode it into `LatLng[]` and feed it to `<Polyline>` so the real
 * route is drawn on the navigation map (both native react-native-maps and the
 * web stub).
 */

import type { LatLng } from 'react-native-maps';

/** Decode a Google-encoded polyline into `[lat, lng]` pairs. */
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

/** Decode an encoded polyline straight into react-native-maps `LatLng[]`. */
export function decodePolylineToLatLngs(encoded: string): LatLng[] {
  return decodePolyline(encoded).map(([latitude, longitude]) => ({ latitude, longitude }));
}
