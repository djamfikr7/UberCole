/**
 * (tabs)/home.tsx — Rider Home / Map screen.
 *
 * R-006 Home / Map: Shows MapView (react-native-maps), a location search bar,
 * and a "Request Ride" CTA button.
 *
 * States: idle → searching → selecting-dest → confirming
 */

import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import MapView, { PROVIDER_DEFAULT, Marker } from 'react-native-maps';
import type { Region } from 'react-native-maps';
import { useTripStore } from '../../store/trip-store';

const DEFAULT_REGION: Region = {
  latitude: 40.7128,
  longitude: -74.006,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

export default function HomeScreen() {
  // searchText/setSearchText reserved for the upcoming R-007 location search screen.
  const [, setSearchText] = useState('');
  void setSearchText;
  const pickup = useTripStore((s) => s.pickup);
  const dropoff = useTripStore((s) => s.dropoff);
  const currentTrip = useTripStore((s) => s.currentTrip);
  const setPickup = useTripStore((s) => s.setPickup);

  const hasActiveTrip =
    currentTrip && currentTrip.status !== 'completed' && currentTrip.status !== 'cancelled';

  const handleRequestRide = () => {
    // Placeholder — will navigate to ride-options screen
    // after pickup & dropoff are selected.
    // For the scaffold, just set a dummy pickup to prove the flow.
    if (!pickup) {
      setPickup({
        latitude: 40.7128,
        longitude: -74.006,
        address: 'Current Location',
      });
    }
  };

  const handlePickupPress = () => {
    // Navigate to location search (R-007, not yet built)
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* --- Map --- */}
      <View className="flex-1">
        <MapView
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          initialRegion={DEFAULT_REGION}
          showsUserLocation
          showsMyLocationButton
          showsCompass
        >
          {pickup && (
            <Marker
              coordinate={{
                latitude: pickup.latitude,
                longitude: pickup.longitude,
              }}
              title="Pickup"
              {...(pickup.address !== null ? { description: pickup.address } : {})}
              pinColor="#0EA5E9"
            />
          )}
          {dropoff && (
            <Marker
              coordinate={{
                latitude: dropoff.latitude,
                longitude: dropoff.longitude,
              }}
              title="Drop-off"
              {...(dropoff.address !== null ? { description: dropoff.address } : {})}
              pinColor="#EF4444"
            />
          )}
        </MapView>
      </View>

      {/* --- Search / Action overlay --- */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        <View className="bg-surface-card rounded-lg shadow-map px-lg py-md border border-border">
          {/* Pickup row */}
          <TouchableOpacity
            className="flex-row items-center py-sm border-b border-border"
            onPress={handlePickupPress}
          >
            <View className="w-3 h-3 rounded-full bg-map-riderPin mr-md" />
            <Text
              className={`flex-1 text-body ${pickup ? 'text-text-primary' : 'text-text-tertiary'}`}
              numberOfLines={1}
            >
              {pickup?.address || 'Where from?'}
            </Text>
          </TouchableOpacity>

          {/* Destination row */}
          <TouchableOpacity className="flex-row items-center py-sm">
            <View className="w-3 h-3 rounded-full bg-map-destinationPin mr-md" />
            <Text
              className={`flex-1 text-body ${dropoff ? 'text-text-primary' : 'text-text-tertiary'}`}
              numberOfLines={1}
            >
              {dropoff?.address || 'Where to?'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* --- Request Ride CTA --- */}
      <View className="absolute bottom-8 left-0 right-0 px-lg">
        {hasActiveTrip ? (
          <View className="bg-surface-card rounded-lg shadow-map p-lg border border-border">
            <Text className="text-heading3 text-text-primary mb-sm">
              Trip in progress
            </Text>
            <Text className="text-bodySmall text-text-secondary">
              Your driver is on the way
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            className={`rounded-md py-lg items-center shadow-md ${pickup ? 'bg-brand-primary' : 'bg-border'}`}
            onPress={handleRequestRide}
            disabled={!pickup}
            activeOpacity={0.8}
          >
            <Text className="text-button text-text-inverse">
              {pickup ? 'Request a Ride' : 'Set Pickup to Request'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}