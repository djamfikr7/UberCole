'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { getSocket } from '@/lib/socket-client';
import { api } from '@/lib/api-client';
import { type ActiveTrip, decodePolyline, statusColor, formatFare } from '@/lib/types';
import 'maplibre-gl/dist/maplibre-gl.css';

// OpenFreeMap VECTOR styles — no API key needed (ADR-0020 rendering upgrade).
// Liberty (light, Google-like) / Dark (dark mode), picked at map init.
const OPENFREEMAP_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OPENFREEMAP_DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';

function resolveBaseStyle(): string {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return OPENFREEMAP_DARK_STYLE;
  }
  return OPENFREEMAP_LIGHT_STYLE;
}

const ROUTE_SOURCE = 'selected-route';
const ROUTE_LAYER = 'selected-route-line';

type LngLat = [number, number];

interface DispatchMapProps {
  trips: ActiveTrip[];
  selectedTripId: string | null;
}

function ensureRouteLayer(map: maplibregl.Map) {
  if (map.getSource(ROUTE_SOURCE)) return;
  map.addSource(ROUTE_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });
  map.addLayer({
    id: ROUTE_LAYER,
    type: 'line',
    source: ROUTE_SOURCE,
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#6c63ff', 'line-width': 5, 'line-opacity': 0.9 },
  });
}

