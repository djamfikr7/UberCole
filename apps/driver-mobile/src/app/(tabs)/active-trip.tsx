/**
 * (tabs)/active-trip.tsx — D-008/D-009/D-010 Active Trip (Navigation)
 *
 * Driver trip lifecycle, matching design template 1785334931 (green driver UI):
 *   Frame 1 — Navigate to Pickup: distance/ETA banner, rider card (Call/Message),
 *             "I've arrived at pickup" action.
 *   Frame 2 — Arrived at Pickup:  wait timer + "Start trip" action.
 *   Frame 3 — In Progress:        fare + "Rider seated" + "Complete trip".
 *   Frame 4 — Completed:          fare breakdown + Cash Wallet + rate + Continue.
 *
 * Data: polls GET /api/v1/trips?status=active for the driver's current trip.
 * Lifecycle transitions:
 *   - arrive / start use the dev-only POST /trips/:id/sim-advance endpoint
 *     when present; otherwise they fall back to the realtime socket
 *     `trip:status` emit (deployed backends pre-O1 lack arrive/start —
 *     the socket path applies + broadcasts the same transition, 2026-09-04).
 *   - complete uses the real POST /trips/:id/complete.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import * as Location from 'expo-location';
import MapView, { PROVIDER_DEFAULT, Marker, Polyline } from 'react-native-maps';
import type { LatLng, Region } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, formatCurrency, getLocale } from '@ubercole/shared';
import { MapControls } from '@ubercole/ui/maps/controls';
import { api } from '../../lib/api-client';
import { emitTripStatusUpdate, reportDriverLocation, useDriverStore } from '../../store/driver-store';
import { decodePolylineToLatLngs } from '../../lib/polyline';

type TripPhase = 'TO_PICKUP' | 'ARRIVED' | 'IN_PROGRESS' | 'COMPLETED';

interface TripStop {
  id: string;
  sequence: number;
  lat: number;
  lng: number;
  address: string;
  arrivedAt?: string | null;
}

interface Trip {
  id: string;
  status: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  stops?: TripStop[];
  fareEstimate: string | number;
  baseFare?: string | number;
  distanceFare?: string | number;
  timeFare?: string | number;
  surgeFare?: string | number;
  distanceMeters?: number | null;
  estimatedDurationSec?: number | null;
  paymentMethod: string;
  paymentStatus?: string;
  vehicleType: string;
  rider?: { fullName: string; phone?: string | null } | null;
}

interface ActiveResponse {
  trips: Trip[];
}

interface CompleteResult {
  trip: Trip;
  payment: { status: string; driverEarning?: number; requiresConfirmation?: boolean; note?: string };
}

interface RouteInfo {
  distanceMeters: number;
  durationSeconds: number;
  geometry: string;
}

const GREEN = '#0E9F7B';

function money(v: string | number | null | undefined): string {
  return formatCurrency(Number(v ?? 0), getLocale());
}

/** Status → template frame. */
function phaseForStatus(status: string): TripPhase {
  switch (status) {
    case 'ARRIVED':
      return 'ARRIVED';
    case 'IN_PROGRESS':
      return 'IN_PROGRESS';
    case 'COMPLETED':
      return 'COMPLETED';
    default:
      return 'TO_PICKUP'; // MATCHED / DRIVER_ARRIVING / anything pre-arrival
  }
}

/** Build a map region that frames both pickup and destination. */
function regionForTrip(trip: Trip): Region {
  // Number() coercion: Prisma Decimals arrive as strings over JSON and
  // `a + b` would concatenate instead of averaging (NaN camera, 2026-09-04).
  const pLat = Number(trip.pickupLat);
  const pLng = Number(trip.pickupLng);
  const dLat = Number(trip.destinationLat);
  const dLng = Number(trip.destinationLng);
  const lat = (pLat + dLat) / 2;
  const lng = (pLng + dLng) / 2;
  return {
    latitude: lat,
    longitude: lng,
    latitudeDelta: Math.max(Math.abs(pLat - dLat) * 1.6, 0.02),
    longitudeDelta: Math.max(Math.abs(pLng - dLng) * 1.6, 0.02),
  };
}

