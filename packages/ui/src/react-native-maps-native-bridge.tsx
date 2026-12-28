/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Native-only MapView stub using react-native-webview + MapLibre GL JS.
 *
 * ADR-0020 Phase B — rendering unification for native platforms.
 *
 * On Android / iOS running Expo Go the real `react-native-maps` needs a Google
 * Maps API key baked into the native build.  Expo Go ships without one, so the
 * map frame renders but tiles never load.
 *
 * This module replaces `react-native-maps` on native platforms via Metro's
 * resolveRequest.  It renders a real interactive vector map using MapLibre GL JS
 * inside a WebView — OpenFreeMap tiles (no API key required).  Markers and
 * polylines are drawn inside the WebView HTML and stay in sync with React props
 * via the RN ↔ WebView message bridge.
 *
 * Web keeps the existing maplibre-gl-direct stub (react-native-maps-web-stub.tsx).
 */

import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { MapCameraHandle, MapCoordinate, MapEdgePadding, MapRegion } from './maps/types';
// Bundled locally so the phone WebView never depends on an external CDN to boot MapLibre.
import maplibreJs from './maplibre-gl.bundle.js';
import maplibreCss from './maplibre-gl.bundle.css';

// ---------------------------------------------------------------------------
// Shared types (mirror react-native-maps API surface)
// ---------------------------------------------------------------------------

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
// Constants
// ---------------------------------------------------------------------------

const OPENFREEMAP_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';

// No fabricated GPS fallback: when no region/GPS exists the map stays neutral
// until a real position arrives from the device or a trip/destination is set.
const NEUTRAL_CENTER: [number, number] = [0, 0];
const DEFAULT_ZOOM = 2;
const CAMERA_PADDING = 60;

// ---------------------------------------------------------------------------
// MapLibre GL JS HTML template (rendered inside the WebView)
// ---------------------------------------------------------------------------