export function DispatchMap({ trips, selectedTripId }: DispatchMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const driverMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const driverLocsRef = useRef<Map<string, LngLat>>(new Map()); // userId -> [lng, lat]
  const pickupMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map()); // tripId -> marker
  const pickupSigRef = useRef<string>('');
  const endpointMarkersRef = useRef<maplibregl.Marker[]>([]);
  const tripsRef = useRef<ActiveTrip[]>(trips);
  tripsRef.current = trips;

  const [webglFailed, setWebglFailed] = useState(false);

  // No hardcoded Algiers fallback: center on the first active trip when present,
  // otherwise show a neutral world view until real trip coordinates arrive.
  const firstTrip = trips.find((t) => Number.isFinite(t.pickupLat) && Number.isFinite(t.pickupLng));
  const initialCenter: LngLat = firstTrip
    ? [firstTrip.pickupLng, firstTrip.pickupLat]
    : [0, 0];

  // ── Map init (once) ──────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: resolveBaseStyle() as unknown as maplibregl.StyleSpecification,
        center: initialCenter,
        zoom: firstTrip ? 11 : 2,
      });
    } catch (e) {
      console.warn('WebGL not available, showing fallback', e);
      setWebglFailed(true);
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.on('load', () => ensureRouteLayer(map));

    // Live driver location updates (broadcast to role:DISPATCHER by the backend).
    const socket = getSocket();
    socket.on('driver:location', (data: { driverId: string; lat: number; lng: number }) => {
      driverLocsRef.current.set(data.driverId, [data.lng, data.lat]);
      const existing = driverMarkersRef.current.get(data.driverId);
      if (existing) {
        existing.setLngLat([data.lng, data.lat]);
      } else {
        const marker = new maplibregl.Marker({ color: '#10b981' })
          .setLngLat([data.lng, data.lat])
          .addTo(map);
        driverMarkersRef.current.set(data.driverId, marker);
      }
    });

    return () => {
      socket.off('driver:location');
      driverMarkersRef.current.forEach((m) => m.remove());
      driverMarkersRef.current.clear();
      pickupMarkersRef.current.forEach((m) => m.remove());
      pickupMarkersRef.current.clear();
      endpointMarkersRef.current.forEach((m) => m.remove());
      endpointMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ── Pickup markers for all active trips (color-coded by status) ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Only rebuild when the set of trips or their statuses actually change
    // (polling refreshes the array reference but rarely the content).
    const sig = trips.map((t) => `${t.id}:${t.status}`).sort().join('|');
    if (sig === pickupSigRef.current) return;
    pickupSigRef.current = sig;

    pickupMarkersRef.current.forEach((m) => m.remove());
    pickupMarkersRef.current.clear();
    for (const trip of trips) {
      const marker = new maplibregl.Marker({ color: statusColor(trip.status) })
        .setLngLat([trip.pickupLng, trip.pickupLat])
        .addTo(map);
      pickupMarkersRef.current.set(trip.id, marker);
    }
  }, [trips]);

  // ── Selected trip: route polyline + endpoints + focus ──────────
  // Depend on a stable signature so polling (new array ref) doesn't re-center the map.
  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null;
  const selectedSig = selectedTrip
    ? `${selectedTrip.id}:${selectedTrip.status}:${selectedTrip.pickupLat}:${selectedTrip.pickupLng}:${selectedTrip.destinationLat}:${selectedTrip.destinationLng}`
    : '';

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;

    endpointMarkersRef.current.forEach((m) => m.remove());
    endpointMarkersRef.current = [];

    const clearRoute = () => {
      const src = map.getSource(ROUTE_SOURCE) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData({ type: 'FeatureCollection', features: [] });
    };

    const trip = tripsRef.current.find((t) => t.id === selectedTripId) ?? null;
    if (!trip) {
      clearRoute();
      return;
    }

    const color = statusColor(trip.status);
    const pickup: LngLat = [trip.pickupLng, trip.pickupLat];
    const dest: LngLat = [trip.destinationLng, trip.destinationLat];

    endpointMarkersRef.current = [
      new maplibregl.Marker({ color: '#22c55e' }).setLngLat(pickup).addTo(map),
      new maplibregl.Marker({ color: '#ef4444' }).setLngLat(dest).addTo(map),
    ];

    const basePoints: LngLat[] = [pickup, dest];
    const driverUserId = trip.driver?.user?.id;
    if (driverUserId) {
      const dloc = driverLocsRef.current.get(driverUserId);
      if (dloc) basePoints.push(dloc);
    }

    const fitTo = (pts: LngLat[]) => {
      if (pts.length === 0) return;
      const lngs = pts.map((p) => p[0]);
      const lats = pts.map((p) => p[1]);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: 80, maxZoom: 15, duration: 600 },
      );
    };

    const drawLine = (coords: LngLat[], lineColor: string) => {
      if (!map.isStyleLoaded()) {
        // Style still loading — wait for 'load' AND poll as a fallback: a call
        // that lands after 'load' already fired would otherwise never draw.
        map.once('load', () => drawLine(coords, lineColor));
        let attempts = 0;
        const poll = setInterval(() => {
          if (attempts++ > 50) {
            clearInterval(poll);
            return;
          }
          if (map.isStyleLoaded()) {
            clearInterval(poll);
            drawLine(coords, lineColor);
          }
        }, 300);
        return;
      }
      ensureRouteLayer(map);
      const src = map.getSource(ROUTE_SOURCE) as maplibregl.GeoJSONSource | undefined;
      if (!src) return;
      src.setData({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: coords },
      });
      map.setPaintProperty(ROUTE_LAYER, 'line-color', lineColor);
    };

    // Straight placeholder immediately, replaced by real geometry when it arrives.
    drawLine([pickup, dest], color);
    fitTo(basePoints);

    api
      .post<{ geometry?: string }>('/api/v1/maps/route', {
        fromLat: trip.pickupLat,
        fromLon: trip.pickupLng,
        toLat: trip.destinationLat,
        toLon: trip.destinationLng,
      })
      .then((res) => {
        if (cancelled || !res?.geometry) return;
        const decoded = decodePolyline(res.geometry);
        if (decoded.length < 2) return;
        const coords: LngLat[] = decoded.map(([lat, lng]) => [lng, lat]);
        drawLine(coords, color);
        fitTo([...basePoints, ...coords]);
      })
      .catch(() => {
        /* keep the straight fallback line */
      });

    return () => {
      cancelled = true;
      endpointMarkersRef.current.forEach((m) => m.remove());
      endpointMarkersRef.current = [];
      clearRoute();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSig]);

  if (webglFailed) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-surface-card text-text-tertiary">
        <div className="text-center">
          <p className="text-lg font-semibold">Map unavailable</p>
          <p className="text-sm mt-1">WebGL is not enabled in this browser.</p>
          <p className="text-sm">Active rides are shown in the panel →</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div ref={containerRef} className="absolute inset-0" />
      {selectedTrip && (
        <div className="absolute bottom-4 left-4 z-10 w-72 rounded-lg border border-border bg-surface-card/95 p-3 text-sm shadow-xl backdrop-blur">
          <div className="mb-2 flex items-center justify-between">
            <span
              className="rounded px-2 py-0.5 text-xs font-semibold text-foreground"
              style={{ backgroundColor: statusColor(selectedTrip.status) }}
            >
              {selectedTrip.status.replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-text-tertiary">{selectedTrip.vehicleType}</span>
          </div>
          <p className="truncate text-text-secondary">▲ {selectedTrip.pickupAddress}</p>
          <p className="truncate text-text-secondary">▼ {selectedTrip.destinationAddress}</p>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-xs text-text-tertiary">
            <span>
              {selectedTrip.driver?.user?.fullName
                ? `Driver: ${selectedTrip.driver.user.fullName}`
                : 'Unassigned'}
            </span>
            <span>{formatFare(selectedTrip.fareEstimate)}</span>
          </div>
        </div>
      )}
    </>
  );
}
