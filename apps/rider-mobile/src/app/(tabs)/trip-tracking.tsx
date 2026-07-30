/**
 * (tabs)/trip-tracking.tsx — R-012 Trip Tracking (driver en route)
 * 
 * Shows: route map, driver card (photo, name, rating, vehicle, plate),
 * ETA countdown, call/message buttons, safety shield.
 * States: en-route, rerouting, driver-stalled
 */

import { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import MapView, { PROVIDER_DEFAULT, Marker, Polyline } from 'react-native-maps';
import { useRouter } from 'expo-router';
import { useTripStore } from '../../store/trip-store';

export default function TripTrackingScreen() {
  const router = useRouter();
  const currentTrip = useTripStore((s) => s.currentTrip);
  const [eta, setEta] = useState<number | null>(null);
  const [driverInfo, setDriverInfo] = useState<any>(null);

  useEffect(() => {
    if (!currentTrip) { router.replace('/(tabs)/home'); return; }
    // Simulate ETA countdown
    setEta(currentTrip.estimatedDurationSec ? Math.floor(currentTrip.estimatedDurationSec / 60) : 5);
    setDriverInfo({ name: 'Driver', rating: 4.8, vehicle: 'White Toyota', plate: 'ABC-1234' });
  }, [currentTrip]);

  if (!currentTrip) return null;

  const statusLabel: Record<string, string> = {
    MATCHED: 'Driver is on the way',
    DRIVER_ARRIVING: 'Driver is arriving',
    ARRIVED: 'Driver has arrived',
    IN_PROGRESS: 'Trip in progress',
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* Map */}
      <View className="flex-1">
        <MapView
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          initialRegion={{
            latitude: currentTrip.pickupLat,
            longitude: currentTrip.pickupLng,
            latitudeDelta: 0.03,
            longitudeDelta: 0.03,
          }}
          showsUserLocation
        >
          <Marker
            coordinate={{ latitude: currentTrip.pickupLat, longitude: currentTrip.pickupLng }}
            title="Pickup"
            pinColor="#0EA5E9"
          />
          <Marker
            coordinate={{ latitude: currentTrip.destinationLat, longitude: currentTrip.destinationLng }}
            title="Destination"
            pinColor="#EF4444"
          />
        </MapView>
      </View>

      {/* Status banner */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        <View className="bg-brand-primary rounded-lg px-lg py-md items-center shadow-md">
          <Text className="text-button text-text-inverse">
            {statusLabel[currentTrip.status] || 'Tracking trip...'}
          </Text>
          {eta !== null && (
            <Text className="text-bodySmall text-text-inverse mt-xs opacity-80">
              ETA: {eta} min
            </Text>
          )}
        </View>
      </View>

      {/* Driver card */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface-card rounded-t-2xl p-lg border-t border-border shadow-lg">
        {driverInfo ? (
          <>
            <View className="flex-row items-center mb-md">
              <View className="w-12 h-12 rounded-full bg-brand-secondary items-center justify-center mr-md">
                <Text className="text-heading3 text-text-inverse">{driverInfo.name[0]}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-heading3 text-text-primary">{driverInfo.name}</Text>
                <Text className="text-bodySmall text-text-secondary">
                  ⭐ {driverInfo.rating} · {driverInfo.vehicle} · {driverInfo.plate}
                </Text>
              </View>
            </View>

            {/* Action buttons */}
            <View className="flex-row gap-md">
              <TouchableOpacity className="flex-1 bg-surface-elevated rounded-md py-md items-center border border-border">
                <Text className="text-button text-text-primary">📞 Call</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-elevated rounded-md py-md items-center border border-border"
                onPress={() => router.push('/(tabs)/chat' as any)}
              >
                <Text className="text-button text-text-primary">💬 Message</Text>
              </TouchableOpacity>
              <TouchableOpacity className="flex-1 bg-surface-elevated rounded-md py-md items-center border border-border">
                <Text className="text-button text-text-primary">🛡️ Safety</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <ActivityIndicator size="large" color="#0EA5E9" />
        )}
      </View>
    </View>
  );
}
