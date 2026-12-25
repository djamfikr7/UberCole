/**
 * (tabs)/trip-tracking.tsx — Live trip tracking (templates R6 + R3).
 *
 * Renders the rider's active trip through its lifecycle:
 *   searching → driver en route → driver arrived → in progress → completed
 *
 * Data backbone: polls GET /trips/:id every few seconds and maps the backend
 * trip onto the zustand store (status + assigned driver). The drivable route is
 * drawn on the live map. Terminal states (completed / cancelled / no driver)
 * show a summary card and hand back to home.
 *
 * Live driver position + push status updates are a realtime enhancement; the
 * polling backbone works with the current REST backend and drives every state.
 */

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Linking,
  Platform,
  Share,
} from 'react-native';
import MapView, { PROVIDER_DEFAULT, Marker, Polyline } from 'react-native-maps';
import type { LatLng, Region } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, formatCurrency, getLocale } from '@ubercole/shared';
import { MapControls } from '@ubercole/ui/maps/controls';
import { io, type Socket } from 'socket.io-client';
import * as Location from 'expo-location';
import { useTripStore } from '../../store/trip-store';
import type { TripDriver, TripStatus } from '../../store/trip-store';
import { apiRequest, getValidAccessToken } from '../../lib/api-client';
import { decodePolylineToLatLngs } from '../../lib/polyline';

// ---------------------------------------------------------------------------
// Backend shapes (GET /trips/:id)
// ---------------------------------------------------------------------------

interface BackendVehicle {
  make: string;
  model: string;
  color: string;
  plateNumber: string;
  type?: string;
}

interface BackendDriver {
  id: string;
  ratingAvg: number;
  currentLat: number | null;
  currentLng: number | null;
  user: { fullName: string; phone: string | null; avatarUrl: string | null } | null;
  activeVehicle: BackendVehicle | null;
}

interface BackendTripStop {
  id: string;
  sequence: number;
  lat: number;
  lng: number;
  address: string;
  arrivedAt?: string | null;
}

interface BackendTrip {
  id: string;
  status: string;
  driver: BackendDriver | null;
  startPin?: string | null;
  stops?: BackendTripStop[];
}

/** Map a backend TripStatus onto the store's TripStatus. */
function mapStatus(s: string): TripStatus {
  switch (s) {
    case 'REQUESTED':
    case 'MATCHING':
    case 'SCHEDULED':
      return 'searching';
    case 'MATCHED':
      return 'driver_matched';
    case 'DRIVER_ARRIVING':
      return 'driver_arriving';
    case 'ARRIVED':
      return 'arrived';
    case 'IN_PROGRESS':
      return 'in_progress';
    case 'COMPLETED':
      return 'completed';
    case 'NO_DRIVER_FOUND':
      return 'no_driver_found';
    case 'CANCELLED_BY_RIDER':
    case 'CANCELLED_BY_DRIVER':
    case 'CANCELLED_BY_SYSTEM':
      return 'cancelled';
    default:
      return 'searching';
  }
}

/** Lifecycle rank — used to prevent delayed socket events regressing status. */
const STATUS_ORDER: Record<TripStatus, number> = {
  idle: 0,
  estimating: 0,
  searching: 1,
  driver_matched: 2,
  driver_arriving: 3,
  arrived: 4,
  in_progress: 5,
  completed: 6,
  no_driver_found: 6,
  cancelled: 6,
};

function mapDriver(d: BackendDriver): TripDriver {
  return {
    id: d.id,
    fullName: d.user?.fullName ?? '',
    rating: d.ratingAvg ?? 5,
    ...(d.user?.phone ? { phone: d.user.phone } : {}),
    vehicle: {
      make: d.activeVehicle?.make ?? '',
      model: d.activeVehicle?.model ?? '',
      color: d.activeVehicle?.color ?? '',
      licensePlate: d.activeVehicle?.plateNumber ?? '',
      ...(d.activeVehicle?.type ? { type: d.activeVehicle.type } : {}),
    },
    // Include driver's live location from backend (updated by Socket.IO broadcasts)
    ...(d.currentLat != null && d.currentLng != null
      ? { location: { latitude: d.currentLat, longitude: d.currentLng } }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const POLL_MS = 3000;
const DRIVER_ETA_BASE_SEC = 300; // simulated driver ETA while heading to pickup
const DEFAULT_TRIP_DURATION_SEC = 600;

function fmtMoney(n: number | undefined | null): string {
  const num = Number(n ?? 0);
  if (isNaN(num)) return '—';
  return formatCurrency(num, getLocale());
}

function fmtMin(sec: number): string {
  return `${Math.max(1, Math.round(sec / 60))} min`;
}

function fmtMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Region that frames an entire route (all decoded points). */
function regionForCoords(coords: LatLng[]): Region {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const c of coords) {
    if (c.latitude < minLat) minLat = c.latitude;
    if (c.latitude > maxLat) maxLat = c.latitude;
    if (c.longitude < minLng) minLng = c.longitude;
    if (c.longitude > maxLng) maxLng = c.longitude;
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.5, 0.02),
    longitudeDelta: Math.max((maxLng - minLng) * 1.5, 0.02),
  };
}

function regionForPoints(a: LatLng, b: LatLng | null): Region {
  if (!b) {
    return { latitude: a.latitude, longitude: a.longitude, latitudeDelta: 0.03, longitudeDelta: 0.03 };
  }
  return {
    latitude: (a.latitude + b.latitude) / 2,
    longitude: (a.longitude + b.longitude) / 2,
    latitudeDelta: Math.max(Math.abs(a.latitude - b.latitude) * 1.6, 0.02),
    longitudeDelta: Math.max(Math.abs(a.longitude - b.longitude) * 1.6, 0.02),
  };
}

/** Approximate a circle on the ground as a closed polyline ring. */
function circleAround(lat: number, lng: number, radiusMeters: number, segments = 48): LatLng[] {
  const earthR = 6371000;
  const latRad = (lat * Math.PI) / 180;
  const points: LatLng[] = [];
  for (let i = 0; i <= segments; i++) {
    const bearing = (i / segments) * 2 * Math.PI;
    const dLat = (radiusMeters * Math.cos(bearing)) / earthR;
    const dLng = (radiusMeters * Math.sin(bearing)) / (earthR * Math.cos(latRad));
    points.push({
      latitude: lat + (dLat * 180) / Math.PI,
      longitude: lng + (dLng * 180) / Math.PI,
    });
  }
  return points;
}

/** Haversine distance in meters between two WGS84 points. */
function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Interpolates the driver marker from its previous position to the newest GPS
 * fix so the car/bike glides toward the pickup (or along the ride) instead of
 * teleporting on each 3-second update.
 */
function useSmoothPoint(target: LatLng | null, durationMs = 2500): LatLng | null {
  const [display, setDisplay] = useState<LatLng | null>(target);
  const displayRef = useRef<LatLng | null>(target);
  useEffect(() => {
    if (!target) {
      displayRef.current = null;
      setDisplay(null);
      return;
    }
    const from = displayRef.current;
    if (!from) {
      displayRef.current = target;
      setDisplay(target);
      return;
    }
    if (from.latitude === target.latitude && from.longitude === target.longitude) return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const p = Math.min(1, (Date.now() - startedAt) / durationMs);
      const eased = 1 - (1 - p) * (1 - p);
      const next: LatLng = {
        latitude: from.latitude + (target.latitude - from.latitude) * eased,
        longitude: from.longitude + (target.longitude - from.longitude) * eased,
      };
      const value = p >= 1 ? target : next;
      displayRef.current = value;
      setDisplay(value);
      if (p >= 1) clearInterval(timer);
    }, 66);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.latitude, target?.longitude, durationMs]);
  return display;
}

