/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Web-only implementation of the `react-native-maps` surface.
 *
 * Shared home (ADR-0020 Phase A — rendering unification): both the rider and
 * driver apps' metro configs alias `react-native-maps` to THIS file on the
 * `web` platform (see each app's metro.config.js). Native platforms keep the real
 * react-native-maps untouched.
 *
 * react-native-maps ships native components that deep-import
 * `react-native/Libraries/...`, which cannot be bundled for the web platform
 * (there is no `Platform.js` for web inside the native `react-native` package).
 * Metro aliases `react-native-maps` to this module when `platform === "web"`
 * (see metro.config.js) so the rider/driver apps can render in a browser.
 *
 * Unlike the previous gray placeholder, this renders a REAL interactive map
 * using maplibre-gl with free OpenStreetMap raster tiles (no API key needed),
 * mirroring the approach already proven in dispatcher-web's dispatch-map.tsx.
 * It supports the declarative `<Marker>` / `<Polyline>` children that the
 * rider/driver screens use, so booking, live-trip and navigation flows all
 * draw a real route.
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
// maplibre setup — OpenFreeMap VECTOR styles (no API key required, ADR-0020
// rendering upgrade). "Liberty" is the classic Google-like light style;
// "Dark Matter" for dark mode. Both are MapLibre-native vector styles with
// labels, road casing and zoom-independent crispness.
// ---------------------------------------------------------------------------

const OPENFREEMAP_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OPENFREEMAP_DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark-matter';

/** Pick the base style for the CURRENT theme (checked once at map init). */
function resolveBaseStyle(): string {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
    return OPENFREEMAP_DARK_STYLE;
  }
  return OPENFREEMAP_LIGHT_STYLE;
}

const DEFAULT_CENTER: [number, number] = [3.0588, 36.7538]; // [lng, lat] — Algiers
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
 * `[[west, south], [east, north]]`.
 *
 * We deliberately do NOT hand-roll a Region→zoom formula: maplibre-gl uses a
 * 512·2^zoom tile world (a naive `log2(360/latitudeDelta)` assumes 256·2^zoom
 * and renders a full zoom level too tight, clipping pins/routes). Instead we
 * hand maplibre the bounds and let `cameraForBounds`/`fitBounds` derive the
 * correct camera for the actual container size, tile size and Mercator.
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
  // Latest onPress, kept in a ref so the once-run init effect never freezes a
  // stale handler (the handler closes over component state).
  const onPressRef = useRef(props.onPress);
  onPressRef.current = props.onPress;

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
        style: resolveBaseStyle() as unknown as maplibregl.StyleSpecification,
        // Rough seed camera; the precise frame for `initial` is applied right
        // below via cameraForBounds so the first paint is already correct.
        center: initial ? [initial.longitude, initial.latitude] : DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        attributionControl: { compact: true },
      });
    } catch (e) {
      console.warn('[maps-web-stub] WebGL unavailable — showing fallback', e);
      setWebglFailed(true);
      return;
    }

    // Frame the initial region precisely (correct zoom for tile size, aspect
    // ratio and Mercator) before the first paint.
    if (initial) {
      const cam = m.cameraForBounds(regionToBounds(initial), {
        padding: CAMERA_PADDING,
        maxZoom: CAMERA_MAX_ZOOM,
      });
      if (cam) m.jumpTo(cam);
    }

    setMap(m);
    // Debug affordance: expose the instance on the container so browser probes
    // can inspect source/layer state without touching the bundle.
    (containerRef.current as unknown as { __maplibreMap?: maplibregl.Map }).__maplibreMap = m;

    // Keep the canvas sized to the container (tab switches / layout shifts).
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => m.resize());
      ro.observe(containerRef.current);
    }

    // Map tap → onPress({ coordinate }) — react-native-maps semantics.
    // Used by booking flows that let the rider place a pin directly on the map.
    const onMapClick = (e: maplibregl.MapMouseEvent) => {
      if (typeof onPressRef.current === 'function') {
        onPressRef.current({ nativeEvent: { coordinate: { latitude: e.lngLat.lat, longitude: e.lngLat.lng } } } as any);
      }
    };
    m.on('click', onMapClick);

    return () => {
      ro?.disconnect();
      m.off('click', onMapClick);
      m.remove();
      setMap(null);
    };
  }, []);

  // ── Follow the controlled `region` prop ────────────────────────────────
  // Depend on a value signature (not object identity) so re-renders that
  // recompute an identical region don't re-center or fight user panning.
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
      // Construction already framed this region — snap (effectively a no-op).
      firstCameraRef.current = false;
      map.fitBounds(bounds, { padding: CAMERA_PADDING, maxZoom: CAMERA_MAX_ZOOM, duration: 0 });
    } else {
      map.fitBounds(bounds, { padding: CAMERA_PADDING, maxZoom: CAMERA_MAX_ZOOM, duration: 600 });
    }
  }, [map, regionSig]);

  const contextValue = useMemo(() => ({ map }), [map]);

  // Flatten the RN style so absoluteFillObject (etc.) lands on the container
  // div, then guarantee it fills + clips regardless of what was passed.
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
  onPress?: (event?: unknown) => void;
  children?: React.ReactNode;
  [key: string]: any;
};

