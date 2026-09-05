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
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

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
const OPENFREEMAP_DARK = 'https://tiles.openfreemap.org/styles/dark';

const DEFAULT_CENTER: [number, number] = [3.0588, 36.7538]; // [lng, lat] Algiers
const DEFAULT_ZOOM = 12;
const CAMERA_PADDING = 60;

// ---------------------------------------------------------------------------
// Context (Marker / Polyline use it on web; native MapView collects children)
// ---------------------------------------------------------------------------

interface MapContextValue {
  map: any;
}
const MapContext = createContext<MapContextValue>({ map: null });

// ---------------------------------------------------------------------------
// MapLibre GL JS HTML template (rendered inside the WebView)
// ---------------------------------------------------------------------------

function buildMapHTML(params: {
  center: [number, number];
  zoom: number;
  showUserLocation: boolean;
  showLocationButton: boolean;
}): string {
  const { center, zoom, showUserLocation, showLocationButton } = params;

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.5.0/dist/maplibre-gl.css" integrity="sha384-MinO0mNliZ3vwppuPOUnGa+iq619pfMhLVUXfC4LHwSCvF9H+6P/KO4Q7qBOYV5V" crossorigin="anonymous">
<script src="https://unpkg.com/maplibre-gl@4.5.0/dist/maplibre-gl.js" integrity="sha384-VAUQoNQSIRJQgxN5+SFjefCzUAXrKVRJuBtHVvssDjBVDW43OqELuDB2JZDNfx6Z" crossorigin="anonymous"></script>
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body,#map{width:100%;height:100%;overflow:hidden}
.loc-btn{position:absolute;right:12px;top:12px;width:44px;height:44px;background:#fff;border:none;border-radius:22px;box-shadow:0 2px 8px rgba(0,0,0,.25);font-size:22px;display:flex;align-items:center;justify-content:center;z-index:10;cursor:pointer}
.loc-btn:active{background:#f0f0f0}
a[href]{pointer-events:none;cursor:default;text-decoration:none}
.mk{position:absolute;transform:translate(-50%,-100%);cursor:pointer;z-index:5;transition:opacity .15s}
.mk-pin{width:30px;height:40px}
.mk-label{position:absolute;bottom:-18px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11px;font-weight:600;color:#333;background:rgba(255,255,255,.9);padding:1px 6px;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.15)}
</style>
</head>
<body>
<div id="map"></div>
${showLocationButton ? '<button class="loc-btn" id="locBtn" title="My Location">\u{1F4CD}</button>' : ''}
<script>
var map=null;
var markers=[];
var userDot=null;
var userAcc=null;
var suppressMove=false;

function sendMsg(t,d){try{window.ReactNativeWebView.postMessage(JSON.stringify({type:t,data:d||{}}))}catch(e){}}

function makePin(color){
  return '<svg class="mk-pin" viewBox="0 0 30 40"><path d="M15 0C6.7 0 0 6.7 0 15c0 10 15 25 15 25s15-15 15-25C30 6.7 23.3 0 15 0z" fill="'+color+'"/><circle cx="15" cy="14" r="6" fill="#fff" fill-opacity=".85"/></svg>';
}

function initMap(cfg){
  map=new maplibregl.Map({
    container:'map',
    style:'${OPENFREEMAP_LIGHT}',
    center:cfg.center,
    zoom:cfg.zoom,
    attributionControl:{compact:true}
  });

  map.on('click',function(e){
    sendMsg('onPress',{latitude:e.lngLat.lat,longitude:e.lngLat.lng});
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

  map.on('load',function(){ setTimeout(function(){ sendMsg('onMapLoaded',{}); },100); });

  if(${showUserLocation} && navigator.geolocation){
    navigator.geolocation.watchPosition(function(pos){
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
    var m=new maplibregl.Marker({element:el}).setLngLat([mk.lng,mk.lat]).addTo(map);
    markers.push(m);
  });
}

var polylineCount=0;
function setPolylines(list){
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

initMap({center:${JSON.stringify(center)},zoom:${zoom}});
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
  onRegionChange?: (region: Region) => void;
  onRegionChangeComplete?: (region: Region) => void;
  [key: string]: any;
};

export function MapView(props: MapViewProps) {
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

  // Resolve initial camera
  const init = initialRegion ?? region;
  const center: [number, number] = init
    ? [init.longitude, init.latitude]
    : DEFAULT_CENTER;
  const zoom = init
    ? Math.min(20, Math.max(1, Math.log2(360 / init.latitudeDelta)))
    : DEFAULT_ZOOM;

  // ── Collect markers & polylines from children ──────────────────────────
  const { markers, polylines } = useMemo(() => {
    const mkrs: Array<{
      id?: string;
      lat: number;
      lng: number;
      color: string;
      title?: string;
    }> = [];
    const pls: Array<{
      points: LatLng[];
      color: string;
      width: number;
    }> = [];

    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) return;
      const cp = child.props as any;

      // Marker child
      if (cp.coordinate?.latitude !== undefined) {
        mkrs.push({
          id: cp.identifier ?? cp.id ?? undefined,
          lat: cp.coordinate.latitude,
          lng: cp.coordinate.longitude,
          color: cp.pinColor ?? '#0EA5E9',
          title: cp.title ?? undefined,
        });
      }

      // Polyline child
      if (cp.coordinates && Array.isArray(cp.coordinates) && cp.coordinates.length >= 2) {
        pls.push({
          points: cp.coordinates,
          color: cp.strokeColor ?? '#0EA5E9',
          width: cp.strokeWidth ?? 5,
        });
      }
    });

    return { markers: mkrs, polylines: pls };
  }, [children]);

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

        case 'onRegionChange': {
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
          setMapReady(true);
          break;
      }
    } catch {
      /* ignore malformed messages */
    }
  }, []);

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
        ref={webViewRef}
        source={{ html }}
        style={StyleSheet.absoluteFill}
        onMessage={handleMessage}
        onShouldStartLoadWithRequest={() => false}
        javaScriptEnabled
        domStorageEnabled
        allowFileAccess
        originWhitelist={['*']}
        mediaPlaybackRequiresUserAction={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
      />
    </View>
  );
}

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