/** Haversine distance in kilometres between two WGS84 points. */
function kmBetween(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export default function ActiveTripScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [phase, setPhase] = useState<TripPhase>('TO_PICKUP');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [routeMeta, setRouteMeta] = useState<{ distanceMeters: number; durationSeconds: number } | null>(null);
  const [earning, setEarning] = useState<number | null>(null);
  const [rating, setRating] = useState(0);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingDone, setRatingDone] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [cashConfirming, setCashConfirming] = useState(false);
  const [waitSec, setWaitSec] = useState(0);
  const [navPoint, setNavPoint] = useState<LatLng | null>(null);
  const mapRef = useRef<MapView>(null);
  const completedRef = useRef(false);
  // Live rider position streamed by the rider app every 2 s.
  // Must be read before any early return to keep the hook order stable.
  const riderLocation = useDriverStore((s) => s.riderLocation);

  // ── Multi-stop progress: first un-arrived stop else destination ─────────
  const orderedStops = [...(trip?.stops ?? [])].sort((a, b) => a.sequence - b.sequence);
  const pendingStops = orderedStops.filter((s) => !s.arrivedAt);
  const stopsSig = orderedStops.map((s) => `${s.id}:${s.arrivedAt ? '1' : '0'}`).join('|');
  const firstPending = pendingStops[0] ?? null;
  const currentTarget =
    trip === null
      ? null
      : firstPending !== null
        ? { lat: firstPending.lat, lng: firstPending.lng, label: `Stop ${firstPending.sequence}: ${firstPending.address}` }
        : { lat: trip.destinationLat, lng: trip.destinationLng, label: trip.destinationAddress };

  // ── Map tools: recenter on the current leg + tap-to-navigate ───────────
  const recenterMap = () => {
    if (!trip) return;
    const target =
      phase === 'TO_PICKUP'
        ? { latitude: Number(trip.pickupLat), longitude: Number(trip.pickupLng) }
        : currentTarget
          ? { latitude: Number(currentTarget.lat), longitude: Number(currentTarget.lng) }
          : { latitude: Number(trip.destinationLat), longitude: Number(trip.destinationLng) };
    mapRef.current?.animateToRegion(
      { ...target, latitudeDelta: 0.02, longitudeDelta: 0.02 },
      500,
    );
  };

  const openNavigationTo = (lat: number, lng: number) => {
    const uri = `geo:${lat},${lng}?q=${encodeURIComponent(`${lat},${lng}(Destination)`)}`;
    void Linking.openURL(uri).catch(() => setError('No navigation app found on this device'));
  };

  // ── Poll for the driver's active trip ──────────────────────────────────
  const loadTrip = useCallback(async () => {
    try {
      const res = await api.get<ActiveResponse>('/api/v1/trips?status=active');
      const current = res.trips[0] ?? null;
      // `status=active` excludes COMPLETED trips. Once the driver completes a
      // trip, keep the completed frame (cash confirmation + rating) on screen
      // until they tap Continue instead of falling back to "no active trip".
      if (!current && completedRef.current) {
        setError(null);
        return;
      }
      setTrip(current);
      if (current) {
        if (current.status !== 'COMPLETED') completedRef.current = false;
        setPhase(phaseForStatus(current.status));
        if (current.status === 'COMPLETED' && !completedRef.current) {
          completedRef.current = true;
          useDriverStore.setState({ riderLocation: null });
        }
        setCashConfirmed(current.paymentStatus === 'SUCCESS');
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load trip');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTrip();
    const timer = setInterval(() => void loadTrip(), 4000);
    return () => clearInterval(timer);
  }, [loadTrip]);

  // ── Stream live GPS while a trip is active ──────────────────────────────
  // The dashboard already reports while ONLINE, but the driver must keep
  // moving on the rider's map during pickup and after the rider is picked up
  // (IN_PROGRESS) even if the dashboard screen is detached or the background
  // task was not granted permission. This stream is independent of it.
  useEffect(() => {
    if (!trip) return;
    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;
    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        const granted =
          perm.status === 'granted' ||
          (await Location.requestForegroundPermissionsAsync()).status === 'granted';
        if (!granted || cancelled) return;
        const last = await Location.getLastKnownPositionAsync().catch(() => null);
        if (last && !cancelled) {
          reportDriverLocation(
            last.coords.latitude,
            last.coords.longitude,
            last.coords.heading ?? undefined,
          );
        }
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: 3000, distanceInterval: 0 },
          (pos) => {
            reportDriverLocation(
              pos.coords.latitude,
              pos.coords.longitude,
              pos.coords.heading ?? undefined,
            );
          },
        );
        if (cancelled) sub.remove();
      } catch {
        /* GPS hiccup — keep the last real position reported earlier */
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [trip?.id]);

  // ── Fetch drivable route geometry for the map ──────────────────────────
  useEffect(() => {
    if (!trip) return;
    let cancelled = false;
    const viaCoords = pendingStops.map((s) => ({ lat: Number(s.lat), lon: Number(s.lng) }));
    // Route anchor: always the trip's pickup → destination (plus stops). The
    // IN_PROGRESS branch used to anchor on the destination itself, producing a
    // degenerate zero-length route that left the optimistic straight line on
    // screen for the whole ride. The driver's live position is the map's
    // user-location dot, not the route anchor.
    const from = { lat: trip.pickupLat, lon: trip.pickupLng };
    const to = { lat: trip.destinationLat, lon: trip.destinationLng };
    if (from.lat === to.lat && from.lon === to.lon) return;

    // Optimistic track (2026-09-04): paint the straight pickup→destination
    // line IMMEDIATELY so the map always shows a trace to the rider position,
    // then upgrade to the drivable road route when the fetch resolves.
    // Number() coercion: Prisma Decimals serialize as strings over JSON and
    // some map renderers drop polylines with non-numeric coordinates.
    const num = (v: unknown): number => Number(v);
    const viaStraight: LatLng[] = viaCoords
      .map((v) => ({ latitude: num(v.lat), longitude: num(v.lon) }))
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
    const straight: LatLng[] = [
      { latitude: num(trip.pickupLat), longitude: num(trip.pickupLng) },
      ...viaStraight,
      { latitude: num(trip.destinationLat), longitude: num(trip.destinationLng) },
    ];
    if (straight.every((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))) {
      setRoute(straight);
    }

    api
      .post<RouteInfo>('/api/v1/maps/route', {
        fromLat: from.lat,
        fromLon: from.lon,
        toLat: to.lat,
        toLon: to.lon,
        ...(viaCoords.length > 0 ? { via: viaCoords } : {}),
      })
      .then((r) => {
        if (cancelled) return;
        setRoute(decodePolylineToLatLngs(r.geometry));
        setRouteMeta({ distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds });
      })
      .catch((e) => {
        // Guaranteed visible trace: real route preferred, straight line
        // between the two pins when routing fails (2026-09-04 — the map
        // must never render without a track).
        if (cancelled) return;
        const n2 = (v: unknown): number => Number(v);
        const fallback: LatLng[] = [
          { latitude: n2(trip.pickupLat), longitude: n2(trip.pickupLng) },
          { latitude: n2(trip.destinationLat), longitude: n2(trip.destinationLng) },
        ];
        if (fallback.every((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))) {
          setRoute(fallback);
        }
        const msg = e instanceof Error ? e.message : String(e);
        setError(`Route trace: live routing failed (${msg}) — straight line shown`);
      });
    return () => {
      cancelled = true;
    };
  }, [trip?.id, phase, stopsSig]);

  // ── Wait timer while ARRIVED (Frame 2) ─────────────────────────────────
  useEffect(() => {
    if (phase !== 'ARRIVED') {
      setWaitSec(0);
      return;
    }
    const t = setInterval(() => setWaitSec((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  // ── Lifecycle actions ──────────────────────────────────────────────────
  // ARRIVED: production /arrive endpoint → dev sim-advance → guarded socket
  // emit (legacy images). IN_PROGRESS: sim-advance only — starting a trip
  // MUST go through startWithPin (POST /trips/:id/start, PIN check); the
  // socket path can no longer set IN_PROGRESS (audit A1) and we don't try.
  const advance = useCallback(
    async (status: 'ARRIVED' | 'IN_PROGRESS') => {
      if (!trip) return;
      setBusy(true);
      setError(null);
      try {
        if (status === 'ARRIVED') {
          try {
            await api.post(`/api/v1/trips/${trip.id}/arrive`);
          } catch (arriveErr) {
            // 404 → backend predates /arrive: fall through to sim-advance.
            const a = arriveErr as { status?: number };
            if (a?.status !== 404) throw arriveErr;
            await api.post(`/api/v1/trips/${trip.id}/sim-advance`, { status });
          }
        } else {
          await api.post(`/api/v1/trips/${trip.id}/sim-advance`, { status });
        }
        setPhase(phaseForStatus(status));
        await loadTrip();
      } catch (e) {
        const restErr = e instanceof Error ? e.message : 'Failed to update trip';
        // Last resort (ARRIVED only): emit over the realtime socket — the
        // server authorizes driver-owned ARRIVED transitions and broadcasts.
        const emitted = status === 'ARRIVED' && emitTripStatusUpdate(trip.id, status);
        if (emitted) {
          await new Promise((r) => setTimeout(r, 800));
          setPhase(phaseForStatus(status));
          await loadTrip();
        } else {
          setError(restErr);
        }
      } finally {
        setBusy(false);
      }
    },
    [trip, loadTrip],
  );

  // ── Start with pickup PIN (real endpoint first, sim-advance fallback) ────
  const startWithPin = useCallback(async () => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    setPinError(null);
    try {
      await api.post(`/api/v1/trips/${trip.id}/start`, { pin });
      setPhase('IN_PROGRESS');
      await loadTrip();
    } catch (e) {
      const err = e as { status?: number; code?: string };
      if (err?.status === 404) {
        // Old backend without the start endpoint — fall back to sim-advance
        // (which itself falls back to the realtime socket).
        await advance('IN_PROGRESS');
      } else if (err?.status === 429) {
        setPinError('Too many attempts — contact dispatcher');
      } else if (err?.code === 'PIN_MISMATCH') {
        setPinError('Wrong PIN, try again');
      } else {
        setPinError(e instanceof Error ? e.message : 'Failed to start trip');
      }
    } finally {
      setBusy(false);
    }
  }, [trip, pin, advance, loadTrip]);

  const complete = useCallback(async () => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<CompleteResult>(`/api/v1/trips/${trip.id}/complete`);
      setEarning(res.payment.driverEarning ?? null);
      setCashConfirmed(res.payment.status === 'SUCCESS');
      completedRef.current = true;
      setPhase('COMPLETED');
      setTrip(res.trip);
      useDriverStore.setState({ riderLocation: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to complete trip');
    } finally {
      setBusy(false);
    }
  }, [trip]);

  // ── Confirm cash receipt (settles the PENDING cash payment) ─────────────
  const confirmCashPayment = useCallback(async () => {
    if (!trip || cashConfirming || cashConfirmed) return;
    setCashConfirming(true);
    setError(null);
    try {
      await api.post(`/api/v1/payments/${trip.id}/confirm`);
      setCashConfirmed(true);
      await loadTrip();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm cash payment');
    } finally {
      setCashConfirming(false);
    }
  }, [trip, cashConfirming, cashConfirmed, loadTrip]);

  // ── Rate the rider (two-sided rating: POST /trips/:id/rate as DRIVER) ───
  const submitRiderRating = useCallback(async () => {
    if (!trip || rating === 0 || ratingBusy || ratingDone) return;
    setRatingBusy(true);
    setRatingError(null);
    try {
      await api.post(`/api/v1/trips/${trip.id}/rate`, { score: rating });
      setRatingDone(true);
    } catch (e) {
      const err = e as { status?: number; code?: string };
      if (err?.status === 409 || err?.code === 'ALREADY_RATED') {
        setRatingDone(true);
      } else {
        setRatingError(e instanceof Error ? e.message : 'Failed to submit rating');
      }
    } finally {
      setRatingBusy(false);
    }
  }, [trip, rating, ratingBusy, ratingDone]);

  // ── Multi-stop: mark arrival at the current intermediate stop ──────────
  const arriveAtStop = useCallback(async (stopId: string) => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/v1/trips/${trip.id}/stops/${stopId}/arrive`, {});
      await loadTrip();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark stop arrival');
    } finally {
      setBusy(false);
    }
  }, [trip, loadTrip]);

  const callRider = () => {
    const phone = trip?.rider?.phone;
    if (phone) void Linking.openURL(`tel:${phone}`);
  };

  // In-app trip chat: messages + in-app calls + AI assist (P06).
  const messageRider = () => {
    if (!trip) return;
    router.push({ pathname: '/(tabs)/trip-chat', params: { tripId: trip.id } });
  };

  // External turn-by-turn navigation (2026-09-04): opens the device's
  // installed navigation app (Google Maps / OsmAnd / Waze) via a geo: URI —
  // pickup while heading there, current stop (or destination) once aboard.
  const navigateExternal = () => {
    if (!trip || (phase !== 'TO_PICKUP' && phase !== 'IN_PROGRESS')) return;
    const dest =
      phase === 'IN_PROGRESS'
        ? (currentTarget ?? { lat: trip.destinationLat, lng: trip.destinationLng, label: trip.destinationAddress })
        : { lat: trip.pickupLat, lng: trip.pickupLng, label: trip.pickupAddress };
    if (!Number.isFinite(dest.lat) || !Number.isFinite(dest.lng)) return;
    const uri = `geo:${dest.lat},${dest.lng}?q=${encodeURIComponent(`${dest.lat},${dest.lng}(${dest.label ?? 'Destination'})`)}`;
    void Linking.openURL(uri).catch(() => {
      setError('No navigation app found on this device');
    });
  };

  const triggerSos = async () => {
    if (!trip) return;
    setError(null);
    try {
      // Prefer the driver's live GPS; never fabricate a position.
      // Pickup coordinates are NOT a valid SOS location mid-trip.
      const perm = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (perm?.status !== 'granted') {
        setError('Position indisponible — activez le GPS pour envoyer le SOS.');
        return;
      }
      const pos =
        (await Location.getLastKnownPositionAsync().catch(() => null)) ??
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]).catch(() => null));
      if (!pos) {
        setError('Position indisponible — activez le GPS pour envoyer le SOS.');
        return;
      }
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
        setError('Position indisponible — impossible d\'envoyer le SOS sans votre position.');
        return;
      }
      await api.post('/api/v1/sos', {
        lat: Number(lat),
        lng: Number(lng),
        type: 'SOS',
        tripId: trip.id,
        note: 'SOS from driver active trip',
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'SOS failed');
    }
  };

  // ── Empty / loading states ─────────────────────────────────────────────
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color={GREEN} />
      </View>
    );
  }

  if (!trip) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background px-xl">
        <View className="w-20 h-20 rounded-full bg-status-success/15 items-center justify-center mb-lg">
          <Ionicons name="checkmark-circle" size={40} color={GREEN} />
        </View>
        <Text className="text-heading3 text-text-primary mb-sm">{t('driver.noActiveTrip')}</Text>
        <Text className="text-bodySmall text-text-tertiary text-center mb-xl">
          Go online from the dashboard to start receiving ride requests.
        </Text>
        <TouchableOpacity
          className="bg-brand-secondary rounded-lg px-xl py-md"
          onPress={() => router.replace('/(tabs)/dashboard')}
        >
          <Text className="text-button text-text-inverse">{t('driver.backToDashboard')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const distanceKm = (routeMeta?.distanceMeters ?? trip.distanceMeters ?? 0) / 1000;
  const etaMin = Math.max(1, Math.round((routeMeta?.durationSeconds ?? trip.estimatedDurationSec ?? 0) / 60));
  const riderName = trip.rider?.fullName ?? 'Rider';
  const waitLabel = `${Math.floor(waitSec / 60)}:${String(waitSec % 60).padStart(2, '0')}`;

  return (
    <View className="flex-1 bg-surface-background">
      {/* Map */}
      <View style={StyleSheet.absoluteFill}>
        <MapView
          ref={mapRef}
          provider={PROVIDER_DEFAULT}
          initialRegion={regionForTrip(trip)}
          showsUserLocation
          onPress={(e: { nativeEvent: { coordinate: LatLng } }) => setNavPoint(e.nativeEvent.coordinate)}
        >
          <Marker
            coordinate={{ latitude: Number(trip.pickupLat), longitude: Number(trip.pickupLng) }}
            title="Pickup"
            pinColor="#FB2576"
          />
          {navPoint && (
            <Marker coordinate={navPoint} title="Navigate here" pinColor="#FFB020" />
          )}
          {orderedStops.map((s) => (
            <Marker
              key={s.id}
              coordinate={{ latitude: Number(s.lat), longitude: Number(s.lng) }}
              title={`Stop ${s.sequence}`}
              description={s.address}
              pinColor={s.arrivedAt ? GREEN : '#FFB020'}
            />
          ))}
          <Marker
            coordinate={{ latitude: Number(trip.destinationLat), longitude: Number(trip.destinationLng) }}
            title="Destination"
            pinColor="#FF5A6E"
          />
          {riderLocation && (
            <Marker
              coordinate={{ latitude: riderLocation.lat, longitude: riderLocation.lng }}
              title={riderName}
              description="Live rider position"
              pinColor="#3B82F6"
            />
          )}
          {route ? <Polyline coordinates={route} strokeColor={GREEN} strokeWidth={5} /> : null}
        </MapView>

        {/* Map tools: recenter on the current leg, zoom, and tap-to-navigate. */}
        <MapControls
          mapRef={mapRef}
          onLocate={recenterMap}
          bottom={navPoint ? 150 : 16}
          inset={16}
        />
        {navPoint && (
          <View
            style={{ position: 'absolute', left: 16, right: 16, bottom: 16 }}
            className="bg-surface-card rounded-xl border border-border p-md shadow-lg"
          >
            <View className="flex-row items-center">
              <View className="flex-1">
                <Text className="text-caption text-text-tertiary">Navigate to selected point</Text>
                <Text className="text-bodySmall text-text-primary">
                  {navPoint.latitude.toFixed(5)}, {navPoint.longitude.toFixed(5)} ·{' '}
                  {kmBetween(
                    {
                      latitude: Number(currentTarget?.lat ?? trip.pickupLat),
                      longitude: Number(currentTarget?.lng ?? trip.pickupLng),
                    },
                    navPoint,
                  ).toFixed(1)}{' '}
                  km
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setNavPoint(null)}
                className="p-sm"
                accessibilityRole="button"
                accessibilityLabel="Clear selected point"
              >
                <Ionicons name="close" size={18} color="#8C8294" />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              className="bg-brand-primary rounded-lg py-sm items-center mt-sm"
              onPress={() => openNavigationTo(navPoint.latitude, navPoint.longitude)}
              accessibilityRole="button"
              accessibilityLabel="Navigate to the selected point"
            >
              <Text className="text-button text-brand-ink">Navigate here</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Top status banner — inline styles (not classNames): the NativeWind
          absolute-positioned banner measured zero-size on device (nodes in
          hierarchy, nothing painted), so layout + colors are explicit here
          (2026-09-04). */}
      <View style={{ position: 'absolute', top: 48, left: 16, right: 16, zIndex: 10, elevation: 10 }}>
        {phase === 'TO_PICKUP' && (
          <View
            style={{ backgroundColor: '#0E9F7B', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <View className="flex-row items-center">
              <Ionicons name="navigate" size={18} color="#fff" />
              <Text className="text-button text-text-inverse ml-sm">{distanceKm.toFixed(1)} km</Text>
            </View>
            <Text className="text-bodySmall text-text-inverse">ETA {etaMin} min</Text>
          </View>
        )}
        {phase === 'ARRIVED' && (
          <View
            style={{ backgroundColor: '#FFB020', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, alignItems: 'center' }}
          >
            <Text className="text-button text-text-inverse">Waiting for rider · {waitLabel}</Text>
          </View>
        )}
        {phase === 'IN_PROGRESS' && (
          <View
            style={{ backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <Text className="text-heading3 text-text-primary">Fare {money(trip.fareEstimate)}</Text>
            <View className="flex-row items-center bg-status-success/15 rounded-full px-md py-xs">
              <Ionicons name="checkmark-circle" size={14} color={GREEN} />
              <Text className="text-caption text-status-success ml-xs">{t('driver.riderSeated')}</Text>
            </View>
          </View>
        )}
      </View>

      {/* Bottom panel */}
      <View className="bg-surface-card rounded-t-xl p-lg border-t border-border shadow-lg">
        {error !== null && <Text className="text-bodySmall text-status-error mb-md">{error}</Text>}

        {phase === 'COMPLETED' ? (
          // Frame 4 — fare summary
          <View>
            <Text className="text-heading3 text-text-primary mb-md">{t('trip.completed')}</Text>
            <View className="bg-surface-input rounded-lg p-md mb-md">
              <FareRow label="Base fare" value={money(trip.baseFare)} />
              <FareRow label="Distance" value={money(trip.distanceFare)} />
              <FareRow label="Time" value={money(trip.timeFare)} />
              {Number(trip.surgeFare ?? 0) > 0 && <FareRow label="Surge" value={money(trip.surgeFare)} />}
              <View className="border-t border-border mt-sm pt-sm">
                <FareRow label="Total fare" value={money(trip.fareEstimate)} bold />
              </View>
            </View>
            <View className="bg-status-success/15 rounded-lg px-md py-sm mb-md flex-row items-center justify-between">
              <Text className="text-bodySmall text-status-success">{t('driver.cashWallet')}</Text>
              <Text className="text-body text-status-success">
                {earning !== null ? `+${money(earning)}` : money(trip.fareEstimate)}
              </Text>
            </View>
            {trip.paymentMethod === 'CASH' && (
              <View className="bg-surface-input rounded-lg p-md mb-md">
                {cashConfirmed ? (
                  <Text className="text-bodySmall text-status-success">Cash payment confirmed ✓</Text>
                ) : (
                  <TouchableOpacity
                    className="bg-brand-secondary rounded-lg py-md items-center"
                    onPress={() => void confirmCashPayment()}
                    disabled={cashConfirming}
                  >
                    {cashConfirming ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text className="text-button text-text-inverse">Confirm cash received</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
            {/* Rate the rider (two-sided rating) */}
            <View className="bg-surface-input rounded-lg p-md mb-md">
              <Text className="text-bodySmall text-text-primary mb-sm">Rate the rider</Text>
              {ratingDone ? (
                <Text className="text-bodySmall text-status-success">Thanks — rating submitted</Text>
              ) : (
                <View>
                  <View className="flex-row mb-sm">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <TouchableOpacity key={s} onPress={() => setRating(s)} className="mr-xs">
                        <Ionicons name={s <= rating ? 'star' : 'star-outline'} size={28} color="#FFB020" />
                      </TouchableOpacity>
                    ))}
                  </View>
                  {ratingError !== null && <Text className="text-bodySmall text-status-error mb-sm">{ratingError}</Text>}
                  <TouchableOpacity
                    className="bg-brand-secondary rounded-lg py-md items-center"
                    onPress={() => void submitRiderRating()}
                    disabled={rating === 0 || ratingBusy}
                  >
                    {ratingBusy ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text className="text-button text-text-inverse">Submit rating</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
            <TouchableOpacity
              className="bg-brand-secondary rounded-lg py-lg items-center"
              onPress={() => router.replace('/(tabs)/dashboard')}
            >
              <Text className="text-button text-text-inverse">{t('driver.continue')}</Text>
            </TouchableOpacity>
          </View>
        ) : (
          // Frames 1–3 — rider card + action
          <View>
            {/* Rider card */}
            <View className="flex-row items-center mb-md">
              <View className="w-12 h-12 rounded-full bg-brand-secondary/20 items-center justify-center mr-md">
                <Text className="text-heading3 text-brand-secondary">{riderName.charAt(0).toUpperCase()}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-body text-text-primary">{riderName}</Text>
                <Text className="text-caption text-text-tertiary" numberOfLines={1}>
                  {phase === 'IN_PROGRESS' ? (currentTarget?.label ?? trip.destinationAddress) : trip.pickupAddress}
                </Text>
              </View>
              <TouchableOpacity
                className="w-11 h-11 rounded-full bg-brand-secondary items-center justify-center ml-sm"
                onPress={callRider}
                disabled={!trip.rider?.phone}
              >
                <Ionicons name="call" size={18} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity
                className="w-11 h-11 rounded-full bg-surface-input items-center justify-center ml-sm"
                onPress={messageRider}
              >
                <Ionicons name="chatbubble" size={18} color="#675D6D" />
              </TouchableOpacity>
              <TouchableOpacity
                className="w-11 h-11 rounded-full bg-brand-danger items-center justify-center ml-sm"
                onPress={() => void triggerSos()}
              >
                <Ionicons name="warning-outline" size={18} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Trip meta */}
            <View className="flex-row justify-between mb-md">
              <Meta label="Fare" value={money(trip.fareEstimate)} />
              <Meta label="Distance" value={`${(Number(trip.distanceMeters ?? 0) / 1000).toFixed(1)} km`} />
              <Meta label="Payment" value={trip.paymentMethod || 'CASH'} />
            </View>

            {/* Action button */}
            {phase === 'TO_PICKUP' && (
              <ActionButton
                label="I've arrived at pickup"
                color="bg-brand-secondary"
                busy={busy}
                onPress={() => void advance('ARRIVED')}
              />
            )}
            {phase === 'ARRIVED' && (
              <View>
                {pinError !== null && <Text className="text-bodySmall text-status-error mb-sm">{pinError}</Text>}
                <TextInput
                  className="bg-surface-input rounded-lg px-md py-md mb-md text-body text-text-primary"
                  value={pin}
                  onChangeText={setPin}
                  keyboardType="numeric"
                  maxLength={4}
                  placeholder="Pickup PIN from rider"
                  editable={!busy}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => void startWithPin()}
                />
                <ActionButton label="Start trip" color="bg-brand-secondary" busy={busy} onPress={() => void startWithPin()} />
              </View>
            )}
            {phase === 'IN_PROGRESS' && orderedStops.length > 0 && (
              <View className="bg-surface-background rounded-lg border border-border p-md mb-md">
                {orderedStops.map((s) => (
                  <View key={s.id} className="flex-row items-center py-xs">
                    <Ionicons
                      name={s.arrivedAt ? 'checkmark-circle' : 'ellipse-outline'}
                      size={16}
                      color={s.arrivedAt ? GREEN : '#FFB020'}
                    />
                    <Text
                      className={`flex-1 ml-sm ${s.arrivedAt ? 'text-bodySmall text-text-tertiary' : 'text-bodySmall text-text-primary'}`}
                      numberOfLines={1}
                    >
                      Stop {s.sequence}: {s.address}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {phase === 'IN_PROGRESS' && firstPending !== null && (
              <View className="mb-md">
                <ActionButton
                  label={`Arrived at stop ${firstPending.sequence}`}
                  color="bg-brand-secondary"
                  busy={busy}
                  onPress={() => void arriveAtStop(firstPending.id)}
                />
              </View>
            )}
            {phase === 'IN_PROGRESS' && (
              <ActionButton label="Complete trip" color="bg-text-primary" busy={busy} onPress={() => void complete()} />
            )}
            {(phase === 'TO_PICKUP' || phase === 'IN_PROGRESS') && (
              <TouchableOpacity
                className="bg-surface-input rounded-lg py-md items-center mt-md flex-row justify-center"
                onPress={navigateExternal}
              >
                <Ionicons name="navigate-outline" size={18} color="#675D6D" />
                <Text className="text-button text-text-secondary ml-sm">
                  {phase === 'IN_PROGRESS' ? 'Navigate to destination' : 'Navigate to pickup'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

function FareRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View className="flex-row justify-between py-xs">
      <Text className={`${bold ? 'text-body text-text-primary' : 'text-bodySmall text-text-secondary'}`}>{label}</Text>
      <Text className={`${bold ? 'text-body text-text-primary' : 'text-bodySmall text-text-primary'}`}>{value}</Text>
    </View>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text className="text-caption text-text-tertiary">{label}</Text>
      <Text className="text-bodySmall text-text-primary">{value}</Text>
    </View>
  );
}

function ActionButton({
  label,
  color,
  busy,
  onPress,
}: {
  label: string;
  color: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity className={`${color} rounded-lg py-lg items-center`} onPress={onPress} disabled={busy}>
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text className="text-button text-text-inverse">{label}</Text>
      )}
    </TouchableOpacity>
  );
}