/** Counts elapsed seconds while `active`; resets each time it becomes active. */
function useElapsedSeconds(active: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!active) return;
    setElapsed(0);
    const iv = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(iv);
  }, [active]);
  return elapsed;
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function TripTrackingScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const currentTrip = useTripStore((s) => s.currentTrip);
  const setTrip = useTripStore((s) => s.setTrip);
  const clearTrip = useTripStore((s) => s.clearTrip);
  const resetTripState = useTripStore((s) => s.resetTripState);

  const tripId = currentTrip?.tripId ?? null;
  const status: TripStatus = currentTrip?.status ?? 'idle';

  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [startPin, setStartPin] = useState<string | null>(null);
  const [tripStops, setTripStops] = useState<BackendTripStop[]>([]);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resetting, setResetting] = useState(false);

  // Imperative map handle: recenter on the driver / pickup and zoom.
  const mapRef = useRef<MapView>(null);

  // Latest driver position received over Socket.IO (with heading). Polling
  // merges this in so a REST response can never push the marker backwards or
  // wipe its heading.
  const liveDriverRef = useRef<{ at: number; location: NonNullable<TripDriver['location']> } | null>(null);

  // Set when we intentionally navigate away (finishTrip / goSummary). Prevents
  // the bounce-home effect below from racing the target navigation: clearTrip()
  // nulls currentTrip, which would otherwise fire `router.replace(home)` and
  // override the summary/cancel destination.
  const leavingRef = useRef(false);

  // Bounce home when there's no active trip.
  useEffect(() => {
    if (!currentTrip && !leavingRef.current) router.replace('/(tabs)/home');
  }, [currentTrip, router]);

  // --- Drivable route polyline (pickup → stops → dropoff) ---
  const pickup = currentTrip?.pickup ?? null;
  const dropoff = currentTrip?.dropoff ?? null;
  const stopsSig = tripStops.map((s) => s.id).join('|');
  useEffect(() => {
    let cancelled = false;
    if (!pickup || !dropoff) {
      setRouteCoords([]);
      return;
    }
    const stopCoords = [...tripStops]
      .sort((a, b) => a.sequence - b.sequence)
      .map((s) => ({ latitude: s.lat, longitude: s.lng }));
    const straightLine: LatLng[] = [
      { latitude: pickup.latitude, longitude: pickup.longitude },
      ...stopCoords,
      { latitude: dropoff.latitude, longitude: dropoff.longitude },
    ];
    apiRequest<{ geometry?: string; distanceMeters?: number }>('/maps/route', {
      method: 'POST',
      body: {
        fromLat: pickup.latitude,
        fromLon: pickup.longitude,
        toLat: dropoff.latitude,
        toLon: dropoff.longitude,
        ...(stopCoords.length > 0
          ? { via: stopCoords.map((c) => ({ lat: c.latitude, lon: c.longitude })) }
          : {}),
      },
    })
      .then((res) => {
        if (res.ok && res.data.geometry) {
          const decoded = decodePolylineToLatLngs(res.data.geometry);
          setRouteCoords(decoded.length >= 2 ? decoded : straightLine);
        } else {
          setRouteCoords(straightLine);
        }
      })
      .catch(() => {
        if (!cancelled) setRouteCoords(straightLine);
      });
    return () => {
      cancelled = true;
    };
  }, [pickup, dropoff, stopsSig]);

  // --- Poll backend for live status + assigned driver ---
  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiRequest<{ trip: BackendTrip }>(`/trips/${tripId}`);
        if (cancelled || !res.ok || !res.data.trip) {
          return;
        }
        const bt = res.data.trip;
        const pin = bt.startPin ?? null;
        setStartPin((prev) => (prev === pin ? prev : pin));
        const stops = [...(bt.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
        setTripStops((prev) => (JSON.stringify(prev) === JSON.stringify(stops) ? prev : stops));
        const existing = useTripStore.getState().currentTrip;
        if (!existing || existing.tripId !== bt.id) return;
        const nextStatus = mapStatus(bt.status);
        const nextDriver = bt.driver ? mapDriver(bt.driver) : null;
        if (nextDriver) {
          const live = liveDriverRef.current;
          if (live && Date.now() - live.at < 12000) {
            nextDriver.location = live.location;
          }
        }
        const driverChanged = JSON.stringify(nextDriver) !== JSON.stringify(existing.driver ?? null);
        if (nextStatus !== existing.status || driverChanged) {
          // Clear a stale driver when the backend reports none; never invent one.
          const { driver: _stale, ...withoutDriver } = existing;
          setTrip(nextDriver ? { ...withoutDriver, status: nextStatus, driver: nextDriver } : { ...withoutDriver, status: nextStatus });
        }
      } catch {
        // Offline / transient network error — the next poll retries.
      }
    };
    void poll();
    const iv = setInterval(() => {
      void poll();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(iv);
    };
  }, [tripId, setTrip]);

  // --- Socket.IO: real-time driver location + status updates ---
  // Supplements polling with sub-second location updates and instant status
  // transitions (no 3s polling lag for match/arrive/complete events).
  const socketRef = useRef<Socket | null>(null);
  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;

    const socketUrl = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:3002';
    const socket: Socket = io(socketUrl, {
      transports: ['websocket'],
      // Refresh the JWT on every (re)connect — static tokens expire after 15 min.
      auth: (cb) => {
        void getValidAccessToken().then((t) => cb({ token: t }));
      },
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('trip:join', tripId);
    });
    socket.on('connect_error', () => {
      /* socket.io reconnects automatically; polling remains the backbone */
    });
    socket.on('reconnect', () => {
      socket.emit('trip:join', tripId);
    });

    // If already connected (rare race), join immediately
    if (socket.connected) {
      socket.emit('trip:join', tripId);
    }

    // Listen for driver location updates (broadcast from backend to trip room)
    socket.on('driver:location', (data: { lat: number; lng: number; heading?: number; driverId?: string }) => {
      if (typeof data?.lat !== 'number' || typeof data?.lng !== 'number') return;
      const existing = useTripStore.getState().currentTrip;
      if (!existing || existing.tripId !== tripId) return;
      const location: NonNullable<TripDriver['location']> = {
        latitude: data.lat,
        longitude: data.lng,
        ...(typeof data.heading === 'number' && Number.isFinite(data.heading)
          ? { heading: data.heading }
          : {}),
      };
      liveDriverRef.current = { at: Date.now(), location };
      if (existing.driver) {
        const prevLoc = existing.driver.location;
        if (
          prevLoc &&
          prevLoc.latitude === location.latitude &&
          prevLoc.longitude === location.longitude &&
          prevLoc.heading === location.heading
        ) {
          return;
        }
        setTrip({
          ...existing,
          driver: {
            ...existing.driver,
            location,
          },
        });
      }
      // Without a matched driver record, do not fabricate a placeholder driver;
      // the polling / match:found path supplies real driver details. The
      // recorded live fix is attached once the driver record arrives.
    });

    // Listen for instant status transitions (backend emits to trip room)
    socket.on('trip:status', (data: { tripId: string; status: string; stopArrived?: string }) => {
      if (data.tripId !== tripId) return;
      // Driver marked arrival at an intermediate stop — flag it instantly.
      if (data.stopArrived) {
        const arrivedId = data.stopArrived;
        setTripStops((prev) =>
          prev.map((s) => (s.id === arrivedId && !s.arrivedAt ? { ...s, arrivedAt: new Date().toISOString() } : s)),
        );
      }
      const existing = useTripStore.getState().currentTrip;
      if (!existing) return;
      const nextStatus = mapStatus(data.status);
      if (nextStatus !== existing.status) {
        setTrip({ ...existing, status: nextStatus });
      }
    });

    // Match found — backend emits this when the matching worker assigns a driver
    socket.on('match:found', async (data: { tripId: string; driverId: string }) => {
      if (data.tripId !== tripId) return;
      try {
        // Refresh trip from server to get full driver details and real status.
        const res = await apiRequest<{ trip: BackendTrip }>(`/trips/${tripId}`);
        if (cancelled || !res.ok || !res.data.trip) return;
        const bt = res.data.trip;
        const pin = bt.startPin ?? null;
        setStartPin((prev) => (prev === pin ? prev : pin));
        const stops = [...(bt.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
        setTripStops((prev) => (JSON.stringify(prev) === JSON.stringify(stops) ? prev : stops));
        const existing = useTripStore.getState().currentTrip;
        if (existing && existing.tripId === tripId) {
          const nextStatus = mapStatus(bt.status);
          // Never regress a later status (e.g. arrived/in_progress) with a
          // delayed match:found event.
          if (STATUS_ORDER[nextStatus] < STATUS_ORDER[existing.status]) return;
          const nextDriver = bt.driver ? mapDriver(bt.driver) : null;
          const live = liveDriverRef.current;
          if (nextDriver && live && Date.now() - live.at < 12000) {
            nextDriver.location = live.location;
          }
          setTrip({
            ...existing,
            status: nextStatus,
            ...(nextDriver ? { driver: nextDriver } : {}),
          });
        }
      } catch {
        /* polling remains the backbone — retry on the next poll */
      }
    });

    return () => {
      cancelled = true;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, [tripId, setTrip]);

  // --- Per-state timers ---
  const isEnRoute = status === 'driver_matched' || status === 'driver_arriving';
  const isArrived = status === 'arrived';
  const isInProgress = status === 'in_progress';
  const enRouteElapsed = useElapsedSeconds(isEnRoute);
  const arrivedElapsed = useElapsedSeconds(isArrived);
  const inProgressElapsed = useElapsedSeconds(isInProgress);

  // ── Traffic-aware driver → pickup ETA ─────────────────────────────────
  // The straight-line estimate is only a fallback: when the driver has a
  // live position, ask the routing engine for the real duration and refresh
  // it only after 200 m of movement or 15 s.
  const [driverLegEtaSec, setDriverLegEtaSec] = useState<number | null>(null);
  // Driver → pickup path preview (same routed fetch as the ETA).
  const [driverLegPath, setDriverLegPath] = useState<LatLng[]>([]);
  const driverLoc = currentTrip?.driver?.location;
  const etaFetchRef = useRef<{ at: number; lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!isEnRoute || !driverLoc || !pickup) {
      setDriverLegEtaSec(null);
      setDriverLegPath([]);
      return;
    }
    const last = etaFetchRef.current;
    const moved = last
      ? haversineMeters(last.lat, last.lng, driverLoc.latitude, driverLoc.longitude)
      : Infinity;
    if (last && Date.now() - last.at < 15000 && moved < 200) return;
    etaFetchRef.current = {
      at: Date.now(),
      lat: driverLoc.latitude,
      lng: driverLoc.longitude,
    };
    let cancelled = false;
    apiRequest<{ durationSeconds?: number; geometry?: string }>('/maps/route', {
      method: 'POST',
      body: {
        fromLat: driverLoc.latitude,
        fromLon: driverLoc.longitude,
        toLat: pickup.latitude,
        toLon: pickup.longitude,
      },
    })
      .then((res) => {
        if (cancelled) return;
        const duration = res.ok ? Number(res.data.durationSeconds) : NaN;
        if (Number.isFinite(duration) && duration > 0) {
          setDriverLegEtaSec(Math.round(duration));
        }
        // Live preview of the incoming driver's path on the rider map.
        const geometry = res.ok ? res.data.geometry : undefined;
        if (geometry) {
          const path = decodePolylineToLatLngs(geometry);
          if (path.length >= 2) setDriverLegPath(path);
        }
      })
      .catch(() => {
        /* keep the straight-line fallback */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEnRoute, driverLoc?.latitude, driverLoc?.longitude, pickup?.latitude, pickup?.longitude]);

  // ── Rider → driver live position (every 2 s while the trip is active) ──
  // The driver dashboard draws the rider's exact position on its map and it
  // must keep moving with the rider (pickup approach, arrival, ride).
  useEffect(() => {
    const active = isEnRoute || isArrived || isInProgress;
    if (!active) return;
    let cancelled = false;
    let sub: { remove: () => void } | null = null;
    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted =
          perm.status === 'granted' ||
          (await Location.requestForegroundPermissionsAsync()).status === 'granted';
        if (!granted || cancelled) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 2000, distanceInterval: 0 },
          (pos) => {
            socketRef.current?.emit('rider:location', {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              heading: pos.coords.heading ?? undefined,
            });
          },
        );
        if (cancelled) sub.remove();
      } catch {
        /* no GPS - the driver simply keeps the last known rider position */
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [isEnRoute, isArrived, isInProgress]);

  // --- Auto-navigate to trip-summary + rating on completion ---
  // After a brief delay (so the rider sees the completion banner), hand off to
  // the summary screen where the rating prompt lives (R-012 / R-013).
  useEffect(() => {
    if (status !== 'completed' || !tripId || leavingRef.current) return;
    const timer = setTimeout(() => {
      goSummary();
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, tripId]);

  // Driver marker glides between GPS fixes instead of teleporting.
  const rawDriverLocation = currentTrip?.driver?.location;
  const driverTargetPoint = rawDriverLocation
    ? { latitude: rawDriverLocation.latitude, longitude: rawDriverLocation.longitude }
    : null;
  const smoothDriverPoint = useSmoothPoint(driverTargetPoint, 2800);

  // Recenter on the live driver while en route, else the pickup pin.
  // The MapView is controlled by `mapRegion`, so imperative moves are snapped
  // back unless the region prop itself follows the override.
  const [cameraOverride, setCameraOverride] = useState<Region | null>(null);
  useEffect(() => {
    if (!cameraOverride) return;
    const timer = setTimeout(() => setCameraOverride(null), 8000);
    return () => clearTimeout(timer);
  }, [cameraOverride]);

  if (!currentTrip || !pickup) return null;

  const driver = currentTrip.driver ?? null;
  const fareTotal = Number(currentTrip.fareEstimate?.total ?? 0);
  const estimatedDuration =
    currentTrip.fareEstimate?.estimatedDuration && currentTrip.fareEstimate.estimatedDuration > 0
      ? currentTrip.fareEstimate.estimatedDuration
      : DEFAULT_TRIP_DURATION_SEC;

  // Driver ETA: real GPS-based estimate when the driver's live position is
  // known (socket/REST), ~25 km/h urban speed; otherwise the simulated
  // countdown fallback (2026-09-04).
  const driverEtaSec = (() => {
    // Routed ETA (traffic-aware) wins while the driver is en route.
    if (driverLegEtaSec !== null && driverLegEtaSec > 0) return driverLegEtaSec;
    const dl = driver?.location;
    if (dl && pickup) {
      const meters = haversineMeters(dl.latitude, dl.longitude, pickup.latitude, pickup.longitude);
      if (Number.isFinite(meters)) return Math.max(0, Math.round((meters / 1000 / 25) * 3600));
    }
    return Math.max(0, DRIVER_ETA_BASE_SEC - enRouteElapsed);
  })();
  const tripEtaSec = Math.max(0, estimatedDuration - inProgressElapsed);
  const tripProgress = Math.min(1, inProgressElapsed / estimatedDuration);

  const recenterMap = () => {
    const dl = driver?.location;
    const target = dl ?? { latitude: pickup.latitude, longitude: pickup.longitude };
    const region: Region = { ...target, latitudeDelta: 0.02, longitudeDelta: 0.02 };
    setCameraOverride(region);
    mapRef.current?.animateToRegion(region, 500);
  };

  const mapRegion =
    cameraOverride ??
    (isEnRoute && driver && (smoothDriverPoint ?? driver.location)
      ? regionForPoints(
          smoothDriverPoint ?? {
            latitude: driver.location!.latitude,
            longitude: driver.location!.longitude,
          },
          { latitude: pickup.latitude, longitude: pickup.longitude },
        )
      : routeCoords.length >= 2
        ? regionForCoords(routeCoords)
        : regionForPoints(
            { latitude: pickup.latitude, longitude: pickup.longitude },
            dropoff ? { latitude: dropoff.latitude, longitude: dropoff.longitude } : null,
          ));

  const handleCancel = async () => {
    if (!tripId || cancelling) return;
    setCancelling(true);
    try {
      const res = await apiRequest(`/trips/${tripId}/cancel`, {
        method: 'POST',
        body: { reason: 'Rider cancelled' },
      });
      if (res.ok) {
        leavingRef.current = true;
        clearTrip();
        router.replace('/(tabs)/home');
      } else {
        setNote(res.error ?? 'Trip cannot be cancelled at this stage');
        setConfirmingCancel(false);
      }
    } catch {
      setNote('Could not cancel trip. Check your connection and try again.');
      setConfirmingCancel(false);
    } finally {
      setCancelling(false);
    }
  };

  const handleCall = () => {
    // Driver phone comes from the store (populated from GET /trips/:id).
    const phone = driver?.phone;
    if (!phone) {
      setNote(t('driver.phoneUnavailable'));
      return;
    }
    void Linking.openURL(`tel:${phone}`).catch(() => setNote('Calling is unavailable on this device'));
  };

  // In-trip chat hub: messages + in-app calls + AI assist + SOS (P06).
  const openChat = () => {
    if (!tripId) return;
    router.push({ pathname: '/(tabs)/trip-chat', params: { tripId } });
  };

  const finishTrip = () => {
    leavingRef.current = true;
    clearTrip();
    router.replace('/(tabs)/home');
  };

  // Reset local cache + any lingering server-side active trip before a retry.
  const resetAndRetry = async () => {
    leavingRef.current = true;
    setResetting(true);
    await resetTripState();
    setResetting(false);
    router.replace('/(tabs)/request-ride');
  };

  // Completed → hand off to the post-trip summary (R-012). Capture the trip id
  // before clearing the store (the summary screen fetches the trip by id).
  const goSummary = () => {
    const id = tripId;
    leavingRef.current = true;
    clearTrip();
    if (id) {
      router.replace({ pathname: '/(tabs)/trip-summary', params: { id } });
    } else {
      router.replace('/(tabs)/home');
    }
  };

  const isTerminal = status === 'completed' || status === 'cancelled';

  return (
    <View className="flex-1 bg-surface-background">
      {/* --- Map --- */}
      <View className="flex-1">
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          region={mapRegion}
        >
          <Marker
            coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }}
            title="Pickup"
            pinColor="#FB2576"
          />
          {dropoff && (
            <Marker
              coordinate={{ latitude: dropoff.latitude, longitude: dropoff.longitude }}
              title="Destination"
              pinColor="#FF5A6E"
            />
          )}
          {routeCoords.length >= 2 && (
            <Polyline coordinates={routeCoords} strokeColor="#FB2576" strokeWidth={5} />
          )}
          {/* Driver live location marker (real-time via Socket.IO) */}
          {driver?.location && (() => {
            const point = smoothDriverPoint ?? {
              latitude: driver.location.latitude,
              longitude: driver.location.longitude,
            };
            const heading = driver.location.heading ?? 0;
            const isBike = driver.vehicle.type === 'BIKE';
            return (
              <Marker
                coordinate={point}
                title={driver.fullName}
                description="Your driver"
                anchor={{ x: 0.5, y: 0.5 }}
                flat
                rotation={heading}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: '#0E9F7B',
                    borderWidth: 3,
                    borderColor: '#FFFFFF',
                    alignItems: 'center',
                    justifyContent: 'center',
                    elevation: 4,
                  }}
                >
                  <View style={{ transform: [{ rotate: `${-heading}deg` }] }}>
                    <Ionicons name={isBike ? 'bicycle' : 'car-sport'} size={20} color="#FFFFFF" />
                  </View>
                </View>
              </Marker>
            );
          })()}
          {/* Live preview of the incoming driver's path to the pickup */}
          {isEnRoute && driverLegPath.length >= 2 && (
            <Polyline coordinates={driverLegPath} strokeColor="#0E9F7B" strokeWidth={4} />
          )}
          {status === 'searching' && (
            <>
              <Polyline
                coordinates={circleAround(pickup.latitude, pickup.longitude, 160)}
                strokeColor="#FF5A6E"
                strokeWidth={2}
              />
              <Polyline
                coordinates={circleAround(pickup.latitude, pickup.longitude, 320)}
                strokeColor="#FF5A6E"
                strokeWidth={2}
              />
            </>
          )}
        </MapView>

        {/* Map tools: recenter on the driver / pickup + zoom. */}
        <MapControls mapRef={mapRef} onLocate={recenterMap} bottom={16} inset={16} />

        {/* --- Floating status header --- */}
        {!isTerminal && (
          <View className="absolute top-12 left-0 right-0 px-lg">
            <StatusHeader
              status={status}
              driverEtaSec={driverEtaSec}
              arrivedElapsed={arrivedElapsed}
              tripEtaSec={tripEtaSec}
              tripProgress={tripProgress}
              scheduledFor={currentTrip?.scheduledFor ?? null}
            />
          </View>
        )}
      </View>

      {/* --- Bottom sheet --- */}
      <View className="bg-surface-card rounded-t-2xl border-t border-border shadow-lg px-lg pt-md pb-xl">
        <View className="items-center mb-md">
          <View className="w-10 h-1 rounded-full bg-border" />
        </View>

        {(isEnRoute || isArrived) && startPin != null && (
          <View className="bg-surface-background rounded-xl border-2 border-brand-primary p-md mb-md items-center">
            <Text className="text-caption text-text-tertiary">Pickup PIN — give it to your driver</Text>
            <Text
              selectable
              className="text-heading1 text-brand-primary mt-xs"
              style={{ fontFamily: 'monospace', letterSpacing: 10 }}
            >
              {startPin.split('').join(' ')}
            </Text>
            <TouchableOpacity
              className="mt-sm rounded-full bg-brand-primary px-lg py-sm"
              onPress={() => void Share.share({ message: `UberCole pickup PIN: ${startPin}` })}
              activeOpacity={0.8}
            >
              <Text className="text-bodySmall font-semibold" style={{ color: '#190610' }}>
                Share PIN
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {status === 'searching' && (
          <SearchingSheet
            confirmingCancel={confirmingCancel}
            cancelling={cancelling}
            onAskCancel={() => setConfirmingCancel(true)}
            onKeepWaiting={() => setConfirmingCancel(false)}
            onConfirmCancel={() => void handleCancel()}
            scheduledFor={currentTrip?.scheduledFor ?? null}
          />
        )}

        {isEnRoute && (
          <DriverSheet
            driver={driver}
            etaLabel={`${t('driver.arrivingIn')} ~${fmtMin(driverEtaSec)}`}
            note={note}
            onCall={handleCall}
            onMessage={openChat}
            confirmingCancel={confirmingCancel}
            cancelling={cancelling}
            onAskCancel={() => setConfirmingCancel(true)}
            onKeepWaiting={() => setConfirmingCancel(false)}
            onConfirmCancel={() => void handleCancel()}
          />
        )}

        {isArrived && (
          <DriverSheet
            driver={driver}
            etaLabel={`Waiting ${fmtMMSS(arrivedElapsed)}`}
            note={note}
            onCall={handleCall}
            onMessage={openChat}
            arrived
          />
        )}

        {isInProgress && (
          <InProgressSheet
            driver={driver}
            pickupAddress={pickup.address ?? 'Pickup'}
            destinationAddress={dropoff?.address ?? 'Destination'}
            stops={tripStops}
            fareTotal={fareTotal}
            etaSec={tripEtaSec}
            progress={tripProgress}
            note={note}
            onCall={handleCall}
            onMessage={openChat}
          />
        )}

        {status === 'completed' && (
          <TerminalSheet
            icon="checkmark-circle"
            iconColor="#0E9F7B"
            title={t('trip.completed')}
            subtitle={dropoff?.address ?? t('trip.arrived')}
            fareTotal={fareTotal}
            actionLabel="View summary"
            onAction={goSummary}
          />
        )}

        {status === 'cancelled' && (
          <TerminalSheet
            icon="close-circle"
            iconColor="#FF5A6E"
            title="Trip cancelled"
            subtitle="No charge was made. Request a new ride whenever you're ready."
            fareTotal={null}
            actionLabel={t('trip.backHome')}
            onAction={finishTrip}
          />
        )}

        {status === 'no_driver_found' && (
          <TerminalSheet
            icon="search"
            iconColor="#FFB020"
            title={t('error.NO_DRIVER_FOUND')}
            subtitle={t('driver.noDriversNearby')}
            fareTotal={null}
            actionLabel={resetting ? 'Réinitialisation…' : 'Réinitialiser et réessayer'}
            onAction={resetting ? () => {} : resetAndRetry}
            secondaryLabel={t('trip.backHome')}
            onSecondary={finishTrip}
          />
        )}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Floating status header (over the map)
// ---------------------------------------------------------------------------

interface StatusHeaderProps {
  status: TripStatus;
  driverEtaSec: number;
  arrivedElapsed: number;
  tripEtaSec: number;
  tripProgress: number;
  scheduledFor?: string | null;
}

function StatusHeader({ status, driverEtaSec, arrivedElapsed, tripEtaSec, tripProgress, scheduledFor }: StatusHeaderProps) {
  const { t } = useI18n();
  // Scheduled ride awaiting its matching window: show the pickup time, not a
  // "finding drivers" spinner (audit D2 — the ride won't match for hours).
  if (status === 'searching' && scheduledFor != null) {
    return (
      <View className="bg-surface-card rounded-full px-lg py-md flex-row items-center justify-center shadow-map border border-border">
        <Ionicons name="time-outline" size={18} color="#FB2576" style={{ marginRight: 8 }} />
        <Text className="text-button text-text-primary">Scheduled · {formatScheduled(scheduledFor)}</Text>
      </View>
    );
  }
  if (status === 'searching') {
    return (
      <View className="bg-surface-card rounded-full px-lg py-md flex-row items-center justify-center shadow-map border border-border">
        <ActivityIndicator color="#FB2576" style={{ marginRight: 8 }} />
        <Text className="text-button text-text-primary">{t('driver.finding')}</Text>
      </View>
    );
  }

  if (status === 'driver_matched' || status === 'driver_arriving') {
    return (
      <View className="bg-surface-card rounded-full px-lg py-md flex-row items-center justify-center shadow-map border border-border">
        <Ionicons name="car" size={18} color="#FB2576" style={{ marginRight: 8 }} />
        <Text className="text-button text-text-primary">{t('driver.enRoute')} · {fmtMin(driverEtaSec)}</Text>
      </View>
    );
  }

  if (status === 'arrived') {
    return (
      <View className="bg-brand-primary rounded-full px-lg py-md flex-row items-center justify-center shadow-map">
        <Ionicons name="flag" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
        <Text className="text-button text-text-inverse">{t('driver.arrivedShort')} · {fmtMMSS(arrivedElapsed)}</Text>
      </View>
    );
  }

  if (status === 'in_progress') {
    return (
      <View className="bg-surface-dark-card rounded-xl px-lg py-md shadow-map">
        <View className="flex-row items-center justify-between">
          <Text className="text-button text-white">{t('trip.eta')} {fmtMin(tripEtaSec)}</Text>
          <View className="flex-row items-center">
            <Ionicons name="shield-checkmark" size={16} color="#0E9F7B" style={{ marginRight: 4 }} />
            <Text className="text-caption text-brand-secondary">{t('safety.active')}</Text>
          </View>
        </View>
        <View className="h-1.5 rounded-full bg-surface-dark-elevated mt-sm overflow-hidden">
          <View
            className="h-full rounded-full bg-brand-primary"
            style={{ width: `${Math.round(tripProgress * 100)}%` }}
          />
        </View>
      </View>
    );
  }

  return null;
}

// ---------------------------------------------------------------------------
// Searching sheet
// ---------------------------------------------------------------------------

interface CancelControlsProps {
  confirmingCancel: boolean;
  cancelling: boolean;
  onAskCancel: () => void;
  onKeepWaiting: () => void;
  onConfirmCancel: () => void;
}

function CancelControls({ confirmingCancel, cancelling, onAskCancel, onKeepWaiting, onConfirmCancel }: CancelControlsProps) {
  const { t } = useI18n();
  if (!confirmingCancel) {
    return (
      <TouchableOpacity
        className="rounded-md py-md items-center border border-border bg-surface-background"
        onPress={onAskCancel}
        activeOpacity={0.8}
      >
        <Text className="text-button text-brand-danger">Cancel request</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View>
      <Text className="text-bodySmall text-text-secondary text-center mb-md">
        Cancel this ride request?
      </Text>
      <View className="flex-row gap-md">
        <TouchableOpacity
          className="flex-1 rounded-md py-md items-center border border-border bg-surface-background"
          onPress={onKeepWaiting}
          activeOpacity={0.8}
        >
          <Text className="text-button text-text-primary">{t('driver.keepWaiting')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-1 rounded-md py-md items-center bg-brand-danger"
          onPress={onConfirmCancel}
          disabled={cancelling}
          activeOpacity={0.85}
        >
          {cancelling ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-button text-text-inverse">{t('common.confirm')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

type SearchingSheetProps = CancelControlsProps & {
  /** ISO pickup time for scheduled rides — shows a clock badge when present. */
  scheduledFor?: string | null;
};

function formatScheduled(scheduledFor: string): string {
  const at = new Date(scheduledFor);
  if (!Number.isFinite(at.getTime())) return scheduledFor;
  return at.toLocaleString();
}

function SearchingSheet({ scheduledFor, ...props }: SearchingSheetProps) {
  const { t } = useI18n();
  return (
    <View>
      <Text className="text-heading3 text-text-primary mb-sm">{t('driver.contacting')}</Text>
      <Text className="text-bodySmall text-text-secondary mb-lg">
        {t('driver.matching')}
      </Text>
      {scheduledFor && (
        <View className="flex-row items-center bg-brand-primary/10 rounded-lg px-md py-sm mb-lg">
          <Ionicons name="time-outline" size={16} color="#FB2576" style={{ marginRight: 8 }} />
          <Text className="text-bodySmall text-brand-primary">
            Scheduled · {formatScheduled(scheduledFor)}
          </Text>
        </View>
      )}
      <CancelControls {...props} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Driver sheet (en route / arrived) — template R3 driver card
// ---------------------------------------------------------------------------

interface DriverSheetProps extends Partial<CancelControlsProps> {
  driver: TripDriver | null;
  etaLabel: string;
  note: string | null;
  onCall: () => void;
  onMessage: () => void;
  arrived?: boolean;
}

function DriverSheet({ driver, etaLabel, note, onCall, onMessage, arrived, ...cancel }: DriverSheetProps) {
  const { t } = useI18n();
  // Only real driver data from GET /trips/:id (no placeholder vehicle or name).
  const vehicleLine = driver
    ? [driver.vehicle.color, driver.vehicle.make, driver.vehicle.model].filter(Boolean).join(' ')
    : '';
  const plate = driver?.vehicle.licensePlate ?? '';
  const initial = driver?.fullName.trim().charAt(0) ?? '?';

  return (
    <View>
      <View className="flex-row items-center justify-between mb-md">
        <Text className="text-heading3 text-text-primary">{arrived ? t('driver.arrivedShort') : t('driver.onTheWay')}</Text>
        <Text className="text-bodySmall text-brand-primary">{etaLabel}</Text>
      </View>

      {/* Driver card */}
      <View className="bg-surface-background rounded-xl border border-border p-md mb-md">
        <View className="flex-row items-center">
          <View className="w-14 h-14 rounded-full bg-brand-primary items-center justify-center mr-md">
            <Text className="text-heading2 text-text-inverse">{initial}</Text>
          </View>
          <View className="flex-1">
            <Text className="text-heading3 text-text-primary">{driver?.fullName || 'Confirming driver details…'}</Text>
            <View className="flex-row items-center mt-xs">
              <Ionicons name="star" size={14} color="#FFB020" style={{ marginRight: 4 }} />
              <Text className="text-bodySmall text-text-secondary">
                {driver ? driver.rating.toFixed(1) : '—'}
              </Text>
              {vehicleLine !== '' && (
                <Text className="text-bodySmall text-text-secondary" numberOfLines={1}>
                  {'  ·  '}
                  {vehicleLine}
                </Text>
              )}
            </View>
            {plate !== '' && (
              <View className="self-start bg-surface-input rounded-sm px-sm mt-xs">
                <Text className="text-caption text-text-primary">{plate}</Text>
              </View>
            )}
          </View>
          <View className="items-center">
            <Ionicons name="shield-checkmark" size={22} color="#0E9F7B" />
            <Text className="text-overline text-brand-secondary mt-xs">{t('driver.verified')}</Text>
          </View>
        </View>
      </View>

      {/* Actions */}
      <View className="flex-row gap-md mb-md">
        <TouchableOpacity
          className="flex-1 flex-row items-center justify-center rounded-md py-md bg-brand-secondary"
          onPress={onCall}
          activeOpacity={0.85}
        >
          <Ionicons name="call" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text className="text-button text-text-inverse">{t('chat.call')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-1 flex-row items-center justify-center rounded-md py-md bg-brand-primary"
          onPress={onMessage}
          activeOpacity={0.85}
        >
          <Ionicons name="chatbubble-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text className="text-button text-text-inverse">{t('chat.title')}</Text>
        </TouchableOpacity>
      </View>

      {note !== null && <Note text={note} />}

      {!arrived && cancel.confirmingCancel !== undefined && (
        <CancelControls
          confirmingCancel={cancel.confirmingCancel ?? false}
          cancelling={cancel.cancelling ?? false}
          onAskCancel={cancel.onAskCancel ?? (() => undefined)}
          onKeepWaiting={cancel.onKeepWaiting ?? (() => undefined)}
          onConfirmCancel={cancel.onConfirmCancel ?? (() => undefined)}
        />
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// In-progress sheet — template R6 frame 4 trip details
// ---------------------------------------------------------------------------

interface InProgressSheetProps {
  driver: TripDriver | null;
  pickupAddress: string;
  destinationAddress: string;
  stops: BackendTripStop[];
  fareTotal: number;
  etaSec: number;
  progress: number;
  note: string | null;
  onCall: () => void;
  onMessage: () => void;
}

function InProgressSheet({
  driver,
  pickupAddress,
  destinationAddress,
  stops,
  fareTotal,
  note,
  onCall,
  onMessage,
}: InProgressSheetProps) {
  const { t } = useI18n();
  return (
    <View>
      <Text className="text-heading3 text-text-primary mb-md">{t('trip.status.IN_PROGRESS')}</Text>

      {/* Route summary */}
      <View className="bg-surface-background rounded-xl border border-border p-md mb-md">
        <View className="flex-row items-center mb-sm">
          <View className="w-2.5 h-2.5 rounded-full bg-brand-primary mr-md" />
          <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={1}>
            {pickupAddress}
          </Text>
        </View>
        {stops.map((s) => (
          <View key={s.id}>
            <View className="ml-1 border-l border-border" style={{ height: 12 }} />
            <View className="flex-row items-center mt-sm">
              <Ionicons
                name={s.arrivedAt ? 'checkmark-circle' : 'ellipse-outline'}
                size={12}
                color={s.arrivedAt ? '#0E9F7B' : '#FFB020'}
                style={{ marginRight: 12 }}
              />
              <Text
                className={`text-bodySmall flex-1 ${s.arrivedAt ? 'text-text-tertiary' : 'text-text-secondary'}`}
                numberOfLines={1}
              >
                Stop {s.sequence}: {s.address}
              </Text>
            </View>
          </View>
        ))}
        <View className="ml-1 border-l border-border" style={{ height: 12 }} />
        <View className="flex-row items-center mt-sm">
          <View className="w-2.5 h-2.5 rounded-sm bg-brand-danger mr-md" />
          <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={1}>
            {destinationAddress}
          </Text>
        </View>
        <View className="border-t border-border mt-md pt-md flex-row justify-between">
          <Text className="text-bodySmall text-text-tertiary">Fare</Text>
          <Text className="text-body text-text-primary">{fmtMoney(fareTotal)}</Text>
        </View>
      </View>

      {/* Compact driver row + actions */}
      <View className="flex-row items-center mb-md">
        <View className="w-10 h-10 rounded-full bg-brand-primary items-center justify-center mr-md">
          <Text className="text-heading3 text-text-inverse">{(driver?.fullName.trim().charAt(0) || '?')}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-body text-text-primary">{driver?.fullName || 'Confirming driver details…'}</Text>
          <Text className="text-caption text-text-tertiary" numberOfLines={1}>
            {driver ? `${driver.vehicle.color} ${driver.vehicle.make} ${driver.vehicle.model}`.trim() : ''}
            {driver?.vehicle.licensePlate ? ` · ${driver.vehicle.licensePlate}` : ''}
          </Text>
        </View>
        <TouchableOpacity
          className="w-10 h-10 rounded-full bg-surface-input items-center justify-center mr-sm"
          onPress={onCall}
          activeOpacity={0.8}
        >
          <Ionicons name="call" size={18} color="#17121C" />
        </TouchableOpacity>
        <TouchableOpacity
          className="w-10 h-10 rounded-full bg-surface-input items-center justify-center"
          onPress={onMessage}
          activeOpacity={0.8}
        >
          <Ionicons name="chatbubble-outline" size={18} color="#17121C" />
        </TouchableOpacity>
      </View>

      {note !== null && <Note text={note} />}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Terminal sheet (completed / cancelled)
// ---------------------------------------------------------------------------

interface TerminalSheetProps {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  title: string;
  subtitle: string;
  fareTotal: number | null;
  actionLabel: string;
  onAction: () => void;
  /** Optional secondary (rollback) action shown under the primary one. */
  secondaryLabel?: string;
  onSecondary?: () => void;
}

function TerminalSheet({ icon, iconColor, title, subtitle, fareTotal, actionLabel, onAction, secondaryLabel, onSecondary }: TerminalSheetProps) {
  return (
    <View className="items-center">
      <Ionicons name={icon} size={56} color={iconColor} />
      <Text className="text-heading2 text-text-primary mt-md">{title}</Text>
      <Text className="text-bodySmall text-text-secondary text-center mt-sm mb-md">{subtitle}</Text>
      {fareTotal !== null && (
        <View className="bg-surface-background rounded-xl border border-border px-xl py-md mb-lg">
          <Text className="text-caption text-text-tertiary text-center">TOTAL FARE</Text>
          <Text className="text-heading2 text-text-primary text-center">{fmtMoney(fareTotal)}</Text>
        </View>
      )}
      <TouchableOpacity
        className="w-full rounded-md py-lg items-center bg-brand-primary"
        onPress={onAction}
        activeOpacity={0.85}
      >
        <Text className="text-button text-text-inverse">{actionLabel}</Text>
      </TouchableOpacity>
      {secondaryLabel && onSecondary && (
        <TouchableOpacity
          className="w-full rounded-md py-lg items-center mt-sm border border-border"
          onPress={onSecondary}
          activeOpacity={0.85}
        >
          <Text className="text-button text-text-primary">{secondaryLabel}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small shared bits
// ---------------------------------------------------------------------------

function Note({ text }: { text: string }) {
  return (
    <View className="bg-surface-input rounded-md px-md py-sm mb-md">
      <Text className="text-caption text-text-secondary text-center">{text}</Text>
    </View>
  );
}
