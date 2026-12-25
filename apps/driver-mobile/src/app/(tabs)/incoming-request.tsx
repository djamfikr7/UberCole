/**
 * (tabs)/incoming-request.tsx — D-007 Incoming Ride Request
 *
 * Full-screen ride offer: countdown ring, a live map of the trip, pickup and
 * drop-off, est. fare, distance, vehicle type, surge badge, accept/decline.
 * Accepting also navigates the driver into the active-trip navigation flow.
 */

import { useEffect, useMemo, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet, Alert } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_DEFAULT } from 'react-native-maps';
import type { LatLng, Region } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { MapEtaPill } from '@ubercole/ui/maps/controls';
import { useDriverStore } from '../../store/driver-store';
import { api } from '../../lib/api-client';
import { decodePolylineToLatLngs } from '../../lib/polyline';

const OFFER_SECONDS = 30;

interface RouteInfo {
  distanceMeters: number;
  durationSeconds: number;
  geometry: string;
}

/** Frame two points (or one, with a comfortable local zoom). */
function regionFor(a: LatLng, b: LatLng | null): Region {
  if (!b) {
    return { ...a, latitudeDelta: 0.02, longitudeDelta: 0.02 };
  }
  return {
    latitude: (a.latitude + b.latitude) / 2,
    longitude: (a.longitude + b.longitude) / 2,
    latitudeDelta: Math.max(Math.abs(a.latitude - b.latitude) * 1.7, 0.02),
    longitudeDelta: Math.max(Math.abs(a.longitude - b.longitude) * 1.7, 0.02),
  };
}