export function Marker(props: MarkerProps) {
  const { map } = useContext(MapContext);
  const { coordinate, pinColor } = props;
  const markerRef = useRef<maplibregl.Marker | null>(null);
  // Latest onPress in a ref — the marker effect re-runs on coordinate/color
  // changes but must always fire the CURRENT handler.
  const onPressRef = useRef(props.onPress);
  onPressRef.current = props.onPress;

  const lat = coordinate?.latitude;
  const lng = coordinate?.longitude;

  useEffect(() => {
    // Drop any previous marker so coordinate/color changes re-create it.
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    if (!map || lat === undefined || lng === undefined) return;

    markerRef.current = new maplibregl.Marker({ color: pinColor ?? '#0EA5E9' })
      .setLngLat([lng, lat])
      .addTo(map);

    // Marker tap → onPress (react-native-maps semantics; bubbles from the
    // marker's DOM element).
    const handlePress = () => {
      if (typeof onPressRef.current === 'function') {
        onPressRef.current({ nativeEvent: { coordinate: { latitude: lat, longitude: lng } } } as any);
      }
    };
    if (typeof handlePress === 'function') {
      const el = markerRef.current.getElement();
      el.style.cursor = 'pointer';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        handlePress();
      });
    }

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
    const color = strokeColor ?? '#0EA5E9';
    const width = strokeWidth ?? 5;

    const coords: [number, number][] = (coordinates ?? []).map((c) => [c.longitude, c.latitude]);

    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let bail: ReturnType<typeof setTimeout> | undefined;

    // Idempotent draw: drop any previous layer/source, then add fresh ones so
    // the LATEST coordinates always end up rendered. Safe across effect
    // re-runs, style reloads and map remounts.
    const apply = () => {
      if (cancelled || !map.isStyleLoaded()) return false;
      try {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
        const data: GeoJSON.Feature | GeoJSON.FeatureCollection =
          coords.length >= 2
            ? {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: coords },
              }
            : { type: 'FeatureCollection', features: [] };
        map.addSource(sourceId, { type: 'geojson', data });
        map.addLayer({
          id: layerId,
          type: 'line',
          source: sourceId,
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: { 'line-color': color, 'line-width': width, 'line-opacity': 0.9 },
        });
        return true;
      } catch {
        return false;
      }
    };

    const stopPolling = () => {
      if (poll) {
        clearInterval(poll);
        poll = undefined;
      }
      if (bail) {
        clearTimeout(bail);
        bail = undefined;
      }
    };

    const tryApply = () => {
      if (apply()) {
        stopPolling();
        return true;
      }
      return false;
    };

    if (!tryApply()) {
      // Style still loading. Wait for 'load' AND poll as a fallback: a re-run
      // that lands after 'load' already fired (or on a re-created map whose
      // style failed mid-flight) would otherwise never draw the line.
      map.once('load', () => {
        if (!cancelled) tryApply();
      });
      poll = setInterval(() => {
        if (!cancelled) tryApply();
      }, 300);
      bail = setTimeout(stopPolling, 15000);
    }

    return () => {
      cancelled = true;
      stopPolling();
      // When the parent MapView unmounts it calls map.remove(), which tears
      // down the style (_style becomes undefined) before this child cleanup
      // runs. getLayer() would then throw — guard it. Nothing to clean up in
      // that case anyway: map.remove() already disposed every layer/source.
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
