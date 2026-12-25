/**
 * (tabs)/request-ride.tsx — Booking flow (template R5: R-006 → R-008 → R-009).
 *
 * Map + bottom-sheet pattern (design/PatternLibrary.md #2). Three internal
 * steps drive the sheet:
 *   1. locations — confirm pickup & destination (tap a row to open the
 *      LocationSearchSheet, R-007).
 *   2. ride      — vehicle options with live per-type fare estimates
 *      (POST /pricing/estimate), surge badges, ETA.
 *   3. confirm   — payment method (CASH | WALLET), optional promo code with
 *      live validation, fare breakdown, then POST /trips.
 *
 * On success the trip is written to the trip store and we hand off to
 * trip-tracking (matching/live states are rebuilt in Phase 2e).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  StyleSheet,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import MapView, { PROVIDER_DEFAULT, Marker, Polyline } from 'react-native-maps';
import type { Region, LatLng } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, formatCurrency, getLocale } from '@ubercole/shared';
import { MapControls, MapEtaPill } from '@ubercole/ui/maps/controls';
import { apiRequest } from '../../lib/api-client';
import { decodePolylineToLatLngs } from '../../lib/polyline';
import { locationUnavailableMessage, useCurrentLocation } from '../../lib/use-current-location';
import * as ExpoLocation from 'expo-location';
import { useTripStore } from '../../store/trip-store';
import type { Location } from '../../store/trip-store';
import { useAuthStore } from '../../lib/auth';
import LocationSearchSheet, { stopIndexOf } from '../../components/booking/LocationSearchSheet';
import type { LocationField, LocationSelection } from '../../components/booking/LocationSearchSheet';

// ---------------------------------------------------------------------------
// Types & constants
// ---------------------------------------------------------------------------

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'] as const;
type VehicleType = (typeof VEHICLE_TYPES)[number];

const PAYMENT_METHODS = ['CASH', 'WALLET'] as const;
type PaymentMethod = (typeof PAYMENT_METHODS)[number];

interface VehicleMeta {
  type: VehicleType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  seats: number;
  blurbKey: string;
}

const VEHICLE_META: VehicleMeta[] = [
  { type: 'ECONOMY', label: 'Economy', icon: 'car-outline', seats: 4, blurbKey: 'vehicle.blurb.ECONOMY' },
  { type: 'COMFORT', label: 'Comfort', icon: 'car-sport-outline', seats: 4, blurbKey: 'vehicle.blurb.COMFORT' },
  { type: 'PREMIUM', label: 'Premium', icon: 'car', seats: 4, blurbKey: 'vehicle.blurb.PREMIUM' },
  { type: 'XL', label: 'XL', icon: 'bus-outline', seats: 6, blurbKey: 'vehicle.blurb.XL' },
  { type: 'LUX', label: 'Lux', icon: 'diamond-outline', seats: 4, blurbKey: 'vehicle.blurb.LUX' },
  { type: 'BIKE', label: 'Bike', icon: 'bicycle-outline', seats: 1, blurbKey: 'vehicle.blurb.BIKE' },
];

interface FareLineItem {
  label: string;
  amount: number;
}

interface EstimateResult {
  fareEstimate: number;
  breakdown: FareLineItem[];
  surgeMultiplier: number;
  distanceMeters: number;
  estimatedDurationSec: number;
  currency: string;
}

interface TripResponse {
  trip: {
    id: string;
    status: string;
    scheduledFor?: string | null;
    pickupLat: number;
    pickupLng: number;
    pickupAddress: string;
    destinationLat: number;
    destinationLng: number;
    destinationAddress: string;
    fareEstimate: number | string;
    estimatedDurationSec?: number;
  };
  fare: {
    estimate: number;
    breakdown: FareLineItem[];
    surge: number;
    promoDiscount: number;
  };
  message: string;
}

interface PromoValidateResponse {
  valid: boolean;
  code?: string;
  discountApplied?: number;
  message?: string;
  error?: string;
}

type Step = 'locations' | 'ride' | 'confirm';

const STEP_ORDER: Step[] = ['locations', 'ride', 'confirm'];

function fmtMoney(n: number): string {
  return formatCurrency(n, getLocale());
}

// ---------------------------------------------------------------------------
// Scheduled rides (Now/Later) — TextInput path (no datetimepicker dep).
// Client-side mirror of the server window: pickup 1h–7d ahead.
// ---------------------------------------------------------------------------

const SCHEDULE_MIN_LEAD_MS = 60 * 60 * 1000;
const SCHEDULE_MAX_AHEAD_MS = 7 * 24 * 60 * 60 * 1000;
const SCHEDULE_WINDOW_MSG = 'Pickup must be 1 hour to 7 days ahead';

/** Max intermediate stops on a multi-stop trip (mirrors backend MAX_TRIP_STOPS). */
const MAX_STOPS = 2;

type ScheduleWhen = 'now' | 'later';

/** Parse `YYYY-MM-DD HH:mm` (local time). Null when malformed or rolled over. */
function parseLaterText(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const nums = m.slice(1, 6).map(Number);
  if (nums.some((n) => !Number.isInteger(n))) return null;
  const [y, mo, d, h, mi] = nums as [number, number, number, number, number];
  const at = new Date(y, mo - 1, d, h, mi, 0, 0);
  if (!Number.isFinite(at.getTime())) return null;
  if (
    at.getFullYear() !== y ||
    at.getMonth() !== mo - 1 ||
    at.getDate() !== d ||
    at.getHours() !== h ||
    at.getMinutes() !== mi
  ) {
    return null;
  }
  return at;
}

function regionFor(pickup: Location, dropoff: Location | null, extra: Location[] = []): Region {
  const pts = dropoff ? [pickup, dropoff, ...extra] : [pickup, ...extra];
  if (pts.length <= 1) {
    return {
      latitude: pickup.latitude,
      longitude: pickup.longitude,
      latitudeDelta: 0.03,
      longitudeDelta: 0.03,
    };
  }
  const lats = pts.map((p) => p.latitude);
  const lngs = pts.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * 1.6, 0.02),
    longitudeDelta: Math.max((maxLng - minLng) * 1.6, 0.02),
  };
}