export default function IncomingRequestScreen() {
  const { t, formatCurrency } = useI18n();
  const router = useRouter();
  const offer = useDriverStore((s) => s.currentOffer);
  const offerExpiresAt = useDriverStore((s) => s.offerExpiresAt);
  const acceptOffer = useDriverStore((s) => s.acceptOffer);
  const declineOffer = useDriverStore((s) => s.declineOffer);
  const [countdown, setCountdown] = useState(OFFER_SECONDS);
  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [routeMeta, setRouteMeta] = useState<{ distanceMeters: number; durationSeconds: number } | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!offer) return;
    const deadline = offerExpiresAt ?? Date.now() + OFFER_SECONDS * 1000;
    setCountdown(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setCountdown(left);
      if (left <= 0) {
        clearInterval(timer);
        declineOffer();
      }
    }, 1000);

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
    );
    loop.start();

    return () => {
      clearInterval(timer);
      loop.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer?.tripId, offer?.id, offerExpiresAt]);

  // ── Coordinates carried by the offer payload ───────────────────────────
  const pickupCoord = useMemo<LatLng | null>(
    () =>
      offer && typeof offer.pickupLat === 'number' && typeof offer.pickupLng === 'number'
        ? { latitude: offer.pickupLat, longitude: offer.pickupLng }
        : null,
    [offer],
  );
  const destinationCoord = useMemo<LatLng | null>(
    () =>
      offer && typeof offer.destinationLat === 'number' && typeof offer.destinationLng === 'number'
        ? { latitude: offer.destinationLat, longitude: offer.destinationLng }
        : null,
    [offer],
  );

  // ── Drivable route for the offer map ────────────────────────────────────
  useEffect(() => {
    if (!pickupCoord || !destinationCoord) {
      setRoute(null);
      setRouteMeta(null);
      return;
    }
    let cancelled = false;
    const straight = [pickupCoord, destinationCoord];
    setRoute(straight);
    api
      .post<RouteInfo>('/api/v1/maps/route', {
        fromLat: pickupCoord.latitude,
        fromLon: pickupCoord.longitude,
        toLat: destinationCoord.latitude,
        toLon: destinationCoord.longitude,
      })
      .then((r) => {
        if (cancelled) return;
        const decoded = decodePolylineToLatLngs(r.geometry);
        setRoute(decoded.length >= 2 ? decoded : straight);
        setRouteMeta({ distanceMeters: r.distanceMeters, durationSeconds: r.durationSeconds });
      })
      .catch(() => {
        /* straight line stays */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupCoord?.latitude, pickupCoord?.longitude, destinationCoord?.latitude, destinationCoord?.longitude]);

  if (!offer) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background px-xl">
        <View className="w-20 h-20 rounded-full bg-surface-input items-center justify-center mb-lg">
          <Ionicons name="radio-outline" size={38} color="#8C8294" />
        </View>
        <Text className="text-body text-text-tertiary text-center">{t('driver.waiting')}</Text>
      </View>
    );
  }

  const surge = typeof offer.surgeMultiplier === 'number' ? offer.surgeMultiplier : 0;
  const distanceMeters = typeof offer.distanceMeters === 'number' ? offer.distanceMeters : 0;
  const vehicleType = typeof offer.vehicleType === 'string' ? offer.vehicleType : 'ECONOMY';

  const etaMin = routeMeta
    ? Math.max(1, Math.round(routeMeta.durationSeconds / 60))
    : distanceMeters > 0
      ? Math.max(1, Math.round((distanceMeters / 1000 / 22) * 60))
      : null;
  const kmLabel = routeMeta
    ? `${(routeMeta.distanceMeters / 1000).toFixed(1)} km`
    : distanceMeters > 0
      ? `${(distanceMeters / 1000).toFixed(1)} km`
      : undefined;

  const handleAccept = async () => {
    try {
      if (await acceptOffer()) router.replace('/(tabs)/active-trip');
      else Alert.alert(t('driver.offerExpired', 'Offer expired'), 'This ride request has expired.');
    } catch {
      Alert.alert('Unable to accept ride', 'The ride could not be accepted. Please try again while the offer is still available.');
    }
  };

  return (
    <View className="flex-1 bg-surface-background pt-14">
      {/* Header — countdown ring */}
      <View className="items-center px-lg mb-md">
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <View className="w-24 h-24 rounded-full bg-status-success/15 items-center justify-center border-2 border-status-success">
            <Text className="text-display text-brand-secondary">{countdown}</Text>
          </View>
        </Animated.View>
        <Text className="text-heading2 text-text-primary mt-lg">New ride request</Text>
        {surge > 1 && (
          <View className="bg-status-warning/20 rounded-full px-md py-xs mt-sm flex-row items-center">
            <Ionicons name="flash" size={13} color="#FFB020" />
            <Text className="text-bodySmall text-status-warning ml-xs">Surge ×{surge.toFixed(1)}</Text>
          </View>
        )}
      </View>

      {/* Live offer map */}
      {pickupCoord && (
        <View className="mx-lg rounded-2xl overflow-hidden border border-border" style={{ height: 220 }}>
          <MapView
            style={StyleSheet.absoluteFillObject}
            provider={PROVIDER_DEFAULT}
            initialRegion={regionFor(pickupCoord, destinationCoord)}
            showsUserLocation
          >
            <Marker coordinate={pickupCoord} title="Pickup" pinColor="#FB2576" />
            {destinationCoord && (
              <Marker coordinate={destinationCoord} title="Drop-off" pinColor="#FF5A6E" />
            )}
            {route && route.length >= 2 && (
              <Polyline coordinates={route} strokeColor="#0E9F7B" strokeWidth={5} />
            )}
          </MapView>
          <MapEtaPill
            label={etaMin !== null ? `~${etaMin} min` : t('trip.distance')}
            {...(kmLabel ? { detail: kmLabel } : {})}
            tone="success"
            style={{ position: 'absolute', left: 12, bottom: 12 }}
          />
        </View>
      )}

      {/* Trip details */}
      <View className="flex-1 px-lg mt-md justify-center">
        <View className="bg-surface-card rounded-xl p-lg border border-border shadow-sm">
          <View className="flex-row items-center mb-md">
            <View className="w-3 h-3 rounded-full bg-map-riderPin mr-md" />
            <Text className="flex-1 text-body text-text-primary" numberOfLines={1}>
              {offer.pickupAddress || 'Pickup location'}
            </Text>
          </View>
          <View className="flex-row items-center mb-lg">
            <View className="w-3 h-3 rounded-full bg-map-destinationPin mr-md" />
            <Text className="flex-1 text-body text-text-primary" numberOfLines={1}>
              {offer.destinationAddress || 'Destination'}
            </Text>
          </View>

          <View className="flex-row justify-between border-t border-border pt-md">
            <View className="items-center">
              <Text className="text-heading3 text-text-primary">
                {offer.fare !== undefined ? formatCurrency(Number(offer.fare)) : '—'}
              </Text>
              <Text className="text-caption text-text-tertiary">{t('driver.estFare')}</Text>
            </View>
            <View className="items-center">
              <Text className="text-heading3 text-text-primary">
                {distanceMeters > 0 ? `${(distanceMeters / 1000).toFixed(1)} km` : '—'}
              </Text>
              <Text className="text-caption text-text-tertiary">{t('trip.distance')}</Text>
            </View>
            <View className="items-center">
              <Text className="text-heading3 text-text-primary">{vehicleType}</Text>
              <Text className="text-caption text-text-tertiary">{t('ride.vehicleType')}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Actions */}
      <View className="flex-row gap-md px-lg mb-10">
        <TouchableOpacity
          className="flex-1 bg-status-error/10 rounded-lg py-lg items-center border border-status-error/30"
          onPress={declineOffer}
        >
          <Text className="text-button text-status-error">Decline</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-[2] bg-brand-secondary rounded-lg py-lg items-center"
          onPress={handleAccept}
        >
          <Text className="text-button text-brand-ink">{t('driver.acceptRide')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
