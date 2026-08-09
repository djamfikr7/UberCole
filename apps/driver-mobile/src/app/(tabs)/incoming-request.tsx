/**
 * (tabs)/incoming-request.tsx — D-007 Incoming Ride Request
 *
 * Full-screen ride offer: countdown ring, pickup/dropoff, est. fare, distance,
 * vehicle type, surge badge, accept/decline. Accepting also navigates the
 * driver into the active-trip navigation flow.
 */

import { useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useDriverStore } from '../../store/driver-store';

const OFFER_SECONDS = 30;

export default function IncomingRequestScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const offer = useDriverStore((s) => s.currentOffer);
  const acceptOffer = useDriverStore((s) => s.acceptOffer);
  const declineOffer = useDriverStore((s) => s.declineOffer);
  const [countdown, setCountdown] = useState(OFFER_SECONDS);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!offer) return;
    setCountdown(OFFER_SECONDS);
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          declineOffer();
          return 0;
        }
        return prev - 1;
      });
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
  }, [offer?.tripId, offer?.id]);

  if (!offer) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background px-xl">
        <View className="w-20 h-20 rounded-full bg-surface-input items-center justify-center mb-lg">
          <Ionicons name="radio-outline" size={38} color="#94A3B8" />
        </View>
        <Text className="text-body text-text-tertiary text-center">{t('driver.waiting')}</Text>
      </View>
    );
  }

  const surge = typeof offer.surgeMultiplier === 'number' ? offer.surgeMultiplier : 0;
  const distanceMeters = typeof offer.distanceMeters === 'number' ? offer.distanceMeters : 0;
  const vehicleType = typeof offer.vehicleType === 'string' ? offer.vehicleType : 'ECONOMY';

  const handleAccept = () => {
    acceptOffer();
    router.replace('/(tabs)/active-trip');
  };

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14 justify-between">
      {/* Header — countdown ring */}
      <View className="items-center mb-lg">
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <View className="w-24 h-24 rounded-full bg-status-success/15 items-center justify-center border-2 border-status-success">
            <Text className="text-display text-brand-secondary">{countdown}</Text>
          </View>
        </Animated.View>
        <Text className="text-heading2 text-text-primary mt-lg">New Ride Request</Text>
        {surge > 1 && (
          <View className="bg-status-warning/20 rounded-full px-md py-xs mt-sm flex-row items-center">
            <Ionicons name="flash" size={13} color="#F59E0B" />
            <Text className="text-bodySmall text-status-warning ml-xs">Surge ×{surge.toFixed(1)}</Text>
          </View>
        )}
      </View>

      {/* Trip details */}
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
              {offer.fare !== undefined ? `$${Number(offer.fare).toFixed(0)}` : '—'}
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

      {/* Actions */}
      <View className="flex-row gap-md mb-10">
        <TouchableOpacity
          className="flex-1 bg-status-error/10 rounded-lg py-lg items-center border border-status-error/30"
          onPress={declineOffer}
        >
          <Text className="text-button text-status-error">Decline</Text>
        </TouchableOpacity>
        <TouchableOpacity className="flex-[2] bg-brand-secondary rounded-lg py-lg items-center" onPress={handleAccept}>
          <Text className="text-button text-text-inverse">{t('driver.acceptRide')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