/**
 * Region that frames an entire route (all decoded points), not just its two
 * endpoints. A drivable route can bulge past the straight-line bounding box of
 * pickup/destination, so fitting the full geometry keeps every pin + the whole
 * polyline on screen with comfortable padding.
 */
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
  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  const latDelta = Math.max((maxLat - minLat) * 1.5, 0.02);
  const lngDelta = Math.max((maxLng - minLng) * 1.5, 0.02);
  return { latitude: lat, longitude: lng, latitudeDelta: latDelta, longitudeDelta: lngDelta };
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function RequestRideScreen() {
  const { t } = useI18n();
  const riderId = useAuthStore((s) => s.user?.id ?? null);
  const pickup = useTripStore((s) => s.pickup);
  const dropoff = useTripStore((s) => s.dropoff);
  const setPickup = useTripStore((s) => s.setPickup);
  const setDropoff = useTripStore((s) => s.setDropoff);
  const setTrip = useTripStore((s) => s.setTrip);

  const [step, setStep] = useState<Step>(pickup && dropoff ? 'ride' : 'locations');
  // Tap-to-place on the map: 'pickup' | 'destination' | null (null = map taps inert)
  const [mapPickMode, setMapPickMode] = useState<'pickup' | 'destination' | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchTarget, setSearchTarget] = useState<LocationField>('destination');

  // Multi-stop (up to 2 intermediate stops). Null = slot being added.
  const [stops, setStops] = useState<Array<Location | null>>([]);
  const validStops = stops.filter((s): s is Location => s !== null);
  const stopsKey = validStops.map((s) => `${s.latitude},${s.longitude}`).join('|');

  // Ride options
  const [vehicleType, setVehicleType] = useState<VehicleType>('ECONOMY');
  const [estimates, setEstimates] = useState<Partial<Record<VehicleType, EstimateResult>>>({});
  const [estimating, setEstimating] = useState(false);

  // Confirm
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [promoInput, setPromoInput] = useState('');
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoState, setPromoState] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [promoMsg, setPromoMsg] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { matchFailureReason } = useLocalSearchParams<{ matchFailureReason?: string }>();
  const [matchError] = useState<string | null>(
    matchFailureReason ? `No driver found (${matchFailureReason}). Try again.` : null,
  );

  // Scheduled rides: 'now' = ASAP, 'later' = book 1h–7d ahead.
  const [when, setWhen] = useState<ScheduleWhen>('now');
  const [laterText, setLaterText] = useState('');

  // Route geometry for the map polyline (decoded from /maps/route).
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  // Signature of the last-committed route — avoids re-setting a new array
  // identity (and thus re-running the map polyline effect) when a refinement
  // re-renders the screen with an identical route.
  const routeSigRef = useRef('');

  // Imperative map handle: recenter / zoom tools.
  const mapRef = useRef<MapView>(null);

  const hasLocations = pickup !== null && dropoff !== null;

  // Seed the pickup on entry from the REAL device position (shared hook).
  // Audit 2026-12-23: this used to fall back to an Algiers demo centre when
  // GPS was slow or denied, silently booking the ride from the wrong city.
  // Now nothing is seeded until a real fix exists; the screen shows an
  // explicit unavailable state and the confirm step stays blocked.
  const { coords: riderCoords, status: locStatus } = useCurrentLocation();
  const locMessage = locationUnavailableMessage(locStatus);
  const pickupSeededRef = useRef(false);
  useEffect(() => {
    if (pickupSeededRef.current || pickup !== null || !riderCoords) return;
    pickupSeededRef.current = true;
    const next: Location = { ...riderCoords, address: 'Position actuelle' };
    setPickup(next);
    // Refine the label in the background; a slow geocoder never blocks booking.
    void (async () => {
      try {
        const res = await apiRequest<{ reverse: { displayName: string } }>(
          `/maps/geocode?lat=${next.latitude}&lon=${next.longitude}&reverse=1`,
        );
        const name = res.ok ? res.data.reverse?.displayName : '';
        // The degraded reverse geocoder returns a bare "lat, lon" label.
        if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
          setPickup({ ...next, address: name });
        }
      } catch {
        /* non-fatal - the pickup stays usable with the generic label */
      }
    })();
  }, [riderCoords, pickup, setPickup]);
  const selectedEstimate = estimates[vehicleType];

  // --- Fare estimates for all vehicle types (re-run when locations change) ---
  const estimateKey =
    pickup && dropoff
      ? `${pickup.latitude},${pickup.longitude}|${dropoff.latitude},${dropoff.longitude}|${stopsKey}`
      : null;
  const lastEstimatedKey = useRef<string | null>(null);

  const fetchEstimates = useCallback(async () => {
    if (!pickup || !dropoff) return;
    setEstimating(true);
    const body = {
      pickupLat: pickup.latitude,
      pickupLng: pickup.longitude,
      destinationLat: dropoff.latitude,
      destinationLng: dropoff.longitude,
      ...(validStops.length > 0
        ? { stops: validStops.map((s) => ({ lat: s.latitude, lng: s.longitude })) }
        : {}),
    };
    const settled = await Promise.allSettled(
      VEHICLE_TYPES.map((vt) =>
        apiRequest<EstimateResult>('/pricing/estimate', {
          method: 'POST',
          body: { ...body, vehicleType: vt },
        }),
      ),
    );
    const next: Partial<Record<VehicleType, EstimateResult>> = {};
    settled.forEach((res, i) => {
      const vt = VEHICLE_TYPES[i];
      if (vt === undefined) return;
      if (res.status === 'fulfilled' && res.value.ok) {
        next[vt] = res.value.data;
      }
    });
    setEstimates(next);
    setEstimating(false);
  }, [pickup, dropoff, stopsKey]);

  useEffect(() => {
    if (estimateKey && estimateKey !== lastEstimatedKey.current) {
      lastEstimatedKey.current = estimateKey;
      void fetchEstimates();
    }
  }, [estimateKey, fetchEstimates]);

  // --- Drivable route geometry for the map polyline -----------------------
  // Fetches OSRM geometry via /maps/route and decodes it. Falls back to a
  // straight pickup→dropoff line if routing is unavailable so the map still
  // shows the trip span.
  useEffect(() => {
    let cancelled = false;
    if (!pickup || !dropoff) {
      routeSigRef.current = '';
      setRouteCoords([]);
      return;
    }
    const from = pickup;
    const to = dropoff;
    const via = validStops.map((s) => ({ latitude: s.latitude, longitude: s.longitude }));
    const straightLine: LatLng[] = [
      { latitude: from.latitude, longitude: from.longitude },
      ...via,
      { latitude: to.latitude, longitude: to.longitude },
    ];
    const commit = (coords: LatLng[]) => {
      const sig = coords.map((c) => `${c.latitude.toFixed(5)},${c.longitude.toFixed(5)}`).join('|');
      if (routeSigRef.current === sig) return;
      routeSigRef.current = sig;
      setRouteCoords(coords);
    };
    apiRequest<{ geometry?: string }>('/maps/route', {
      method: 'POST',
      body: {
        fromLat: from.latitude,
        fromLon: from.longitude,
        toLat: to.latitude,
        toLon: to.longitude,
        ...(via.length > 0 ? { via: via.map((v) => ({ lat: v.latitude, lon: v.longitude })) } : {}),
      },
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data.geometry) {
          const decoded = decodePolylineToLatLngs(res.data.geometry);
          commit(decoded.length >= 2 ? decoded : straightLine);
        } else {
          commit(straightLine);
        }
      })
      .catch(() => {
        if (!cancelled) commit(straightLine);
      });
    return () => {
      cancelled = true;
    };
  }, [pickup, dropoff, stopsKey]);

  // --- Location search handling ---
  const openSearch = (field: LocationField) => {
    setSearchTarget(field);
    setSearchVisible(true);
  };

  const handlePick = (field: LocationField, loc: LocationSelection) => {
    const next: Location = { latitude: loc.latitude, longitude: loc.longitude, address: loc.address };
    const stopIdx = stopIndexOf(field);
    if (stopIdx !== null) {
      setStops((prev) => {
        const updated = [...prev];
        updated[stopIdx] = next;
        return updated;
      });
    } else if (field === 'pickup') setPickup(next);
    else setDropoff(next);
    // Reset promo + estimates context when the route changes.
    setPromoCode(null);
    setPromoDiscount(0);
    setPromoState('idle');
    setPromoMsg(null);
  };

  // Multi-stop slot management (max 2).
  const addStop = () => {
    if (stops.length >= MAX_STOPS) return;
    const next = [...stops, null] as Array<Location | null>;
    setStops(next);
    openSearch(`stop-${next.length - 1}`);
  };

  const removeStop = (idx: number) => {
    setStops((prev) => prev.filter((_, i) => i !== idx));
    // Reset promo + estimates context when the route changes.
    setPromoCode(null);
    setPromoDiscount(0);
    setPromoState('idle');
    setPromoMsg(null);
  };

  // Recenter on the device position and make it the pickup.
  const locateMe = async () => {
    try {
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return;
      // Explicit press: prefer a FRESH fix (bounded), fall back to last known.
      const pos =
        (await Promise.race([
          ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ])) ?? (await ExpoLocation.getLastKnownPositionAsync());
      if (!pos) return;
      const next = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        address: 'Position actuelle',
      };
      // The MapView is controlled by `region`; an imperative animate would be
      // snapped back on the next render. Park an override region instead.
      setCameraOverride({ ...next, latitudeDelta: 0.02, longitudeDelta: 0.02 });
      handlePick('pickup', next);
      mapRef.current?.animateToRegion(
        { ...next, latitudeDelta: 0.02, longitudeDelta: 0.02 },
        600,
      );
      const res = await apiRequest<{ reverse: { displayName: string } }>(
        `/maps/geocode?lat=${next.latitude}&lon=${next.longitude}&reverse=1`,
      );
      const name = res.ok ? res.data.reverse?.displayName : '';
      if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
        handlePick('pickup', { ...next, address: name });
      }
    } catch {
      /* GPS unavailable — keep the current pickup */
    }
  };

  // Dragging a pin on the map moves that field (Uber-style pickup editing).
  const refineAddress = async (
    field: LocationField,
    coordinate: { latitude: number; longitude: number },
  ) => {
    try {
      const res = await apiRequest<{ reverse: { displayName: string } }>(
        `/maps/geocode?lat=${coordinate.latitude}&lon=${coordinate.longitude}&reverse=1`,
      );
      const name = res.ok ? res.data.reverse?.displayName : '';
      if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
        handlePick(field, { ...coordinate, address: name });
      }
    } catch {
      /* keep the fallback label */
    }
  };

  const handlePinDragEnd =
    (field: LocationField) =>
    (event: { nativeEvent?: { coordinate?: { latitude: number; longitude: number } } }) => {
      const coord = event?.nativeEvent?.coordinate;
      if (!coord) return;
      handlePick(field, {
        latitude: coord.latitude,
        longitude: coord.longitude,
        address: 'Pinned location',
      });
      void refineAddress(field, coord);
    };

  // ── Map tap → place pickup/dropoff pin (reverse-geocoded label) ────────
  const onMapPress = async (e: unknown) => {
    const coord = (e as { nativeEvent?: { coordinate?: { latitude?: number; longitude?: number } } })
      ?.nativeEvent?.coordinate;
    if (!coord || typeof coord.latitude !== 'number' || typeof coord.longitude !== 'number') return;
    // An explicit "pick on map" mode wins; otherwise a bare tap fills the next
    // empty field (destination first) so tapping the map always responds.
    const mode = mapPickMode ?? (!dropoff ? 'destination' : !pickup ? 'pickup' : null);
    if (!mode) return;
    if (mapPickMode) setMapPickMode(null);
    // Pin appears instantly; the address label is refined in the background
    // so a slow/degradaed geocoder never blocks the tap.
    handlePick(mode, { latitude: coord.latitude, longitude: coord.longitude, address: 'Pinned location' });
    try {
      const res = await apiRequest<{ reverse: { displayName: string } }>(
        `/maps/geocode?lat=${coord.latitude}&lon=${coord.longitude}&reverse=1`,
      );
      const name = res.ok ? res.data.reverse?.displayName : '';
      // The degraded reverse geocoder returns a bare "lat, lon" label —
      // keep the friendly fallback instead.
      if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
        handlePick(mode, { latitude: coord.latitude, longitude: coord.longitude, address: name });
      }
    } catch {
      // Non-fatal — the pin is already placed with the fallback label.
    }
  };

  // --- Step navigation ---
  const goNext = () => {
    const idx = STEP_ORDER.indexOf(step);
    const nextStep = STEP_ORDER[idx + 1];
    if (nextStep) setStep(nextStep);
  };

  const goBack = () => {
    const idx = STEP_ORDER.indexOf(step);
    if (idx === 0) {
      router.back();
      return;
    }
    const prevStep = STEP_ORDER[idx - 1];
    if (prevStep) setStep(prevStep);
  };

  // --- Promo validation ---
  const applyPromo = async () => {
    const code = promoInput.trim();
    if (code.length === 0 || !selectedEstimate) return;
    setPromoState('checking');
    setPromoMsg(null);
    if (!riderId) {
      setPromoState('invalid');
      setPromoMsg(t('auth.required'));
      return;
    }
    try {
      const res = await apiRequest<PromoValidateResponse>('/pricing/promo/validate', {
        method: 'POST',
        body: {
          code,
          userId: riderId,
          tripFare: selectedEstimate.fareEstimate,
          vehicleType,
        },
      });
      if (res.ok && res.data.valid) {
        setPromoCode(res.data.code ?? code.toUpperCase());
        setPromoDiscount(res.data.discountApplied ?? 0);
        setPromoState('valid');
        setPromoMsg(null);
      } else {
        setPromoCode(null);
        setPromoDiscount(0);
        setPromoState('invalid');
        setPromoMsg(res.data.message ?? res.error ?? 'Invalid promo code');
      }
    } catch (e: unknown) {
      setPromoCode(null);
      setPromoDiscount(0);
      setPromoState('invalid');
      setPromoMsg(e instanceof Error ? e.message : 'Could not validate code');
    }
  };

  const clearPromo = () => {
    setPromoInput('');
    setPromoCode(null);
    setPromoDiscount(0);
    setPromoState('idle');
    setPromoMsg(null);
  };

  // --- Submit trip ---
  const applyTripResponse = (data: TripResponse, estimate: typeof selectedEstimate) => {
    const t = data.trip;
    setTrip({
      tripId: t.id,
      status: 'searching',
      ...(t.scheduledFor ? { scheduledFor: t.scheduledFor } : {}),
      pickup: { latitude: t.pickupLat, longitude: t.pickupLng, address: t.pickupAddress },
      dropoff: {
        latitude: t.destinationLat,
        longitude: t.destinationLng,
        address: t.destinationAddress,
      },
      fareEstimate: {
        currency: estimate?.currency ?? 'DZD',
        baseFare: 0,
        distanceFare: 0,
        timeFare: 0,
        surgeMultiplier: data.fare.surge,
        total: data.fare.estimate,
        estimatedDuration: t.estimatedDurationSec ?? estimate?.estimatedDurationSec ?? 0,
        estimatedDistance: estimate?.distanceMeters ?? 0,
      },
    });
    router.replace('/(tabs)/trip-tracking');
  };

  const confirmRide = async () => {
    if (!pickup || !dropoff) return;
    setSubmitting(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        pickupLat: pickup.latitude,
        pickupLng: pickup.longitude,
        pickupAddress: pickup.address ?? 'Current Location',
        destinationLat: dropoff.latitude,
        destinationLng: dropoff.longitude,
        destinationAddress: dropoff.address ?? 'Destination',
        vehicleType,
        paymentMethod,
        ...(validStops.length > 0
          ? {
            stops: validStops.map((s) => ({
              lat: s.latitude,
              lng: s.longitude,
              address: s.address ?? 'Stop',
            })),
          }
          : {}),
      };
      if (promoCode) body.promoCode = promoCode;

      // Scheduled (Later) flow: parse + window-check client-side, then send ISO.
      let scheduledFor: string | null = null;
      if (when === 'later') {
        const at = parseLaterText(laterText);
        if (!at) {
          setError('Enter pickup time as YYYY-MM-DD HH:mm');
          return;
        }
        const diff = at.getTime() - Date.now();
        if (diff < SCHEDULE_MIN_LEAD_MS || diff > SCHEDULE_MAX_AHEAD_MS) {
          setError(SCHEDULE_WINDOW_MSG);
          return;
        }
        scheduledFor = at.toISOString();
        body.scheduledFor = scheduledFor;
      }

      // Rollback (audit 2026-12-25 F04): cancel only a server-cancellable
      // previous trip; otherwise clear the local cache unconditionally so a
      // dead/uncancellable snapshot can never block the next request.
      let preCancelFailed = false;
      const previous = useTripStore.getState().currentTrip;
      if (previous) {
        const cancelRes = await apiRequest(`/trips/${previous.tripId}/cancel`, {
          method: 'POST',
          body: { reason: 'Rider re-requested' },
        });
        if (!cancelRes.ok) preCancelFailed = true;
        useTripStore.getState().clearTrip();
      }

      let lastError = 'Failed to request ride';
      let created = false;
      for (let attempt = 0; attempt < 4 && !created; attempt++) {
        const res = await apiRequest<TripResponse>('/trips', { method: 'POST', body });
        if (res.ok) {
          applyTripResponse(res.data, selectedEstimate);
          created = true;
          break;
        }
        lastError = res.error ?? 'Failed to request ride';
        // 409 ACTIVE_TRIP_EXISTS: clear stale server state, then retry up to 3 times.
        if (res.status === 409 && res.error === 'ACTIVE_TRIP_EXISTS' && attempt < 3) {
          await useTripStore.getState().resetTripState();
          continue;
        }
        break;
      }
      if (!created) {
        if (preCancelFailed && lastError === 'Failed to request ride') {
          lastError = "Une course est déjà en cours - terminez-la ou annulez-la avant d'en demander une autre.";
        }
        setError(lastError);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to request ride');
    } finally {
      setSubmitting(false);
    }
  };

  // Temporary camera override for the recenter button: the MapView is
  // controlled by `mapRegion`, so imperative moves are snapped back unless the
  // override feeds the prop. It clears after a few seconds so the map returns
  // to fitting the route.
  const [cameraOverride, setCameraOverride] = useState<Region | null>(null);
  useEffect(() => {
    if (!cameraOverride) return;
    const timer = setTimeout(() => setCameraOverride(null), 8000);
    return () => clearTimeout(timer);
  }, [cameraOverride]);

  const mapRegion =
    cameraOverride ??
    (routeCoords.length >= 2
      ? regionForCoords(routeCoords)
      : pickup
        ? regionFor(pickup, dropoff, validStops)
        : null);

  return (
    <View className="flex-1 bg-surface-background">
      {/* --- Map --- */}
      <View className="flex-1">
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          {...(mapRegion ? { region: mapRegion } : {})}
          showsUserLocation
          onPress={onMapPress}
        >
          {pickup && (
            <Marker
              identifier="pickup"
              coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }}
              title="Pickup"
              pinColor="#FB2576"
              draggable
              onDragEnd={handlePinDragEnd('pickup')}
            />
          )}
          {dropoff && (
            <Marker
              identifier="destination"
              coordinate={{ latitude: dropoff.latitude, longitude: dropoff.longitude }}
              title="Destination"
              pinColor="#FF5A6E"
              draggable
              onDragEnd={handlePinDragEnd('destination')}
            />
          )}
          {validStops.map((s, i) => (
            <Marker
              key={`stop-${i}`}
              identifier={`stop-${i}`}
              coordinate={{ latitude: s.latitude, longitude: s.longitude }}
              title={`Stop ${i + 1}`}
              pinColor="#FFB020"
              draggable
              onDragEnd={handlePinDragEnd(`stop-${i}`)}
            />
          ))}
          {routeCoords.length >= 2 && (
            <Polyline coordinates={routeCoords} strokeColor="#FB2576" strokeWidth={5} />
          )}
        </MapView>

        {/* Map tools: recenter on GPS + zoom, and the live ETA readout. */}
        <MapControls mapRef={mapRef} onLocate={() => void locateMe()} bottom={16} inset={16} />
        {!pickup && (
          <View
            className="rounded-xl bg-surface-card px-4 py-2"
            style={{ position: 'absolute', top: 110, left: 16, right: 16 }}
          >
            <Text className="text-bodySmall text-text-primary text-center">
              {locMessage ?? 'Localisation en cours…'}
            </Text>
          </View>
        )}
        {selectedEstimate && step !== 'locations' && (
          <MapEtaPill
            label={`~${Math.max(1, Math.round(selectedEstimate.estimatedDurationSec / 60))} min`}
            detail={`${(selectedEstimate.distanceMeters / 1000).toFixed(1)} km`}
            style={{ position: 'absolute', left: 16, bottom: 16 }}
          />
        )}

        {/* Back button */}
        <View className="absolute top-12 left-0 right-0 px-lg flex-row items-center">
          <TouchableOpacity
            className="w-10 h-10 rounded-full bg-surface-card items-center justify-center shadow-map border border-border"
            onPress={goBack}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-back" size={20} color="#17121C" />
          </TouchableOpacity>
        </View>

        {/* Map tap-to-place selectors (locations step) */}
        {step === 'locations' && (
          <View className="absolute top-24 left-0 right-0 px-lg">
            <View className="flex-row gap-sm">
              <TouchableOpacity
                className={`flex-1 rounded-full px-md py-sm border flex-row items-center justify-center gap-xs ${
                  mapPickMode === 'pickup'
                    ? 'bg-brand-primary border-brand-primary'
                    : 'bg-surface-card border-border'
                }`}
                onPress={() => setMapPickMode(mapPickMode === 'pickup' ? null : 'pickup')}
                activeOpacity={0.8}
              >
                <Ionicons name="location" size={14} color={mapPickMode === 'pickup' ? '#FFFFFF' : '#FB2576'} />
                <Text className={`text-caption font-semibold ${mapPickMode === 'pickup' ? 'text-text-inverse' : 'text-text-primary'}`}>
                  {t('map.setPickup')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                className={`flex-1 rounded-full px-md py-sm border flex-row items-center justify-center gap-xs ${
                  mapPickMode === 'destination'
                    ? 'bg-brand-danger border-brand-danger'
                    : 'bg-surface-card border-border'
                }`}
                onPress={() => setMapPickMode(mapPickMode === 'destination' ? null : 'destination')}
                activeOpacity={0.8}
              >
                <Ionicons name="flag" size={14} color={mapPickMode === 'destination' ? '#FFFFFF' : '#FF5A6E'} />
                <Text className={`text-caption font-semibold ${mapPickMode === 'destination' ? 'text-text-inverse' : 'text-text-primary'}`}>
                  {t('map.setDropoff')}
                </Text>
              </TouchableOpacity>
            </View>
            {mapPickMode && (
              <View className="mt-sm bg-surface-card/95 rounded-full px-md py-xs self-center border border-border">
                <Text className="text-caption text-text-secondary">
                  {mapPickMode === 'pickup' ? t('map.tapPickup') : t('map.tapDropoff')}
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* --- Bottom sheet --- */}
      <View
        className="bg-surface-card rounded-t-xl shadow-lg border-t border-border pt-md pb-xl px-lg"
        style={{ maxHeight: '50%' }}
      >
        {/* Drag handle */}
        <View className="items-center mb-md">
          <View className="w-10 h-1 rounded-full bg-border" />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {/* Step indicator */}
        <StepIndicator step={step} />

        {step === 'locations' && (
          <LocationsStep
            pickup={pickup}
            dropoff={dropoff}
            stops={stops}
            onEditPickup={() => openSearch('pickup')}
            onEditDestination={() => openSearch('destination')}
            onEditStop={(i) => openSearch(`stop-${i}`)}
            onAddStop={addStop}
            onRemoveStop={removeStop}
            onNext={goNext}
            canContinue={hasLocations}
          />
        )}

        {step === 'ride' && (
          <RideStep
            estimates={estimates}
            estimating={estimating}
            selected={vehicleType}
            onSelect={setVehicleType}
            onNext={goNext}
          />
        )}

        {step === 'confirm' && (
          <ConfirmStep
            estimate={selectedEstimate ?? null}
            paymentMethod={paymentMethod}
            onPaymentChange={setPaymentMethod}
            promoInput={promoInput}
            onPromoChange={(v) => {
              setPromoInput(v);
              if (promoState !== 'idle') {
                setPromoState('idle');
                setPromoMsg(null);
              }
            }}
            promoState={promoState}
            promoMsg={promoMsg}
            promoDiscount={promoDiscount}
            onApplyPromo={applyPromo}
            onClearPromo={clearPromo}
            when={when}
            onWhenChange={setWhen}
            laterText={laterText}
            onLaterTextChange={setLaterText}
            submitting={submitting}
            error={error}
            matchError={matchError}
            onConfirm={confirmRide}
          />
        )}
        </ScrollView>
      </View>

      {/* --- Location search overlay --- */}
      <LocationSearchSheet
        visible={searchVisible}
        target={searchTarget}
        initialPickup={pickup}
        initialDestination={dropoff}
        initialStops={stops}
        onPick={handlePick}
        onClose={() => setSearchVisible(false)}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step indicator
// ---------------------------------------------------------------------------

function StepIndicator({ step }: { step: Step }) {
  const { t } = useI18n();
  const labels: Record<Step, string> = {
    locations: t('neg.route'),
    ride: t('ride.choose'),
    confirm: t('common.confirm'),
  };
  const activeIdx = STEP_ORDER.indexOf(step);
  return (
    <View className="flex-row items-center mb-lg">
      {STEP_ORDER.map((s, i) => {
        const done = i < activeIdx;
        const active = i === activeIdx;
        return (
          <View key={s} className="flex-row items-center flex-1">
            <View
              className={`w-6 h-6 rounded-full items-center justify-center ${
                active || done ? 'bg-brand-primary' : 'bg-surface-input'
              }`}
            >
              {done ? (
                <Ionicons name="checkmark" size={14} color="#FFFFFF" />
              ) : (
                <Text
                  className={`text-caption ${active ? 'text-brand-ink' : 'text-text-tertiary'}`}
                >
                  {i + 1}
                </Text>
              )}
            </View>
            {i < STEP_ORDER.length - 1 && (
              <View className={`flex-1 h-0.5 mx-xs ${done ? 'bg-brand-primary' : 'bg-border'}`} />
            )}
          </View>
        );
      })}
      <Text className="text-caption text-text-tertiary ml-md">{labels[step]}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step 1 — Locations
// ---------------------------------------------------------------------------

interface LocationsStepProps {
  pickup: Location | null;
  dropoff: Location | null;
  stops: Array<Location | null>;
  onEditPickup: () => void;
  onEditDestination: () => void;
  onEditStop: (idx: number) => void;
  onAddStop: () => void;
  onRemoveStop: (idx: number) => void;
  onNext: () => void;
  canContinue: boolean;
}

function LocationsStep({
  pickup,
  dropoff,
  stops,
  onEditPickup,
  onEditDestination,
  onEditStop,
  onAddStop,
  onRemoveStop,
  onNext,
  canContinue,
}: LocationsStepProps) {
  const { t } = useI18n();
  return (
    <View>
      <Text className="text-heading3 text-text-primary mb-md">{t('ride.confirmTrip')}</Text>
      <Text className="text-caption text-text-tertiary mb-md">
        Tap the map or drag a pin to fine-tune pickup, stops and drop-off.
      </Text>

      <View className="bg-surface-background rounded-lg border border-border p-md mb-lg">
        <TouchableOpacity className="flex-row items-center py-sm" onPress={onEditPickup} activeOpacity={0.7}>
          <View className="w-6 items-center mr-md">
            <View className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
          </View>
          <View className="flex-1">
            <Text className="text-caption text-text-tertiary">{t('ride.pickup').toUpperCase()}</Text>
            <Text className="text-body text-text-primary" numberOfLines={1}>
              {pickup?.address ?? t('ride.pickup')}
            </Text>
          </View>
          <Ionicons name="pencil-outline" size={16} color="#8C8294" />
        </TouchableOpacity>

        {/* Intermediate stops (up to 2) */}
        {stops.map((stop, i) => (
          <View key={`stop-row-${i}`}>
            <View className="ml-3 border-b border-border" />
            <View className="flex-row items-center py-sm">
              <View className="w-6 items-center mr-md">
                <View className="w-2.5 h-2.5 rounded-full bg-brand-accent" />
              </View>
              <TouchableOpacity className="flex-1" onPress={() => onEditStop(i)} activeOpacity={0.7}>
                <Text className="text-caption text-text-tertiary">STOP {i + 1}</Text>
                <Text className="text-body text-text-primary" numberOfLines={1}>
                  {stop?.address ?? 'Tap to set stop'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => onRemoveStop(i)} activeOpacity={0.7} hitSlop={8}>
                <Ionicons name="close-circle-outline" size={18} color="#8C8294" />
              </TouchableOpacity>
            </View>
          </View>
        ))}

        <View className="ml-3 border-b border-border" />

        <TouchableOpacity className="flex-row items-center py-sm" onPress={onEditDestination} activeOpacity={0.7}>
          <View className="w-6 items-center mr-md">
            <View className="w-2.5 h-2.5 rounded-sm bg-brand-danger" />
          </View>
          <View className="flex-1">
            <Text className="text-caption text-text-tertiary">{t('ride.destination').toUpperCase()}</Text>
            <Text className="text-body text-text-primary" numberOfLines={1}>
              {dropoff?.address ?? t('home.whereTo')}
            </Text>
          </View>
          <Ionicons name="pencil-outline" size={16} color="#8C8294" />
        </TouchableOpacity>
      </View>

      {stops.length < MAX_STOPS && (
        <TouchableOpacity
          className="rounded-md py-md items-center border border-dashed border-brand-primary mb-md flex-row justify-center"
          onPress={onAddStop}
          activeOpacity={0.7}
        >
          <Ionicons name="add-circle-outline" size={18} color="#FB2576" />
          <Text className="text-button text-brand-primary ml-xs">Add stop</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        className={`rounded-md py-lg items-center ${canContinue ? 'bg-brand-primary' : 'bg-brand-primary/40'}`}
        onPress={onNext}
        disabled={!canContinue}
        activeOpacity={0.8}
      >
        <Text className="text-button text-brand-ink">{t('ride.seeOptions')}</Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Ride options
// ---------------------------------------------------------------------------

interface RideStepProps {
  estimates: Partial<Record<VehicleType, EstimateResult>>;
  estimating: boolean;
  selected: VehicleType;
  onSelect: (vt: VehicleType) => void;
  onNext: () => void;
}

function RideStep({ estimates, estimating, selected, onSelect, onNext }: RideStepProps) {
  const { t } = useI18n();
  const selectedEstimate = estimates[selected];
  return (
    <View>
      <Text className="text-heading3 text-text-primary mb-md">{t('ride.choose')}</Text>

      <ScrollView style={{ maxHeight: 300 }} nestedScrollEnabled>
        {VEHICLE_META.map((meta) => {
          const est = estimates[meta.type];
          const active = selected === meta.type;
          return (
            <TouchableOpacity
              key={meta.type}
              className={`flex-row items-center rounded-lg border p-md mb-sm ${
                active ? 'border-brand-primary bg-brand-primary/5' : 'border-border bg-surface-background'
              }`}
              onPress={() => onSelect(meta.type)}
              activeOpacity={0.7}
            >
              <View
                className={`w-12 h-12 rounded-lg items-center justify-center mr-md ${
                  active ? 'bg-brand-primary/15' : 'bg-surface-input'
                }`}
              >
                <Ionicons name={meta.icon} size={26} color={active ? '#FB2576' : '#675D6D'} />
              </View>
              <View className="flex-1">
                <View className="flex-row items-center">
                  <Text className="text-body text-text-primary">{meta.label}</Text>
                  <Text className="text-caption text-text-tertiary ml-sm">{meta.seats} {t('shared.seats')}</Text>
                </View>
                <Text className="text-caption text-text-tertiary" numberOfLines={1}>
                  {t(meta.blurbKey)}
                </Text>
                {est && est.estimatedDurationSec > 0 && (
                  <Text className="text-caption text-text-secondary mt-xs">
                    ~{Math.max(1, Math.round(est.estimatedDurationSec / 60))} min
                  </Text>
                )}
              </View>
              <View className="items-end">
                {est ? (
                  <>
                    <Text className="text-body text-text-primary">{fmtMoney(est.fareEstimate)}</Text>
                    {est.surgeMultiplier > 1 && (
                      <View className="bg-brand-accent/15 rounded-sm px-sm mt-xs">
                        <Text className="text-overline text-brand-accent">
                          {est.surgeMultiplier.toFixed(1)}x
                        </Text>
                      </View>
                    )}
                  </>
                ) : estimating ? (
                  <ActivityIndicator color="#FB2576" />
                ) : (
                  <Text className="text-caption text-text-disabled">—</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {estimating && (
        <Text className="text-caption text-text-tertiary text-center mt-sm">
          {t('common.loading')}
        </Text>
      )}

      <TouchableOpacity
        className={`rounded-md py-lg items-center mt-md ${
          selectedEstimate ? 'bg-brand-primary' : 'bg-brand-primary/40'
        }`}
        onPress={onNext}
        disabled={!selectedEstimate}
        activeOpacity={0.8}
      >
        <Text className="text-button text-brand-ink">
          {selectedEstimate
            ? `${t('driver.continue')} · ${fmtMoney(selectedEstimate.fareEstimate)}`
            : t('ride.choose')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step 3 — Confirm & pay
// ---------------------------------------------------------------------------

interface ConfirmStepProps {
  estimate: EstimateResult | null;
  paymentMethod: PaymentMethod;
  onPaymentChange: (pm: PaymentMethod) => void;
  promoInput: string;
  onPromoChange: (v: string) => void;
  promoState: 'idle' | 'checking' | 'valid' | 'invalid';
  promoMsg: string | null;
  promoDiscount: number;
  onApplyPromo: () => void;
  onClearPromo: () => void;
  when: ScheduleWhen;
  onWhenChange: (w: ScheduleWhen) => void;
  laterText: string;
  onLaterTextChange: (v: string) => void;
  submitting: boolean;
  error: string | null;
  matchError?: string | null;
  onConfirm: () => void;
}

function ConfirmStep({
  estimate,
  paymentMethod,
  onPaymentChange,
  promoInput,
  onPromoChange,
  promoState,
  promoMsg,
  promoDiscount,
  onApplyPromo,
  onClearPromo,
  when,
  onWhenChange,
  laterText,
  onLaterTextChange,
  submitting,
  error,
  matchError,
  onConfirm,
}: ConfirmStepProps) {
  const { t } = useI18n();
  const total = estimate ? Math.max(0, estimate.fareEstimate - promoDiscount) : 0;

  return (
    <ScrollView nestedScrollEnabled>
      <Text className="text-heading3 text-text-primary mb-md">{t('ride.confirm')}</Text>

      {/* Payment method */}
      <Text className="text-overline text-text-tertiary mb-sm">{t('payment.method').toUpperCase()}</Text>
      <View className="flex-row mb-lg">
        {PAYMENT_METHODS.map((pm) => {
          const active = paymentMethod === pm;
          const icon = pm === 'CASH' ? 'cash-outline' : 'wallet-outline';
          return (
            <TouchableOpacity
              key={pm}
              className={`flex-1 flex-row items-center justify-center rounded-lg border py-md mr-sm ${
                active ? 'border-brand-primary bg-brand-primary/5' : 'border-border bg-surface-background'
              }`}
              onPress={() => onPaymentChange(pm)}
              activeOpacity={0.7}
            >
              <Ionicons name={icon} size={18} color={active ? '#FB2576' : '#675D6D'} />
              <Text
                className={`text-bodySmall ml-sm ${active ? 'text-brand-primary' : 'text-text-secondary'}`}
              >
                {pm === 'CASH' ? t('payment.cash') : t('payment.wallet')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Promo code */}
      <Text className="text-overline text-text-tertiary mb-sm">{t('ride.promo')}</Text>
      {promoState === 'valid' ? (
        <View className="flex-row items-center bg-brand-secondary/10 border border-brand-secondary rounded-lg px-md py-md mb-lg">
          <Ionicons name="pricetag" size={18} color="#0E9F7B" />
          <View className="flex-1 ml-md">
            <Text className="text-bodySmall text-brand-secondary">
              {t('ride.promoDiscount')} — -{fmtMoney(promoDiscount)}
            </Text>
          </View>
          <TouchableOpacity onPress={onClearPromo} activeOpacity={0.7}>
            <Ionicons name="close-circle" size={20} color="#0E9F7B" />
          </TouchableOpacity>
        </View>
      ) : (
        <View className="mb-sm">
          <View className="flex-row items-center">
            <View className="flex-1 bg-surface-background rounded-lg border border-border px-md py-md mr-sm">
              <TextInput
                className="text-bodySmall text-text-primary"
                placeholder={t('ride.enterCode')}
                placeholderTextColor="#8C8294"
                value={promoInput}
                onChangeText={onPromoChange}
                autoCapitalize="characters"
              />
            </View>
            <TouchableOpacity
              className="rounded-lg bg-surface-input px-lg py-md"
              onPress={onApplyPromo}
              disabled={promoInput.trim().length === 0 || promoState === 'checking' || !estimate}
              activeOpacity={0.7}
            >
              {promoState === 'checking' ? (
                <ActivityIndicator color="#FB2576" />
              ) : (
                <Text className="text-button text-brand-primary">{t('ride.apply')}</Text>
              )}
            </TouchableOpacity>
          </View>
          {promoState === 'invalid' && promoMsg && (
            <Text className="text-caption text-brand-danger mt-sm">{promoMsg}</Text>
          )}
        </View>
      )}

      {/* Fare breakdown */}
      {estimate && (
        <View className="bg-surface-background rounded-lg border border-border p-md mb-lg mt-md">
          <Text className="text-overline text-text-tertiary mb-sm">{t('ride.breakdown').toUpperCase()}</Text>
          {estimate.breakdown.map((item, i) => (
            <View key={`${item.label}-${i}`} className="flex-row justify-between py-xs">
              <Text className="text-bodySmall text-text-secondary">{item.label}</Text>
              <Text className="text-bodySmall text-text-primary">{fmtMoney(item.amount)}</Text>
            </View>
          ))}
          {estimate.surgeMultiplier > 1 && (
            <View className="flex-row justify-between py-xs">
              <Text className="text-bodySmall text-brand-accent">
                {t('trip.breakdown.surge')} ({estimate.surgeMultiplier.toFixed(1)}x)
              </Text>
              <Text className="text-bodySmall text-brand-accent">{t('ride.included')}</Text>
            </View>
          )}
          {promoDiscount > 0 && (
            <View className="flex-row justify-between py-xs">
              <Text className="text-bodySmall text-brand-secondary">{t('ride.promoDiscount')}</Text>
              <Text className="text-bodySmall text-brand-secondary">-{fmtMoney(promoDiscount)}</Text>
            </View>
          )}
          <View className="border-t border-border mt-sm pt-sm flex-row justify-between">
            <Text className="text-body text-text-primary">{t('ride.total')}</Text>
            <Text className="text-body text-text-primary">{fmtMoney(total)}</Text>
          </View>
        </View>
      )}

      {(error || matchError) && (
        <View className="bg-brand-danger/10 rounded-lg px-md py-md mb-md">
          <Text className="text-bodySmall text-brand-danger">{error ?? matchError}</Text>
        </View>
      )}

      {/* Schedule: Now / Later (segmented toggle above the request button) */}
      <Text className="text-overline text-text-tertiary mb-sm">WHEN</Text>
      <View className="flex-row rounded-lg border border-border bg-surface-background p-xs mb-md">
        {(['now', 'later'] as const).map((w) => {
          const active = when === w;
          return (
            <TouchableOpacity
              key={w}
              className={`flex-1 flex-row items-center justify-center rounded-md py-sm ${
                active ? 'bg-brand-primary' : 'bg-transparent'
              }`}
              onPress={() => onWhenChange(w)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={w === 'now' ? 'flash-outline' : 'time-outline'}
                size={16}
                color={active ? '#FFFFFF' : '#675D6D'}
              />
              <Text
                className={`text-bodySmall ml-xs ${active ? 'text-brand-ink' : 'text-text-secondary'}`}
              >
                {w === 'now' ? 'Now' : 'Later'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {when === 'later' && (
        <View className="bg-surface-background rounded-lg border border-border px-md py-md mb-md">
          <TextInput
            className="text-bodySmall text-text-primary"
            placeholder="YYYY-MM-DD HH:mm"
            placeholderTextColor="#8C8294"
            value={laterText}
            onChangeText={onLaterTextChange}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text className="text-caption text-text-tertiary mt-xs">
            Pickup must be 1 hour to 7 days ahead
          </Text>
        </View>
      )}

      <TouchableOpacity
        className={`rounded-md py-lg items-center ${submitting ? 'bg-brand-primaryDark' : 'bg-brand-primary'}`}
        onPress={onConfirm}
        disabled={submitting || !estimate}
        activeOpacity={0.85}
      >
        {submitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text className="text-button text-brand-ink">
            {estimate ? `${t('ride.confirm')} · ${fmtMoney(total)}` : t('ride.confirm')}
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}
