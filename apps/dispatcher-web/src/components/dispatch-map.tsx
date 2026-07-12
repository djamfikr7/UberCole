'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { getSocket } from '@/lib/socket-client';
import 'maplibre-gl/dist/maplibre-gl.css';

// MVP OSM raster style — no API key needed
const OSM_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }],
};

// Drivers cached as { id -> lngLat } map
type DriverPin = { id: string; lng: number; lat: number };

export function DispatchMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OSM_STYLE as unknown as maplibregl.StyleSpecification,
      center: [-73.99, 40.74], // NYC by default
      zoom: 11,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    // Subscribe to driver location updates
    const socket = getSocket();
    socket.on('driver:location', (data: DriverPin) => {
      const existing = markersRef.current.get(data.id);
      if (existing) {
        existing.setLngLat([data.lng, data.lat]);
      } else {
        const marker = new maplibregl.Marker({ color: '#10b981' })
          .setLngLat([data.lng, data.lat])
          .addTo(map);
        markersRef.current.set(data.id, marker);
      }
    });

    return () => {
      socket.off('driver:location');
      markersRef.current.forEach((m) => m.remove());
      map.remove();
    };
  }, []);

  return <div ref={containerRef} className="absolute inset-0" />;
}
