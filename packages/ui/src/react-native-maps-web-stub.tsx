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
  useImperativeHandle,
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
// "Dark" for dark mode. Both are MapLibre-native vector styles with
// labels, road casing and zoom-independent crispness.
// ---------------------------------------------------------------------------

const OPENFREEMAP_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OPENFREEMAP_DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';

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
  /** Bubbles a marker tap to the MapView's onMarkerPress (RN maps semantics). */
  onMarkerPress?: (event: unknown) => void;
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
  showsCompass?: boolean;
  showsZoomControls?: boolean;
  onPress?: (event: { nativeEvent: { coordinate: LatLng } }) => void;
  onLongPress?: (event: { nativeEvent: { coordinate: LatLng } }) => void;
  onMarkerPress?: (event: unknown) => void;
  onMapReady?: () => void;
  onRegionChange?: (region: Region) => void;
  onRegionChangeComplete?: (region: Region) => void;
  [key: string]: any;
};

/** Current visible area of a maplibre map as a react-native-maps Region. */
function regionFromMap(map: maplibregl.Map): Region {
  const bounds = map.getBounds();
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  return {
    latitude: (ne.lat + sw.lat) / 2,
    longitude: (ne.lng + sw.lng) / 2,
    latitudeDelta: Math.abs(ne.lat - sw.lat),
    longitudeDelta: Math.abs(ne.lng - sw.lng),
  };
}

/** Imperative API exposed through the MapView ref (react-native-maps shape). */
export interface MapViewHandle {
  animateToRegion: (region: Region, durationMs?: number) => void;
  animateCamera: (camera: { center?: LatLng; zoom?: number }, options?: { duration?: number }) => void;
  fitToCoordinates: (
    coordinates: LatLng[],
    options?: { edgePadding?: { top: number; right: number; bottom: number; left: number }; animated?: boolean },
  ) => void;
  getCamera: () => { center: LatLng; zoom: number } | null;
}

