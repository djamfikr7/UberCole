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
 *     (the production backend has no driver-facing arrive/start; the dispatcher
 *     advances those states). sim-advance exists only when NODE_ENV !== production.
 *   - complete uses the real POST /trips/:id/complete.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import MapView, { PROVIDER_DEFAULT, Marker, Polyline } from 'react-native-maps';
import type { LatLng, Region } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';
import { decodePolylineToLatLngs } from '../../lib/polyline';

type TripPhase = 'TO_PICKUP' | 'ARRIVED' | 'IN_PROGRESS' | 'COMPLETED';

interface Trip {
  id: string;
  status: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  fareEstimate: string | number;
  baseFare?: string | number;
  distanceFare?: string | number;
  timeFare?: string | number;
  surgeFare?: string | number;
  distanceMeters?: number | null;
  estimatedDurationSec?: number | null;
  paymentMethod: string;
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

const GREEN = '#10B981';

function money(v: string | number | null | undefined): string {
  return `$${Number(v ?? 0).toFixed(2)}`;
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
  const lat = (trip.pickupLat + trip.destinationLat) / 2;
  const lng = (trip.pickupLng + trip.destinationLng) / 2;
  return {
    latitude: lat,
    longitude: lng,
    latitudeDelta: Math.max(Math.abs(trip.pickupLat - trip.destinationLat) * 1.6, 0.02),
    longitudeDelta: Math.max(Math.abs(trip.pickupLng - trip.destinationLng) * 1.6, 0.02),
  };
}

export default function ActiveTripScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [phase, setPhase] = useState<TripPhase>('TO_PICKUP');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [routeMeta, setRouteMeta] = useState<{ distanceMeters: number; durationSeconds: number } | null>(null);
  const [earning, setEarning] = useState<number | null>(null);
  const [waitSec, setWaitSec] = useState(0);
  const completedRef = useRef(false);

  // ── Poll for the driver's active trip ──────────────────────────────────
  const loadTrip = useCallback(async () => {
    try {
      const res = await api.get<ActiveResponse>('/api/v1/trips?status=active');
      const current = res.trips[0] ?? null;
      setTrip(current);
      if (current) {
        setPhase(phaseForStatus(current.status));
        if (current.status === 'COMPLETED' && !completedRef.current) {
          completedRef.current = true;
        }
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

  // ── Fetch drivable route geometry for the map ──────────────────────────
  useEffect(() => {
    if (!trip) return;
    let cancelled = false;
    const from =
      phase === 'IN_PROGRESS'
        ? { lat: trip.destinationLat, lon: trip.destinationLng } // best-effort: draw remaining leg
        : { lat: trip.pickupLat, lon: trip.pickupLng };
    const to = { lat: trip.destinationLat, lon: trip.destinationLng };
    if (phase !== 'IN_PROGRESS' && from.lat === to.lat && from.lon === to.lon) return;

    api
      .post<RouteInfo>('/api/v1/maps/route', {
        fromLat: from.lat,
        fromLon: from.lon,
        toLat: to.lat,
        toLon: to.lon,
      })
      .then((r) => {
        if (cancelled) return;
        setRoute(decodePolylineToLatLngs(r.geometry));
        setRouteMeta({ distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds });
      })
      .catch(() => {
        /* route is a progressive enhancement — fallback to straight-line pins */
      });
    return () => {
      cancelled = true;
    };
  }, [trip?.id, phase]);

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
  const advance = useCallback(
    async (status: 'ARRIVED' | 'IN_PROGRESS') => {
      if (!trip) return;
      setBusy(true);
      setError(null);
      try {
        await api.post(`/api/v1/trips/${trip.id}/sim-advance`, { status });
        setPhase(phaseForStatus(status));
        await loadTrip();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to update trip');
      } finally {
        setBusy(false);
      }
    },
    [trip, loadTrip],
  );

  const complete = useCallback(async () => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<CompleteResult>(`/api/v1/trips/${trip.id}/complete`);
      setEarning(res.payment.driverEarning ?? null);
      completedRef.current = true;
      setPhase('COMPLETED');
      setTrip(res.trip);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to complete trip');
    } finally {
      setBusy(false);
    }
  }, [trip]);

  const callRider = () => {
    const phone = trip?.rider?.phone;
    if (phone) void Linking.openURL(`tel:${phone}`);
  };

  // In-app trip chat: messages + in-app calls + AI assist (P06).
  const messageRider = () => {
    if (!trip) return;
    router.push({ pathname: '/(tabs)/trip-chat', params: { tripId: trip.id } });
  };

  const triggerSos = async () => {
    if (!trip) return;
    setError(null);
    try {
      await api.post('/api/v1/sos', {
        lat: trip.pickupLat,
        lng: trip.pickupLng,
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
        <MapView provider={PROVIDER_DEFAULT} initialRegion={regionForTrip(trip)} showsUserLocation>
          <Marker
            coordinate={{ latitude: trip.pickupLat, longitude: trip.pickupLng }}
            title="Pickup"
            pinColor="#0EA5E9"
          />
          <Marker
            coordinate={{ latitude: trip.destinationLat, longitude: trip.destinationLng }}
            title="Destination"
            pinColor="#EF4444"
          />
          {route ? <Polyline coordinates={route} strokeColor={GREEN} strokeWidth={5} /> : null}
        </MapView>
      </View>

      {/* Top status banner */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        {phase === 'TO_PICKUP' && (
          <View className="bg-brand-secondary rounded-lg px-lg py-md flex-row items-center justify-between shadow-md">
            <View className="flex-row items-center">
              <Ionicons name="navigate" size={18} color="#fff" />
              <Text className="text-button text-text-inverse ml-sm">{distanceKm.toFixed(1)} km</Text>
            </View>
            <Text className="text-bodySmall text-text-inverse">ETA {etaMin} min</Text>
          </View>
        )}
        {phase === 'ARRIVED' && (
          <View className="bg-status-warning rounded-lg px-lg py-md items-center shadow-md">
            <Text className="text-button text-text-inverse">Waiting for rider · {waitLabel}</Text>
          </View>
        )}
        {phase === 'IN_PROGRESS' && (
          <View className="bg-surface-card rounded-lg px-lg py-md flex-row items-center justify-between shadow-md">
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
                  {phase === 'IN_PROGRESS' ? trip.destinationAddress : trip.pickupAddress}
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
                <Ionicons name="chatbubble" size={18} color="#475569" />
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
              <ActionButton label="Start trip" color="bg-brand-secondary" busy={busy} onPress={() => void advance('IN_PROGRESS')} />
            )}
            {phase === 'IN_PROGRESS' && (
              <ActionButton label="Complete trip" color="bg-text-primary" busy={busy} onPress={() => void complete()} />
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