function buildMapHTML(params: {
  center: [number, number];
  zoom: number;
  hasInitialCamera: boolean;
  showUserLocation: boolean;
  showLocationButton: boolean;
}): string {
  const { center, zoom, hasInitialCamera, showUserLocation, showLocationButton } = params;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
${maplibreCss}
</style>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body,#map{width:100%;height:100%;overflow:hidden}
.maplibregl-map{overflow:hidden;-webkit-tap-highlight-color:rgba(0,0,0,0)}
.maplibregl-canvas-container{position:absolute;width:100%;height:100%}
.maplibregl-canvas{position:absolute;width:100%;height:100%}
.maplibregl-marker{position:absolute;top:0;left:0;will-change:transform;opacity:1;transition:opacity .2s}
.maplibregl-marker svg{display:block}
.maplibregl-ctrl{margin:10px}
.maplibregl-ctrl-bottom-right{position:absolute;bottom:0;right:0}
.maplibregl-ctrl-attrib{background:rgba(255,255,255,.6);font-size:10px;line-height:14px;padding:0 5px;border-radius:4px 0 0 0}
.maplibregl-ctrl-attrib a{color:rgba(0,0,0,.75);text-decoration:none}
.loc-btn{position:absolute;right:12px;top:12px;width:44px;height:44px;background:#fff;border:none;border-radius:22px;box-shadow:0 2px 8px rgba(0,0,0,.25);font-size:22px;display:flex;align-items:center;justify-content:center;z-index:10;cursor:pointer}
.loc-btn:active{background:#f0f0f0}
a[href]{pointer-events:none;cursor:default;text-decoration:none}
.mk{position:absolute;transform:translate(-50%,-100%);cursor:pointer;z-index:5;transition:opacity .15s}
.mk-pin{width:30px;height:40px}
.mk-label{position:absolute;bottom:-18px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11px;font-weight:600;color:#333;background:rgba(255,255,255,.9);padding:1px 6px;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
</style>
<script>
${maplibreJs}
</script>
</head>
<body>
<div id="map"></div>
<div id="needGps" style="display:${hasInitialCamera ? 'none' : 'flex'};position:absolute;inset:0;align-items:center;justify-content:center;background:#eef1f4;color:#5b6670;font:600 13px sans-serif;z-index:8;pointer-events:none">Waiting for GPS location</div>
${showLocationButton ? '<button class="loc-btn" id="locBtn" title="My Location">\u{1F4CD}</button>' : ''}
<script>
var map=null;
var markers=[];
var userDot=null;
var userAcc=null;
var suppressMove=false;
var mapLoaded=false;
var fallbackStyleUsed=false;

// Raster fallback used when the OpenFreeMap vector style cannot be reached
// (blocked/slow tile host): plain OSM tiles keep streets rendering.
var FALLBACK_RASTER_STYLE={
  version:8,
  sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},
  layers:[{id:'osm',type:'raster',source:'osm'}]
};

function sendMsg(t,d){try{window.ReactNativeWebView.postMessage(JSON.stringify({type:t,data:d||{}}))}catch(e){}}

function makePin(color){
  return '<svg class="mk-pin" viewBox="0 0 30 40"><path d="M15 0C6.7 0 0 6.7 0 15c0 10 15 25 15 25s15-15 15-25C30 6.7 23.3 0 15 0z" fill="'+color+'"/><circle cx="15" cy="14" r="6" fill="#fff" fill-opacity=".85"/></svg>';
}

function hideGpsGate(){
  var g=document.getElementById('needGps');
  if(g){g.style.display='none';}
}

function initMap(cfg){
  try{
    map=new maplibregl.Map({
      container:'map',
      style:'${OPENFREEMAP_LIGHT}',
      center:cfg.center,
      zoom:cfg.zoom,
      attributionControl:{compact:true}
    });
  }catch(e){
    sendMsg('onMapError',{stage:'create',message:String((e&&e.message)||e)});
    return;
  }

  // If the vector style never loads (tile host unreachable), swap in the
  // raster OSM style so the map still renders streets instead of a blank frame.
  setTimeout(function(){
    if(mapLoaded||fallbackStyleUsed||!map)return;
    fallbackStyleUsed=true;
    try{
      map.setStyle(FALLBACK_RASTER_STYLE);
    }catch(e){
      sendMsg('onMapError',{stage:'fallback-style',message:String((e&&e.message)||e)});
    }
  },9000);

  map.on('click',function(e){
    sendMsg('onPress',{latitude:e.lngLat.lat,longitude:e.lngLat.lng});
  });

  map.on('contextmenu',function(e){
    sendMsg('onLongPress',{latitude:e.lngLat.lat,longitude:e.lngLat.lng});
  });

  map.on('moveend',function(){
    if(!suppressMove){
      var c=map.getCenter();
      var z=map.getZoom();
      var b=map.getBounds();
      sendMsg('onRegionChange',{
        latitude:c.lat,longitude:c.lng,
        latitudeDelta:b.getNorth()-b.getSouth(),
        longitudeDelta:b.getEast()-b.getWest()
      });
    }
  });

  map.on('load',function(){
    if(mapLoaded)return;
    mapLoaded=true;
    if(${hasInitialCamera}){hideGpsGate();}
    setTimeout(function(){ sendMsg('onMapLoaded',{}); },100);
  });

  if(${showUserLocation} && navigator.geolocation){
    navigator.geolocation.watchPosition(function(pos){
      hideGpsGate();
      sendMsg('onUserLocation',{latitude:pos.coords.latitude,longitude:pos.coords.longitude});
    },function(){},{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
  }

  var locBtn=document.getElementById('locBtn');
  if(locBtn){
    locBtn.addEventListener('click',function(){
      if(userDot){map.flyTo({center:userDot.getLngLat(),zoom:15,duration:600});}
    });
  }
}

function setMarkers(list){
  if(!map)return;
  markers.forEach(function(m){m.remove()});
  markers=[];
  list.forEach(function(mk){
    var el=document.createElement('div');
    el.className='mk';
    el.innerHTML=makePin(mk.color||'#0EA5E9');
    // Sanitize title to prevent XSS via innerHTML — strip HTML entities
    var safeTitle = (mk.title||'').replace(/[<>&"']/g, function(c){return {'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]});
    if(safeTitle){el.innerHTML+='<span class="mk-label">'+safeTitle+'</span>';}
    el.addEventListener('click',function(e){
      e.stopPropagation();
      sendMsg('onMarkerPress',{id:mk.id||null,latitude:mk.lat,longitude:mk.lng});
    });
    var m=new maplibregl.Marker({element:el,draggable:!!mk.draggable}).setLngLat([mk.lng,mk.lat]).addTo(map);
    if(mk.draggable){
      m.on('dragend',function(){
        var ll=m.getLngLat();
        sendMsg('onMarkerDragEnd',{id:mk.id||null,latitude:ll.lat,longitude:ll.lng});
      });
    }
    markers.push(m);
  });
}

var polylineCount=0;
function setPolylines(list){
  if(!map)return;
  // Remove stale layers/sources from previous render (when list shrinks)
  for(var j=list.length;j<polylineCount;j++){
    var oldSid='pl-s-'+j;var oldLid='pl-l-'+j;
    try{if(map.getLayer(oldLid))map.removeLayer(oldLid);if(map.getSource(oldSid))map.removeSource(oldSid);}catch(e){console.error('[MapBridge] cleanup err',e);}
  }
  polylineCount=list.length;
  list.forEach(function(pl,i){
    var sid='pl-s-'+i;var lid='pl-l-'+i;
    try{
    if(map.getLayer(lid))map.removeLayer(lid);
    if(map.getSource(sid))map.removeSource(sid);
    var coords=(pl.points||[]).map(function(p){return[p.lng,p.lat]});
    if(coords.length>=2){
      map.addSource(sid,{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}}});
      map.addLayer({id:lid,type:'line',source:sid,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':pl.color||'#0EA5E9','line-width':pl.width||5,'line-opacity':0.9}});
      console.log('[MapBridge]   added layer '+lid+' with '+coords.length+' coords');
    } else {
      console.log('[MapBridge]   SKIP pl['+i+'] coords.length='+coords.length+'<2');
    }
    }catch(e){console.error('[MapBridge] addLayer err pl['+i+']',e);}
  });
}

function setUserDot(coords){
  if(!coords)return;
  if(!userDot){
    var el=document.createElement('div');
    el.style.cssText='width:18px;height:18px;background:#4285F4;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,.3)';
    userDot=new maplibregl.Marker({element:el}).setLngLat([coords.longitude,coords.latitude]).addTo(map);
  }else{
    userDot.setLngLat([coords.longitude,coords.latitude]);
  }
}

window.__rnMapUpdate=function(json){
  try{
    var msg=JSON.parse(json);
    if(msg.type==='update'){
      var d=msg.data;
      if(d.region&&map){
        suppressMove=true;
        map.fitBounds([[d.region.lng-d.region.lngDelta/2,d.region.lat-d.region.latDelta/2],[d.region.lng+d.region.lngDelta/2,d.region.lat+d.region.latDelta/2]],{padding:${CAMERA_PADDING},maxZoom:17,duration:400});
        setTimeout(function(){suppressMove=false},500);
      }
      if(d.userLocation!==undefined){setUserDot(d.userLocation);}
      if(d.region&&map){hideGpsGate();}
      if(d.markers){console.log('[MapBridge] setMarkers count='+d.markers.length);setMarkers(d.markers);}
      if(d.polylines){
        console.log('[MapBridge] setPolylines count='+d.polylines.length+' mapReady='+(map!==null));
        d.polylines.forEach(function(pl,i){console.log('[MapBridge]   pl['+i+'] pts='+((pl.points||[]).length)+' color='+(pl.color||'?'));});
        setPolylines(d.polylines);
        console.log('[MapBridge]   layers after: source0='+(map.getSource('pl-s-0')!==undefined)+' layer0='+(map.getLayer('pl-l-0')!==undefined));
      }
    }
  }catch(err){console.error('[MapBridge] parse error',err)}
};

window.__rnMapCmd=function(json){
  try{
    var msg=JSON.parse(json);
    if(!map)return;
    hideGpsGate();
    var d=msg.data||{};
    if(msg.type==='animateToRegion'){
      var r=d.region;
      if(!r)return;
      map.fitBounds([
        [r.longitude-r.longitudeDelta/2,r.latitude-r.latitudeDelta/2],
        [r.longitude+r.longitudeDelta/2,r.latitude+r.latitudeDelta/2]
      ],{padding:${CAMERA_PADDING},maxZoom:17,duration:600});
    }else if(msg.type==='animateCamera'){
      var c=d.camera||{};
      var opts={duration:(d.options&&d.options.duration)||500};
      if(c.center){opts.center=[c.center.longitude,c.center.latitude];}
      if(c.zoom!==undefined){opts.zoom=c.zoom;}
      map.easeTo(opts);
    }else if(msg.type==='fitToCoordinates'){
      var pts=(d.coordinates||[]).map(function(p){return[p.longitude,p.latitude]});
      if(pts.length>=2){
        var lngs=pts.map(function(p){return p[0]});
        var lats=pts.map(function(p){return p[1]});
        map.fitBounds([
          [Math.min.apply(null,lngs),Math.min.apply(null,lats)],
          [Math.max.apply(null,lngs),Math.max.apply(null,lats)]
        ],{padding:(d.options&&d.options.edgePadding)||${CAMERA_PADDING},maxZoom:17,duration:600});
      }
    }
  }catch(err){console.error('[MapBridge] command error',err)}
};

function bootMap(){
  if(window.maplibregl){
    initMap({center:${JSON.stringify(center)},zoom:${zoom}});
    return;
  }
  sendMsg('onMapError',{stage:'cdn',message:'Bundled MapLibre failed to initialize'});
}
bootMap();
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Native MapView — WebView + MapLibre GL JS
// ---------------------------------------------------------------------------

type MapViewProps = {
  children?: React.ReactNode;
  style?: any;
  region?: Region;
  initialRegion?: Region;
  provider?: string;
  showsUserLocation?: boolean;
  showsMyLocationButton?: boolean;
  onPress?: (event?: any) => void;
  onLongPress?: (event?: any) => void;
  onMarkerPress?: (event?: any) => void;
  onRegionChange?: (region: Region) => void;
  onRegionChangeComplete?: (region: Region) => void;
  [key: string]: any;
};

/** Geodesic ring approximating a circle of `radius` metres. */
function circleRing(center: LatLng, radius: number, segments = 64): LatLng[] {
  const earthR = 6371000;
  const latRad = (center.latitude * Math.PI) / 180;
  const ring: LatLng[] = [];
  for (let i = 0; i <= segments; i++) {
    const bearing = (i / segments) * 2 * Math.PI;
    const dLat = (radius * Math.cos(bearing)) / earthR;
    const dLng = (radius * Math.sin(bearing)) / (earthR * Math.cos(latRad));
    ring.push({
      latitude: center.latitude + (dLat * 180) / Math.PI,
      longitude: center.longitude + (dLng * 180) / Math.PI,
    });
  }
  return ring;
}

export const MapView = React.forwardRef<MapCameraHandle, MapViewProps>(function MapView(props, ref) {
  const {
    children,
    style,
    region,
    initialRegion,
    showsUserLocation = false,
    showsMyLocationButton = false,
  } = props;

  const webViewRef = useRef<any>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const regionChangeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  // Remount the WebView a bounded number of times when the map page fails to
  // boot (CDN unreachable, render process gone) instead of leaving a blank frame.
  const [reloadKey, setReloadKey] = useState(0);
  const reloadCountRef = useRef(0);
  const [mapUnavailable, setMapUnavailable] = useState(false);

  // Imperative camera commands queued until the WebView map reports ready.
  const pendingCommandsRef = useRef<Array<{ type: string; data: unknown }>>([]);
  const lastCameraRef = useRef<{ center: LatLng; zoom: number } | null>(null);
  const markerHandlersRef = useRef<Record<string, ((event?: any) => void) | undefined>>({});
  const markerDragHandlersRef = useRef<Record<string, ((event?: any) => void) | undefined>>({});

  const sendCommand = useCallback(
    (type: string, data: unknown) => {
      if (!mapReady || !webViewRef.current) {
        pendingCommandsRef.current.push({ type, data });
        return;
      }
      webViewRef.current.injectJavaScript(
        `window.__rnMapCmd(${JSON.stringify(JSON.stringify({ type, data }))});true;`,
      );
    },
    [mapReady],
  );

  useImperativeHandle(
    ref,
    () => ({
      animateToRegion: (target: MapRegion, durationMs?: number) =>
        sendCommand('animateToRegion', { region: target, durationMs }),
      animateCamera: (
        camera: { center?: MapCoordinate; zoom?: number },
        options?: { duration?: number },
      ) => sendCommand('animateCamera', { camera, options }),
      fitToCoordinates: (
        coordinates: MapCoordinate[],
        options?: { edgePadding?: MapEdgePadding; animated?: boolean },
      ) => sendCommand('fitToCoordinates', { coordinates, options }),
      getCamera: () => lastCameraRef.current,
    }),
    [sendCommand],
  );

  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    const pending = pendingCommandsRef.current;
    pendingCommandsRef.current = [];
    for (const cmd of pending) {
      webViewRef.current.injectJavaScript(
        `window.__rnMapCmd(${JSON.stringify(JSON.stringify(cmd))});true;`,
      );
    }
  }, [mapReady]);

  // Resolve initial camera
  const init = initialRegion ?? region;
  const hasInitialCamera = !!init;
  const center: [number, number] = init
    ? [init.longitude, init.latitude]
    : NEUTRAL_CENTER;
  const zoom = init
    ? Math.min(20, Math.max(1, Math.log2(360 / init.latitudeDelta)))
    : DEFAULT_ZOOM;

  // ── Collect markers & polylines from children ──────────────────────────
  const { markers, polylines, handlers, dragHandlers } = useMemo(() => {
    const mkrs: Array<{
      id?: string;
      lat: number;
      lng: number;
      color: string;
      title?: string;
      draggable?: boolean;
    }> = [];
    const pls: Array<{
      points: Array<{ lat: number; lng: number }>;
      color: string;
      width: number;
    }> = [];
    const handlerMap: Record<string, ((event?: any) => void) | undefined> = {};
    const dragHandlerMap: Record<string, ((event?: any) => void) | undefined> = {};

    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) return;
      const cp = child.props as any;

      // Marker child
      if (cp.coordinate?.latitude !== undefined) {
        const id = cp.identifier ?? cp.id ?? `${cp.coordinate.latitude},${cp.coordinate.longitude}`;
        mkrs.push({
          id,
          lat: cp.coordinate.latitude,
          lng: cp.coordinate.longitude,
          color: cp.pinColor ?? '#0EA5E9',
          title: cp.title ?? undefined,
          draggable: !!cp.draggable,
        });
        handlerMap[id] = cp.onPress ?? cp.event;
        dragHandlerMap[id] = cp.onDragEnd;
      }

      // Polyline child
      if (cp.coordinates && Array.isArray(cp.coordinates) && cp.coordinates.length >= 2) {
        pls.push({
          // The WebView side reads p.lng / p.lat, so normalize here (markers
          // already cross the bridge as {lat, lng}).
          points: cp.coordinates.map((c: LatLng) => ({ lat: c.latitude, lng: c.longitude })),
          color: cp.strokeColor ?? '#0EA5E9',
          width: cp.strokeWidth ?? 5,
        });
      }

      // Circle child → sampled ring polyline (native bridge has no fill layer)
      if (cp.center?.latitude !== undefined && typeof cp.radius === 'number') {
        pls.push({
          points: circleRing(cp.center, cp.radius).map((c: LatLng) => ({ lat: c.latitude, lng: c.longitude })),
          color: cp.strokeColor ?? '#FB2576',
          width: cp.strokeWidth ?? 2,
        });
      }
    });

    return {
      markers: mkrs,
      polylines: pls,
      handlers: handlerMap,
      dragHandlers: dragHandlerMap,
    };
  }, [children]);

  // Marker taps/drags are delivered over the bridge by marker id; keep the
  // latest React handlers reachable from the message callback.
  markerHandlersRef.current = handlers;
  markerDragHandlersRef.current = dragHandlers;

  // ── Map boot failure (CDN unreachable / render process gone) ───────────
  const handleMapFailure = useCallback((reason: string) => {
    console.warn(`[MapBridge] map load failed (${reason}); attempts=${reloadCountRef.current}`);
    if (reloadCountRef.current < 2) {
      reloadCountRef.current += 1;
      setMapReady(false);
      setReloadKey((k) => k + 1);
    } else {
      setMapUnavailable(true);
    }
  }, []);

  // ── Message handler (WebView → RN) ────────────────────────────────────
  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      const p = propsRef.current;

      switch (msg.type) {
        case 'onPress':
          p.onPress?.({
            nativeEvent: { coordinate: msg.data },
          });
          break;

        case 'onLongPress':
          p.onLongPress?.({
            nativeEvent: { coordinate: msg.data },
          });
          break;

        case 'onMarkerPress': {
          const handler = markerHandlersRef.current[msg.data?.id];
          handler?.({ nativeEvent: msg.data });
          p.onMarkerPress?.({ nativeEvent: msg.data });
          break;
        }

        case 'onMarkerDragEnd': {
          const handler = markerDragHandlersRef.current[msg.data?.id];
          handler?.({ nativeEvent: msg.data });
          break;
        }

        case 'onRegionChange': {
          // Track the last settled camera for the imperative getCamera().
          lastCameraRef.current = {
            center: { latitude: msg.data.latitude, longitude: msg.data.longitude },
            zoom: Math.log2(360 / Math.max(msg.data.latitudeDelta, 0.0001)),
          };
          // Debounce: batch rapid-fire moveend events
          if (regionChangeTimer.current) clearTimeout(regionChangeTimer.current);
          regionChangeTimer.current = setTimeout(() => {
            p.onRegionChange?.(msg.data);
            p.onRegionChangeComplete?.(msg.data);
          }, 100);
          break;
        }

        case 'onUserLocation':
          setUserLocation(msg.data);
          break;

        case 'onMapLoaded':
          reloadCountRef.current = 0;
          setMapUnavailable(false);
          setMapReady(true);
          break;

        case 'onMapError':
          handleMapFailure(`webview:${msg.data?.stage ?? 'unknown'}`);
          break;
      }
    } catch {
      /* ignore malformed messages */
    }
  }, [handleMapFailure]);

  // ── Send config updates (RN → WebView) ────────────────────────────────
  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;

    const payload = {
      type: 'update',
      data: {
        region: region
          ? {
              lat: region.latitude,
              lng: region.longitude,
              latDelta: region.latitudeDelta,
              lngDelta: region.longitudeDelta,
            }
          : null,
        markers,
        polylines,
        userLocation:
          showsUserLocation && userLocation ? userLocation : undefined,
      },
    };

    webViewRef.current.injectJavaScript(
      `window.__rnMapUpdate(${JSON.stringify(JSON.stringify(payload))});true;`,
    );
  }, [mapReady, region, markers, polylines, showsUserLocation, userLocation]);

  // ── Render ─────────────────────────────────────────────────────────────
  const html = useMemo(
    () =>
      buildMapHTML({
        center,
        zoom,
        hasInitialCamera,
        showUserLocation: showsUserLocation,
        showLocationButton: showsMyLocationButton,
      }),
    // Only rebuild HTML on mount — subsequent updates go via the bridge
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }, style]}>
      <WebView
        key={reloadKey}
        ref={webViewRef}
        // MapLibre is bundled in the HTML; no external script/CDN is needed to boot.
        source={{ html, baseUrl: 'https://tiles.openfreemap.org/' }}
        style={StyleSheet.absoluteFill}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={() => false}
        onError={() => handleMapFailure('webview-onError')}
        onHttpError={() => handleMapFailure('webview-onHttpError')}
        onRenderProcessGone={() => handleMapFailure('webview-renderProcessGone')}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess
        androidLayerType="hardware"
        mixedContentMode="always"
        cacheEnabled
        originWhitelist={['*']}
        mediaPlaybackRequiresUserAction={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
      />
      {mapUnavailable ? (
        <View style={styles.unavailable} pointerEvents="none">
          <Text style={styles.unavailableText}>Map unavailable — check your connection</Text>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  unavailable: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef1f4',
  },
  unavailableText: {
    color: '#5b6670',
    fontSize: 13,
    fontWeight: '600',
  },
});

// ---------------------------------------------------------------------------
// Marker — data carrier on native (props collected by MapView above)
// ---------------------------------------------------------------------------

type MarkerProps = {
  coordinate?: LatLng;
  title?: string;
  description?: string;
  pinColor?: string;
  identifier?: string;
  onPress?: (event?: any) => void;
  event?: (event?: any) => void;
  children?: React.ReactNode;
  [key: string]: any;
};

export function Marker(_props: MarkerProps) {
  // On native, Marker is a pure data carrier.
  // MapView reads props via React.Children traversal.
  return null;
}

// ---------------------------------------------------------------------------
// Polyline — data carrier on native
// ---------------------------------------------------------------------------

type PolylineProps = {
  coordinates?: LatLng[];
  strokeColor?: string;
  strokeWidth?: number;
  [key: string]: any;
};

export function Polyline(_props: PolylineProps) {
  return null;
}

// ---------------------------------------------------------------------------
// Callout — no-op on native
// ---------------------------------------------------------------------------

export function Callout(_props: { children?: React.ReactNode; [key: string]: any }) {
  return null;
}

export default MapView;