export const MapView = React.forwardRef(function MapView(
  props: MapViewProps,
  ref: React.ForwardedRef<MapViewHandle>,
) {
  const { children, style, region, initialRegion, showsUserLocation } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Latest handlers in refs: the once-run init effect must never freeze a
  // stale closure over component state.
  const onPressRef = useRef(props.onPress);
  const onLongPressRef = useRef(props.onLongPress);
  const onMarkerPressRef = useRef(props.onMarkerPress);
  const onMapReadyRef = useRef(props.onMapReady);
  const onRegionChangeRef = useRef(props.onRegionChange);
  const onRegionChangeCompleteRef = useRef(props.onRegionChangeComplete);
  onPressRef.current = props.onPress;
  onLongPressRef.current = props.onLongPress;
  onMarkerPressRef.current = props.onMarkerPress;
  onMapReadyRef.current = props.onMapReady;
  onRegionChangeRef.current = props.onRegionChange;
  onRegionChangeCompleteRef.current = props.onRegionChangeComplete;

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

    // Compass + zoom controls (react-native-maps' showsCompass / our
    // showsZoomControls extension). Placed top-right, below any app header.
    if (props.showsCompass || props.showsZoomControls) {
      m.addControl(
        new maplibregl.NavigationControl({
          showCompass: props.showsCompass !== false,
          showZoom: props.showsZoomControls !== false,
          visualizePitch: false,
        }),
        'top-right',
      );
    }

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
    // Right-click / two-finger tap → onLongPress (the closest web equivalent).
    const onMapLongPress = (e: maplibregl.MapMouseEvent | maplibregl.MapTouchEvent) => {
      onLongPressRef.current?.({
        nativeEvent: { coordinate: { latitude: e.lngLat.lat, longitude: e.lngLat.lng } },
      });
    };
    // Pan/zoom → onRegionChange (during) and onRegionChangeComplete (settled).
    const onMapMove = () => onRegionChangeRef.current?.(regionFromMap(m));
    const onMapMoveEnd = () => onRegionChangeCompleteRef.current?.(regionFromMap(m));
    const onMapLoad = () => onMapReadyRef.current?.();

    m.on('click', onMapClick);
    m.on('contextmenu', onMapLongPress as any);
    m.on('move', onMapMove);
    m.on('moveend', onMapMoveEnd);
    m.on('load', onMapLoad);
    if (m.loaded()) onMapLoad();

    return () => {
      ro?.disconnect();
      m.off('click', onMapClick);
      m.off('contextmenu', onMapLongPress as any);
      m.off('move', onMapMove);
      m.off('moveend', onMapMoveEnd);
      m.off('load', onMapLoad);
      m.remove();
      setMap(null);
    };
  }, []);

  // ── showsUserLocation: blue dot following the browser's geolocation ────
  useEffect(() => {
    if (!map || !showsUserLocation || typeof navigator === 'undefined' || !navigator.geolocation) return;

    const el = document.createElement('div');
    el.style.cssText =
      'width:16px;height:16px;border-radius:50%;background:#2563EB;border:2px solid #fff;box-shadow:0 0 0 4px rgba(37,99,235,.25)';

    let dot: maplibregl.Marker | null = null;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const lngLat: [number, number] = [position.coords.longitude, position.coords.latitude];
        if (!dot) {
          dot = new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map);
        } else {
          dot.setLngLat(lngLat);
        }
      },
      // Permission denied / unavailable: no dot, no crash.
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
      dot?.remove();
    };
  }, [map, showsUserLocation]);

  // ── Imperative API on the ref (react-native-maps shape) ────────────────
  useImperativeHandle(
    ref,
    () => ({
      animateToRegion: (target: Region, durationMs = 600) => {
        map?.fitBounds(regionToBounds(target), {
          padding: CAMERA_PADDING,
          maxZoom: CAMERA_MAX_ZOOM,
          duration: durationMs,
        });
      },
      animateCamera: (camera, options) => {
        map?.easeTo({
          ...(camera.center
            ? { center: [camera.center.longitude, camera.center.latitude] as [number, number] }
            : {}),
          ...(camera.zoom !== undefined ? { zoom: camera.zoom } : {}),
          duration: options?.duration ?? 500,
        });
      },
      fitToCoordinates: (coordinates, options) => {
        if (!map || coordinates.length === 0) return;
        const lngs = coordinates.map((c) => c.longitude);
        const lats = coordinates.map((c) => c.latitude);
        map.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          {
            padding: options?.edgePadding ?? CAMERA_PADDING,
            maxZoom: CAMERA_MAX_ZOOM,
            duration: options?.animated === false ? 0 : 600,
          },
        );
      },
      getCamera: () => {
        if (!map) return null;
        const center = map.getCenter();
        return { center: { latitude: center.lat, longitude: center.lng }, zoom: map.getZoom() };
      },
    }),
    [map],
  );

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

  const contextValue = useMemo(
    () => ({ map, onMarkerPress: (event: unknown) => onMarkerPressRef.current?.(event) }),
    [map],
  );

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

  const locateMe = () => {
    if (!map || typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        map.flyTo({
          center: [position.coords.longitude, position.coords.latitude],
          zoom: Math.max(map.getZoom(), 15),
          duration: 800,
        });
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 },
    );
  };

  return (
    <div style={containerStyle}>
      <div ref={containerRef} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {props.showsMyLocationButton ? (
        <button
          type="button"
          aria-label="My location"
          title="My location"
          onClick={locateMe}
          style={{
            position: 'absolute',
            right: 16,
            bottom: 16,
            zIndex: 5,
            width: 44,
            height: 44,
            borderRadius: 22,
            border: '1px solid rgba(23,18,28,0.12)',
            background: '#fff',
            boxShadow: '0 3px 10px rgba(0,0,0,0.18)',
            fontSize: 20,
            cursor: 'pointer',
          }}
        >
          ◎
        </button>
      ) : null}
      <MapContext.Provider value={contextValue}>{children}</MapContext.Provider>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Marker
// ---------------------------------------------------------------------------

type MarkerProps = {
  coordinate?: LatLng;
  title?: string;
  description?: string;
  pinColor?: string;
  identifier?: string;
  draggable?: boolean;
  rotation?: number;
  onPress?: (event?: unknown) => void;
  onDragEnd?: (event?: unknown) => void;
  children?: React.ReactNode;
  [key: string]: any;
};

export function Marker(props: MarkerProps) {
  const { map, onMarkerPress } = useContext(MapContext);
  const { coordinate, pinColor, title, description, identifier, draggable, rotation } = props;
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  // Latest handlers in refs — the marker effect re-runs on coordinate/color
  // changes but must always fire the CURRENT handler.
  const onPressRef = useRef(props.onPress);
  onPressRef.current = props.onPress;
  const onDragEndRef = useRef(props.onDragEnd);
  onDragEndRef.current = props.onDragEnd;

  const lat = coordinate?.latitude;
  const lng = coordinate?.longitude;

  useEffect(() => {
    // Drop any previous marker so coordinate/color changes re-create it.
    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }
    popupRef.current?.remove();
    popupRef.current = null;
    if (!map || lat === undefined || lng === undefined) return;

    markerRef.current = new maplibregl.Marker({
      color: pinColor ?? '#0EA5E9',
      draggable: draggable ?? false,
    })
      .setLngLat([lng, lat])
      .addTo(map);

    const el = markerRef.current.getElement();
    // Stable hook for tests / automation.
    if (identifier) el.dataset.rnmMarker = identifier;

    if (draggable) {
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current?.getLngLat();
        if (!pos) return;
        onDragEndRef.current?.({
          nativeEvent: {
            coordinate: { latitude: pos.lat, longitude: pos.lng },
            id: identifier,
          },
        });
      });
    }

    if (typeof rotation === 'number') markerRef.current.setRotation(rotation);

    // Marker tap → onPress (react-native-maps semantics; bubbles from the
    // marker's DOM element) and the MapView-level onMarkerPress.
    const handlePress = () => {
      const event = { nativeEvent: { coordinate: { latitude: lat, longitude: lng }, id: identifier } };
      if (typeof onPressRef.current === 'function') onPressRef.current(event as any);
      onMarkerPress?.(event);
      // Native shows a callout for title/description; mirror it with a popup.
      if (title || description) {
        popupRef.current?.remove();
        const content = document.createElement('div');
        content.style.cssText = 'font:12px/1.4 system-ui,sans-serif;color:#17121C;max-width:220px';
        if (title) {
          const strong = document.createElement('strong');
          strong.textContent = title;
          content.appendChild(strong);
        }
        if (description) {
          const span = document.createElement('div');
          span.textContent = description;
          span.style.opacity = '0.75';
          content.appendChild(span);
        }
        popupRef.current = new maplibregl.Popup({ offset: 28, closeButton: false })
          .setLngLat([lng, lat])
          .setDOMContent(content)
          .addTo(map);
      }
    };
    el.style.cursor = 'pointer';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      handlePress();
    });

    return () => {
      popupRef.current?.remove();
      popupRef.current = null;
      markerRef.current?.remove();
      markerRef.current = null;
    };
  }, [map, lat, lng, pinColor, title, description, identifier, draggable, rotation]);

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
// Circle
// ---------------------------------------------------------------------------

