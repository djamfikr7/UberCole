/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Web-only implementation of the `react-native-maps` surface.
 *
 * react-native-maps ships native components that deep-import
 * `react-native/Libraries/...`, which cannot be bundled for the web platform
 * (there is no `Platform.js` for web inside the native `react-native` package).
 * Metro aliases `react-native-maps` to this module when `platform === "web"`
 * (see metro.config.js) so the driver app can render in a browser.
 *
 * On native platforms the real `react-native-maps` is used untouched.
 *
 * This renders a REAL interactive map using maplibre-gl with free OpenStreetMap
 * raster tiles (no API key needed). It supports the declarative `<Marker>` /
 * `<Polyline>` children that the driver navigation screen uses, so the
 * navigate-to-pickup and in-progress flows draw a real route.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import maplibregl from 'maplibre-gl';

export const PROVIDER_DEFAULT = 'default';
export const PROVIDER_GOOGLE = 'google';

export interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

// ---------------------------------------------------------------------------
// maplibre setup (OSM raster — no API key required)
// ---------------------------------------------------------------------------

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

const DEFAULT_CENTER: [number, number] = [-74.006, 40.7128]; // [lng, lat]
const DEFAULT_ZOOM = 12;

/**
 * maplibre-gl normally ships a companion stylesheet. Metro can't import `.css`
 * from node_modules, so we inject the small set of rules required for the
 * canvas, markers and attribution to position correctly.
 */
const MAPLIBRE_CRITICAL_CSS = `
.maplibregl-map{overflow:hidden;-webkit-tap-highlight-color:rgba(0,0,0,0)}
.maplibregl-canvas-container{position:absolute;width:100%;height:100%}
.maplibregl-canvas-container.maplibregl-interactive,.maplibregl-canvas-container.maplibregl-touch-drag-pan,.maplibregl-canvas-container.maplibregl-touch-zoom-rotate{cursor:move}
.maplibregl-canvas{position:absolute;width:100%;height:100%}
.maplibregl-marker{position:absolute;top:0;left:0;will-change:transform;opacity:1;transition:opacity .2s}
.maplibregl-marker svg{display:block}
.maplibregl-ctrl{margin:10px}
.maplibregl-ctrl-bottom-right{position:absolute;bottom:0;right:0}
.maplibregl-ctrl-attrib{background:rgba(255,255,255,.6);font-size:10px;line-height:14px;padding:0 5px;border-radius:4px 0 0 0}
.maplibregl-ctrl-attrib a{color:rgba(0,0,0,.75);text-decoration:none}
`;

let cssInjected = false;
function ensureMaplibreCss() {
  if (cssInjected || typeof document === 'undefined') return;
  if (document.getElementById('rn-maps-web-stub-css')) {
    cssInjected = true;
    return;
  }
  const style = document.createElement('style');
  style.id = 'rn-maps-web-stub-css';
  style.textContent = MAPLIBRE_CRITICAL_CSS;
  document.head.appendChild(style);
  cssInjected = true;
}

/**
 * Convert a react-native-maps Region into a maplibre bounds pair
 * `[[west, south], [east, north]]`. We hand maplibre the bounds and let
 * `cameraForBounds`/`fitBounds` derive the correct camera for the actual
 * container size, tile size and Mercator projection.
 */
function regionToBounds(region: Region): [[number, number], [number, number]] {
  const halfLat = region.latitudeDelta / 2;
  const halfLng = region.longitudeDelta / 2;
  return [
    [region.longitude - halfLng, region.latitude - halfLat], // [west, south]
    [region.longitude + halfLng, region.latitude + halfLat], // [east, north]
  ];
}

/**
 * Pixel inset applied when framing a region. Extra top padding keeps the
 * destination pin (anchored bottom-center, body extends ~40px up) from being
 * clipped at the top edge.
 */
const CAMERA_PADDING = { top: 48, bottom: 32, left: 32, right: 32 };
const CAMERA_MAX_ZOOM = 17;

// ---------------------------------------------------------------------------
// Context — lets declarative <Marker>/<Polyline> children reach the map
// ---------------------------------------------------------------------------

interface MapContextValue {
  map: maplibregl.Map | null;
}

const MapContext = createContext<MapContextValue>({ map: null });

// ---------------------------------------------------------------------------
// MapView
// ---------------------------------------------------------------------------

type MapViewProps = {
  children?: React.ReactNode;
  style?: any;
  region?: Region;
  initialRegion?: Region;
  provider?: string;
  showsUserLocation?: boolean;
  showsMyLocationButton?: boolean;
  onRegionChange?: (region: Region) => void;
  onRegionChangeComplete?: (region: Region) => void;
  [key: string]: any;
};

