/**
 * (tabs)/incoming-request.tsx — D-007 Incoming Ride Request
 * 
 * Pickup/dropoff, est fare, distance, ETA, accept/decline, countdown ring.
 * States: ringing, expiring, accepted, missed.
 */

import { useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated } from 'react-native';
import { useDriverStore } from '../../store/driver-store';

export default function IncomingRequestScreen() {
  const offer = useDriverStore((s) => s.currentOffer);
  const acceptOffer = useDriverStore((s) => s.acceptOffer);
  const declineOffer = useDriverStore((s) => s.declineOffer);
  const [countdown, setCountdown] = useState(30);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!offer) return;
    setCountdown(30);
    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { clearInterval(timer); declineOffer(); return 0; }
        return prev - 1;
      });
    }, 1000);

    // Pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();

    return () => clearInterval(timer);
  }, [offer]);

  if (!offer) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <Text className="text-body text-text-tertiary">Waiting for ride requests...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14 justify-between">
      {/* Header */}
      <View className="items-center mb-lg">
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <View className="w-20 h-20 rounded-full bg-brand-primary/20 items-center justify-center">
            <Text className="text-heading1 text-brand-primary">{countdown}</Text>
          </View>
        </Animated.View>
        <Text className="text-heading2 text-text-primary mt-md">New Ride Request</Text>
        {offer.surgeMultiplier > 1 && (
          <View className="bg-status-warning/20 rounded-full px-md py-xs mt-sm">
            <Text className="text-bodySmall text-status-warning font-semibold">
              ⚡ Surge ×{offer.surgeMultiplier.toFixed(1)}
            </Text>
          </View>
        )}
      </View>

      {/* Trip details */}
      <View className="bg-surface-card rounded-xl p-lg border border-border">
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
            <Text className="text-heading3 text-text-primary">{offer.fare?.toFixed(0) || '—'} DZD</Text>
            <Text className="text-caption text-text-tertiary">Est. Fare</Text>
          </View>
          <View className="items-center">
            <Text className="text-heading3 text-text-primary">
              {offer.distanceMeters ? `${(offer.distanceMeters / 1000).toFixed(1)} km` : '—'}
            </Text>
            <Text className="text-caption text-text-tertiary">Distance</Text>
          </View>
          <View className="items-center">
            <Text className="text-heading3 text-text-primary">{offer.vehicleType || 'ECONOMY'}</Text>
            <Text className="text-caption text-text-tertiary">Type</Text>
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
        <TouchableOpacity
          className="flex-[2] bg-status-success rounded-lg py-lg items-center"
          onPress={acceptOffer}
        >
          <Text className="text-button text-text-inverse">Accept Ride</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