type CircleProps = {
  center?: LatLng;
  radius?: number;
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  [key: string]: any;
};

let circleCounter = 0;

/** Geodesic ring approximating a circle of `radius` metres. */
function circleRing(center: LatLng, radius: number, segments = 64): [number, number][] {
  const earthR = 6371000;
  const latRad = (center.latitude * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const bearing = (i / segments) * 2 * Math.PI;
    const dLat = (radius * Math.cos(bearing)) / earthR;
    const dLng = (radius * Math.sin(bearing)) / (earthR * Math.cos(latRad));
    ring.push([
      center.longitude + (dLng * 180) / Math.PI,
      center.latitude + (dLat * 180) / Math.PI,
    ]);
  }
  return ring;
}

export function Circle(props: CircleProps) {
  const { map } = useContext(MapContext);
  const { center, radius = 200, strokeColor, fillColor, strokeWidth } = props;
  const idRef = useRef(`rnm-circle-${++circleCounter}`);
  const lat = center?.latitude;
  const lng = center?.longitude;

  useEffect(() => {
    if (!map || lat === undefined || lng === undefined) return;
    const sourceId = `${idRef.current}-source`;
    const fillId = `${idRef.current}-fill`;
    const lineId = `${idRef.current}-line`;

    let cancelled = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let bail: ReturnType<typeof setTimeout> | undefined;

    const apply = () => {
      if (cancelled || !map.isStyleLoaded()) return false;
      try {
        for (const id of [lineId, fillId]) if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
        map.addSource(sourceId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Polygon', coordinates: [circleRing({ latitude: lat, longitude: lng }, radius)] },
          },
        });
        map.addLayer({
          id: fillId,
          type: 'fill',
          source: sourceId,
          paint: { 'fill-color': fillColor ?? '#FB2576', 'fill-opacity': 0.12 },
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: sourceId,
          paint: { 'line-color': strokeColor ?? '#FB2576', 'line-width': strokeWidth ?? 2, 'line-opacity': 0.85 },
        });
        return true;
      } catch {
        return false;
      }
    };

    const stop = () => {
      if (poll) { clearInterval(poll); poll = undefined; }
      if (bail) { clearTimeout(bail); bail = undefined; }
    };
    const tryApply = () => {
      if (apply()) { stop(); return true; }
      return false;
    };
    if (!tryApply()) {
      map.once('load', () => { if (!cancelled) tryApply(); });
      poll = setInterval(() => { if (!cancelled) tryApply(); }, 300);
      bail = setTimeout(stop, 15000);
    }

    return () => {
      cancelled = true;
      stop();
      try {
        for (const id of [lineId, fillId]) if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        /* map already destroyed */
      }
    };
  }, [map, lat, lng, radius, strokeColor, fillColor, strokeWidth]);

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
