/**
 * (tabs)/trip-detail.tsx — R-014 Trip Detail.
 *
 * Read-only view of a single past trip (opened from Trip History). Renders the
 * route on a real map, the driver + their rating, the trip date, the pickup →
 * destination segments with the charged fare, and two actions: Support (opens
 * the help center) and Rebook (pre-fills the same pickup/destination and jumps
 * into the booking flow).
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
import { useTripStore } from '../../store/trip-store';

// ---------------------------------------------------------------------------
// Backend shape (GET /trips/:id)
// ---------------------------------------------------------------------------

interface DetailTrip {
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
  fareEstimate: string;
  fareFinal: string | null;
  paymentMethod: string;
  riderRating: number | null;
  requestedAt: string;
  completedAt: string | null;
  driver: {
    id: string;
    ratingAvg: number;
    user: { fullName: string; avatarUrl: string | null } | null;
    activeVehicle: { make: string; model: string; color: string; plateNumber: string } | null;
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
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusLabel(status: string): string {
  switch (status) {
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED_BY_RIDER':
    case 'CANCELLED_BY_DRIVER':
      return 'Cancelled';
    case 'NO_DRIVER_FOUND':
      return 'No driver found';
    case 'IN_PROGRESS':
      return 'Ongoing';
    default:
      return status.replace(/_/g, ' ');
  }
}

function statusColor(status: string): string {
  if (status === 'COMPLETED') return '#0E9F7B';
  if (status.startsWith('CANCELLED') || status === 'NO_DRIVER_FOUND') return '#FF5A6E';
  return '#FFB020';
}

/** Region that frames both endpoints (or the whole route if provided). */
function regionForPoints(points: LatLng[]) {
  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max(maxLat - minLat, 0.01) * 1.4,
    longitudeDelta: Math.max(maxLng - minLng, 0.01) * 1.4,
  };
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function TripDetailScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const setPickup = useTripStore((s) => s.setPickup);
  const setDropoff = useTripStore((s) => s.setDropoff);

  const [trip, setTrip] = useState<DetailTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [routeCoords, setRouteCoords] = useState<LatLng[]>([]);

  // Fetch the trip.
  useEffect(() => {
    if (!id) {
      setLoading(false);
      setNotFound(true);
      return;
    }
    let cancelled = false;
    apiRequest<{ trip: DetailTrip }>(`/trips/${id}`)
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
          onPress={() => router.replace('/(tabs)/trip-history')}
        >
          <Text className="text-button text-text-inverse">{t('trip.backToTrips')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const driver = trip.driver;
  const driverName = driver?.user?.fullName ?? 'Your driver';
  const driverRating = driver?.ratingAvg ?? 0;
  const vehicle = driver?.activeVehicle;
  const total = num(trip.fareFinal ?? trip.fareEstimate);
  const initial = driverName.charAt(0).toUpperCase();

  const mapRegion =
    routeCoords.length >= 2
      ? regionForPoints(routeCoords)
      : {
          latitude: trip.pickupLat,
          longitude: trip.pickupLng,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        };

  const goSupport = () => {
    router.push('/(tabs)/support');
  };

  const goRebook = () => {
    setPickup({
      latitude: trip.pickupLat,
      longitude: trip.pickupLng,
      address: trip.pickupAddress,
    });
    setDropoff({
      latitude: trip.destinationLat,
      longitude: trip.destinationLng,
      address: trip.destinationAddress,
    });
    router.push('/(tabs)/request-ride');
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity onPress={() => router.back()} className="mr-md">
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('trip.detail')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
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
          {/* Driver card */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
            <View className="flex-row items-center">
              <View className="w-12 h-12 rounded-full bg-brand-primary/10 items-center justify-center mr-md">
                <Text className="text-heading2 text-brand-primary">{initial}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-button text-text-primary">{driverName}</Text>
                <View className="flex-row items-center mt-xs">
                  <Ionicons name="star" size={14} color="#FFB020" />
                  <Text className="text-caption text-text-secondary ml-xs">
                    {driverRating > 0 ? driverRating.toFixed(2) : '—'}
                  </Text>
                  {vehicle && (
                    <Text className="text-caption text-text-tertiary ml-sm">
                      {vehicle.color} {vehicle.make} {vehicle.model}
                    </Text>
                  )}
                </View>
              </View>
              {vehicle && (
                <View className="bg-surface-input rounded px-sm py-xs">
                  <Text className="text-caption text-text-secondary">{vehicle.plateNumber}</Text>
                </View>
              )}
            </View>
          </View>

          {/* Date + status */}
          <View className="flex-row items-center justify-between mb-md">
            <Text className="text-bodySmall text-text-secondary">{fmtDate(trip.requestedAt)}</Text>
            <View
              className="rounded-full px-md py-xs"
              style={{ backgroundColor: `${statusColor(trip.status)}1A` }}
            >
              <Text className="text-caption" style={{ color: statusColor(trip.status) }}>
                {statusLabel(trip.status)}
              </Text>
            </View>
          </View>

          {/* Trip segments */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-md">
            <View className="flex-row items-start mb-md">
              <View className="w-2 h-2 rounded-full bg-brand-primary mt-sm mr-md" />
              <View className="flex-1">
                <Text className="text-overline text-text-tertiary">{t('ride.pickup').toUpperCase()}</Text>
                <Text className="text-bodySmall text-text-primary" numberOfLines={2}>
                  {trip.pickupAddress}
                </Text>
              </View>
            </View>
            <View className="flex-row items-start">
              <View className="w-2 h-2 rounded-full bg-brand-danger mt-sm mr-md" />
              <View className="flex-1">
                <Text className="text-overline text-text-tertiary">{t('trip.destination').toUpperCase()}</Text>
                <Text className="text-bodySmall text-text-primary" numberOfLines={2}>
                  {trip.destinationAddress}
                </Text>
              </View>
            </View>
            {trip.distanceMeters != null && (
              <Text className="text-caption text-text-tertiary mt-md">
                {(trip.distanceMeters / 1000).toFixed(1)} km
              </Text>
            )}
          </View>

          {/* Fare */}
          <View className="bg-surface-card rounded-lg p-lg border border-border mb-lg">
            <View className="flex-row justify-between items-center">
              <Text className="text-bodySmall text-text-secondary">{t('ride.total')}</Text>
              <Text className="text-heading3 text-text-primary">{fmtMoney(total)}</Text>
            </View>
            {trip.riderRating != null && (
              <View className="flex-row items-center mt-md">
                <Text className="text-caption text-text-tertiary mr-sm">{t('trip.youRated')}</Text>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Ionicons
                    key={s}
                    name={s <= (trip.riderRating ?? 0) ? 'star' : 'star-outline'}
                    size={14}
                    color="#FFB020"
                  />
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Action bar */}
      <View className="flex-row px-lg py-md pb-8 bg-surface-card border-t border-border">
        <TouchableOpacity
          className="flex-1 bg-surface-elevated border border-border rounded-lg py-md items-center mr-sm"
          onPress={goSupport}
        >
          <Text className="text-button text-text-primary">{t('support.title')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-1 bg-brand-primary rounded-lg py-md items-center ml-sm"
          onPress={goRebook}
        >
          <Text className="text-button text-text-inverse">{t('trip.rebook')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