export function MapView(props: MapViewProps) {
  const { children, style, region, initialRegion } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Keep latest regions in refs so the (once-run) init effect and the
  // signature-driven camera effect always read current values.
  const regionRef = useRef<Region | undefined>(region);
  regionRef.current = region;
  const initialRegionRef = useRef<Region | undefined>(initialRegion);
  initialRegionRef.current = initialRegion;

  // ── Create the map once ────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current) return;
    ensureMaplibreCss();

    const initial = initialRegionRef.current ?? regionRef.current;

    let m: maplibregl.Map;
    try {
      m = new maplibregl.Map({
        container: containerRef.current,
        style: OSM_STYLE as unknown as maplibregl.StyleSpecification,
        center: initial ? [initial.longitude, initial.latitude] : DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        attributionControl: { compact: true },
      });
    } catch (e) {
      console.warn('[maps-web-stub] WebGL unavailable — showing fallback', e);
      setWebglFailed(true);
      return;
    }

    // Frame the initial region precisely before the first paint.
    if (initial) {
      const cam = m.cameraForBounds(regionToBounds(initial), {
        padding: CAMERA_PADDING,
        maxZoom: CAMERA_MAX_ZOOM,
      });
      if (cam) m.jumpTo(cam);
    }

    setMap(m);

    // Keep the canvas sized to the container (tab switches / layout shifts).
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => m.resize());
      ro.observe(containerRef.current);
    }

    return () => {
      ro?.disconnect();
      m.remove();
      setMap(null);
    };
  }, []);

  // ── Follow the controlled `region` prop ────────────────────────────────
  const regionSig = region
    ? `${region.latitude},${region.longitude},${region.latitudeDelta},${region.longitudeDelta}`
    : '';
  const firstCameraRef = useRef(true);

  useEffect(() => {
    if (!map || !regionSig) return;
    const r = regionRef.current;
    if (!r) return;
    const bounds = regionToBounds(r);
    if (firstCameraRef.current) {
      firstCameraRef.current = false;
      map.fitBounds(bounds, { padding: CAMERA_PADDING, maxZoom: CAMERA_MAX_ZOOM, duration: 0 });
    } else {
      map.fitBounds(bounds, { padding: CAMERA_PADDING, maxZoom: CAMERA_MAX_ZOOM, duration: 600 });
    }
  }, [map, regionSig]);

  const contextValue = useMemo(() => ({ map }), [map]);

  const flat = StyleSheet.flatten(style) ?? {};
  const containerStyle = {
    ...(flat as Record<string, unknown>),
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden' as const,
  };

  if (webglFailed) {
    return (
      <View style={[styles.fallback, style]}>
        <Text style={styles.fallbackLabel}>Map unavailable</Text>
        <Text style={styles.fallbackSub}>WebGL is not enabled in this browser.</Text>
      </View>
    );
  }

  return (
    <div ref={containerRef} style={containerStyle}>
      <MapContext.Provider value={contextValue}>{children}</MapContext.Provider>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Marker
// ---------------------------------------------------------------------------

type MarkerProps = {
  coordinate?: LatLng;
  title?: string;
  description?: string;
  pinColor?: string;
  children?: React.ReactNode;
  [key: string]: any;
};

export function Marker(props: MarkerProps) {
  const { map } = useContext(MapContext);
  const { coordinate, pinColor } = props;
  const markerRef = useRef<maplibregl.Marker | null>(null);

  const lat = coordinate?.latitude;
  const lng = coordinate?.longitude;

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    if (!map || lat === undefined || lng === undefined) return;

    markerRef.current = new maplibregl.Marker({ color: pinColor ?? '#10B981' })
      .setLngLat([lng, lat])
      .addTo(map);

    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [map, lat, lng, pinColor]);

  return null;
}

// ---------------------------------------------------------------------------
// Polyline
// ---------------------------------------------------------------------------

type PolylineProps = {
  coordinates?: LatLng[];
  strokeColor?: string;
  strokeWidth?: number;
  [key: string]: any;
};

let polylineCounter = 0;

export function Polyline(props: PolylineProps) {
  const { map } = useContext(MapContext);
  const { coordinates, strokeColor, strokeWidth } = props;
  const idRef = useRef(`rnm-polyline-${++polylineCounter}`);

  useEffect(() => {
    if (!map) return;

    const sourceId = `${idRef.current}-source`;
    const layerId = `${idRef.current}-layer`;
    const color = strokeColor ?? '#10B981';
    const width = strokeWidth ?? 5;

    const coords: [number, number][] = (coordinates ?? []).map((c) => [c.longitude, c.latitude]);

    let cancelled = false;

    const apply = () => {
      if (cancelled) return;
      const data: GeoJSON.Feature | GeoJSON.FeatureCollection =
        coords.length >= 2
          ? {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: coords },
            }
          : { type: 'FeatureCollection', features: [] };

      const existing = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
      if (existing) {
        existing.setData(data);
        map.setPaintProperty(layerId, 'line-color', color);
        map.setPaintProperty(layerId, 'line-width', width);
      } else {
        map.addSource(sourceId, { type: 'geojson', data });
        map.addLayer({
          id: layerId,
          type: 'line',
          source: sourceId,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': color, 'line-width': width, 'line-opacity': 0.9 },
        });
      }
    };

    if (map.isStyleLoaded()) apply();
    else map.once('load', apply);

    return () => {
      cancelled = true;
      // When the parent MapView unmounts it calls map.remove(), which tears
      // down the style before this child cleanup runs. getLayer() would then
      // throw — guard it. map.remove() already disposed every layer/source.
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        /* map already destroyed — no-op */
      }
    };
  }, [map, coordinates, strokeColor, strokeWidth]);

  return null;
}

// ---------------------------------------------------------------------------
// Callout — no-op on web (native-only affordance)
// ---------------------------------------------------------------------------

export function Callout(_props: { children?: React.ReactNode; [key: string]: any }) {
  return null;
}

const styles = StyleSheet.create({
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#e5e7eb',
  },
  fallbackLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6b7280',
  },
  fallbackSub: {
    marginTop: 4,
    fontSize: 12,
    color: '#9ca3af',
  },
});

export default MapView;
