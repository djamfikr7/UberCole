/**
 * (tabs)/trip-summary.tsx — R-012 Trip Summary (post-trip receipt).
 *
 * Shown after a trip completes. Renders the route on a real map, the full fare
 * breakdown, the payment method, a "download receipt" affordance and a prompt
 * to rate the driver (R-013). Self-contained: fetches the trip by `id` param,
 * so it works even after the live-trip store has been cleared.
 */

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, formatCurrency, getLocale } from '@ubercole/shared';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import type { LatLng } from 'react-native-maps';
import { apiRequest } from '../../lib/api-client';
import { decodePolylineToLatLngs } from '../../lib/polyline';

// ---------------------------------------------------------------------------
// Backend shape (GET /trips/:id)
// ---------------------------------------------------------------------------

interface SummaryTrip {
  id: string;
  status: string;
  pickupLat: number;
  pickupLng: number;
  pickupAddress: string;
  destinationLat: number;
  destinationLng: number;
  destinationAddress: string;
  routeEncoded: string | null;
  distanceMeters: number | null;
  baseFare: string;
  distanceFare: string;
  timeFare: string;
  surgeFare: string;
  fareEstimate: string;
  fareFinal: string | null;
  promoDiscount: string | null;
  paymentMethod: string;
  paymentStatus: string;
  riderRating: number | null;
  completedAt: string | null;
  cancelledAt?: string | null;
  requestedAt: string;
  driver: {
    id: string;
    user: { fullName: string } | null;
  } | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtMoney(n: number): string {
  return formatCurrency(n, getLocale());
}

function num(v: string | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function fmtDate(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function paymentStatusLabel(method: string, status: string): string {
  switch (status) {
    case 'SUCCESS':
    case 'PAID':
      return 'Paid';
    case 'REFUNDED':
      return 'Refunded';
    case 'PENDING':
      return method === 'CASH'
        ? 'Cash due — driver will confirm'
        : 'Payment pending';
    case 'FAILED':
      return 'Payment failed — wallet charge could not be completed';
    default:
      return status ? status.replace(/_/g, ' ') : 'Payment unconfirmed';
  }
}

function paymentStatusColor(status: string): string {
  if (status === 'SUCCESS' || status === 'PAID' || status === 'REFUNDED') return '#0E9F7B';
  if (status === 'FAILED') return '#FF5A6E';
  return '#B45309';
}

/** Region that frames both endpoints (or the whole route if provided). */
function regionForPoints(points: LatLng[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  return {
    latitude: lat,
    longitude: lng,
    latitudeDelta: Math.max(maxLat - minLat, 0.01) * 1.4,
    longitudeDelta: Math.max(maxLng - minLng, 0.01) * 1.4,
  };
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function TripSummaryScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [trip, setTrip] = useState<SummaryTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);
  const [showReceipt, setShowReceipt] = useState(false);

  // Fetch the trip.
  useEffect(() => {
    if (!id) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    let cancelled = false;
    apiRequest<{ trip: SummaryTrip }>(`/trips/${id}`)
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data.trip) setTrip(res.data.trip);
        else setNotFound(true);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Decode the route polyline (fallback: straight line between endpoints).
  useEffect(() => {
    if (!trip) return;
    const straight: LatLng[] = [
      { latitude: trip.pickupLat, longitude: trip.pickupLng },
      { latitude: trip.destinationLat, longitude: trip.destinationLng },
    ];
    if (trip.routeEncoded) {
      const decoded = decodePolylineToLatLngs(trip.routeEncoded);
      setRouteCoords(decoded.length >= 2 ? decoded : straight);
    } else {
      setRouteCoords(straight);
    }
  }, [trip]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#FB2576" />
      </View>
    );
  }

  if (notFound || !trip) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background px-lg">
        <Ionicons name="alert-circle-outline" size={48} color="#8C8294" />
        <Text className="text-heading3 text-text-primary mt-md">{t('trip.notFound')}</Text>
        <TouchableOpacity
          className="bg-brand-primary rounded-lg px-xl py-md mt-lg"
          onPress={() => router.replace('/(tabs)/home')}
        >
          <Text className="text-button text-text-inverse">{t('trip.backHome')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const total = num(trip.fareFinal ?? trip.fareEstimate);
  const fareIsEstimate = trip.fareFinal == null;
  const base = num(trip.baseFare);
  const distance = num(trip.distanceFare);
  const time = num(trip.timeFare);
  const surge = num(trip.surgeFare);
  const discount = num(trip.promoDiscount);
  const rated = trip.riderRating != null;
  const driverName = trip.driver?.user?.fullName ?? 'your driver';

  const mapRegion =
    routeCoords.length >= 2
      ? regionForPoints(routeCoords)
      : {
          latitude: trip.pickupLat,
          longitude: trip.pickupLng,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        };

  const goRate = () => {
    router.push({ pathname: '/(tabs)/rate-driver', params: { id: trip.id } });
  };

  const goHome = () => {
    router.replace('/(tabs)/home');
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity onPress={() => router.back()} className="mr-md">
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('trip.summary')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        {/* Map */}
        <View style={{ height: 200 }}>
          <MapView
            style={StyleSheet.absoluteFillObject}
            provider={PROVIDER_DEFAULT}
            initialRegion={mapRegion}
            scrollEnabled={false}
            zoomEnabled={false}
          >
            {routeCoords.length >= 2 && (
              <Polyline coordinates={routeCoords} strokeColor="#FB2576" strokeWidth={5} />
            )}
            <Marker
              coordinate={{ latitude: trip.pickupLat, longitude: trip.pickupLng }}
              pinColor="#FB2576"
            />
            <Marker
              coordinate={{ latitude: trip.destinationLat, longitude: trip.destinationLng }}
              pinColor="#FF5A6E"
            />
          </MapView>
        </View>

        <View className="px-lg pt-lg">
          {/* Status banner: completed only for completed trips (audit D3 —
              a cancelled trip opened from history showed a green success card) */}
          {trip.status === 'COMPLETED' ? (
            <View className="flex-row items-center bg-brand-secondary/10 rounded-lg px-lg py-md mb-lg">
              <Ionicons name="checkmark-circle" size={22} color="#0E9F7B" />
              <View className="ml-md flex-1">
                <Text className="text-button text-text-primary">{t('trip.completed')}</Text>
                <Text className="text-caption text-text-secondary">{fmtDate(trip.completedAt ?? trip.requestedAt)}</Text>
              </View>
            </View>
          ) : (
            <View className="flex-row items-center bg-surface-card rounded-lg px-lg py-md mb-lg border border-border">
              <Ionicons name="information-circle" size={22} color="#64748B" />
              <View className="ml-md flex-1">
                <Text className="text-button text-text-primary">{String(trip.status).replace(/_/g, ' ')}</Text>
                <Text className="text-caption text-text-secondary">{fmtDate(trip.cancelledAt ?? trip.requestedAt)}</Text>
              </View>
            </View>
          )}

          {/* Route */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
            <View className="flex-row items-start mb-sm">
              <View className="w-2 h-2 rounded-full bg-brand-primary mt-sm mr-md" />
              <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={2}>
                {trip.pickupAddress}
              </Text>
            </View>
            <View className="flex-row items-start">
              <View className="w-2 h-2 rounded-full bg-brand-danger mt-sm mr-md" />
              <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={2}>
                {trip.destinationAddress}
              </Text>
            </View>
            {trip.distanceMeters != null && (
              <Text className="text-caption text-text-tertiary mt-md">
                {(trip.distanceMeters / 1000).toFixed(1)} km
              </Text>
            )}
          </View>

          {/* Fare breakdown */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
            <Text className="text-overline text-text-tertiary mb-md">{t('trip.breakdown.base').toUpperCase()}</Text>
            <FareRow label="Base fare" value={fmtMoney(base)} />
            <FareRow label="Distance" value={fmtMoney(distance)} />
            <FareRow label="Time" value={fmtMoney(time)} />
            {surge > 0 && <FareRow label="Surge" value={fmtMoney(surge)} />}
            {discount > 0 && <FareRow label={t('ride.promoDiscount')} value={`-${fmtMoney(discount)}`} accent="#0E9F7B" />}
            <View className="border-t border-border mt-sm pt-md">
              <View className="flex-row justify-between items-center">
                <Text className="text-button text-text-primary">
                  {fareIsEstimate ? `${t('ride.total')} (estimate)` : t('ride.total')}
                </Text>
                <Text className="text-heading3 text-text-primary">{fmtMoney(total)}</Text>
              </View>
            </View>
          </View>

          {/* Payment method & finality */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
            <Text className="text-overline text-text-tertiary mb-md">{t('payment.method').toUpperCase()}</Text>
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center">
                <Ionicons
                  name={trip.paymentMethod === 'CASH' ? 'cash-outline' : 'wallet-outline'}
                  size={20}
                  color="#FB2576"
                />
                <Text className="text-body text-text-primary ml-sm">
                  {trip.paymentMethod ? trip.paymentMethod.replace(/_/g, ' ') : 'Cash'}
                </Text>
              </View>
              <Text className="text-caption text-text-tertiary">{trip.paymentStatus}</Text>
            </View>
            <Text className="text-bodySmall mt-sm" style={{ color: paymentStatusColor(trip.paymentStatus) }}>
              {paymentStatusLabel(trip.paymentMethod, trip.paymentStatus)}
            </Text>
          </View>

          {/* In-app receipt (built from the trip data on this screen) */}
          <TouchableOpacity
            className="flex-row items-center justify-center py-md mb-lg"
            onPress={() => setShowReceipt((v) => !v)}
          >
            <Ionicons name="download-outline" size={18} color="#FB2576" />
            <Text className="text-button text-brand-primary ml-sm">{t('trip.downloadReceipt')}</Text>
          </TouchableOpacity>

          {showReceipt && (
            <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
              <Text className="text-overline text-text-tertiary mb-md">RECEIPT</Text>
              <FareRow label="Trip" value={trip.id} />
              <FareRow label="Date" value={fmtDate(trip.completedAt ?? trip.requestedAt)} />
              <FareRow label="From" value={trip.pickupAddress} />
              <FareRow label="To" value={trip.destinationAddress} />
              <FareRow label="Base fare" value={fmtMoney(base)} />
              <FareRow label="Distance" value={fmtMoney(distance)} />
              <FareRow label="Time" value={fmtMoney(time)} />
              {surge > 0 && <FareRow label="Surge" value={fmtMoney(surge)} />}
              {discount > 0 && <FareRow label={t('ride.promoDiscount')} value={`-${fmtMoney(discount)}`} accent="#0E9F7B" />}
              <FareRow label="Total" value={fareIsEstimate ? `${fmtMoney(total)} (estimate)` : fmtMoney(total)} />
              <FareRow
                label="Paid with"
                value={`${trip.paymentMethod || 'Cash'} · ${paymentStatusLabel(trip.paymentMethod, trip.paymentStatus)}`}
              />
            </View>
          )}

          {/* Rating CTA */}
          {rated ? (
            <View className="bg-surface-card rounded-lg p-lg border border-border mb-md items-center">
              <Text className="text-bodySmall text-text-secondary mb-sm">You rated {driverName}</Text>
              <View className="flex-row">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Ionicons
                    key={s}
                    name={s <= (trip.riderRating ?? 0) ? 'star' : 'star-outline'}
                    size={22}
                    color="#FFB020"
                  />
                ))}
              </View>
            </View>
          ) : (
            <TouchableOpacity
              className="bg-brand-primary rounded-lg py-lg items-center mb-md"
              onPress={goRate}
            >
              <Text className="text-button text-text-inverse">Rate {driverName}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            className="bg-surface-elevated border border-border rounded-lg py-lg items-center"
            onPress={goHome}
          >
            <Text className="text-button text-text-primary">Done</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

function FareRow({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <View className="flex-row justify-between items-center py-xs">
      <Text className="text-bodySmall text-text-secondary">{label}</Text>
      <Text className="text-bodySmall" style={{ color: accent ?? '#17121C' }}>
        {value}
      </Text>
    </View>
  );
}
