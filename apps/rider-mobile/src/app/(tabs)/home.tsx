/**
 * (tabs)/home.tsx — Rider Home / Map screen (template R1).
 *
 * R-006 Home / Map: full-screen map with nearby-driver pins, a prominent
 * "Where to?" search card, a recent-destinations sheet, and a Request Ride
 * CTA. Tapping search / a recent destination / Request Ride enters the
 * booking flow (request-ride, rebuilt in Phase 2d).
 *
 * States: idle → searching → selecting-dest → confirming
 */

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { router } from 'expo-router';
import MapView, { PROVIDER_DEFAULT, Marker } from 'react-native-maps';
import type { Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useTripStore } from '../../store/trip-store';

const DEFAULT_REGION: Region = {
  latitude: 40.7128,
  longitude: -74.006,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

/** Simulated nearby drivers for the "real-time driver proximity" visual. */
const NEARBY_DRIVERS = [
  { id: 'd1', latitude: 40.7155, longitude: -74.003 },
  { id: 'd2', latitude: 40.7105, longitude: -74.009 },
  { id: 'd3', latitude: 40.7145, longitude: -74.0112 },
  { id: 'd4', latitude: 40.7098, longitude: -74.0012 },
  { id: 'd5', latitude: 40.7168, longitude: -74.0076 },
];

/** Recent destinations (template R1: Airport, Downtown Mall, University). */
const RECENT_DESTINATIONS = [
  { name: 'Airport', address: 'JFK International Airport', latitude: 40.6413, longitude: -73.7781 },
  { name: 'Downtown Mall', address: 'Westfield World Trade Center', latitude: 40.7069, longitude: -74.0113 },
  { name: 'University Campus', address: 'Columbia University', latitude: 40.8075, longitude: -73.9626 },
];

export default function HomeScreen() {
  const pickup = useTripStore((s) => s.pickup);
  const dropoff = useTripStore((s) => s.dropoff);
  const currentTrip = useTripStore((s) => s.currentTrip);
  const setPickup = useTripStore((s) => s.setPickup);
  const setDropoff = useTripStore((s) => s.setDropoff);

  const hasActiveTrip =
    currentTrip &&
    currentTrip.status !== 'completed' &&
    currentTrip.status !== 'cancelled' &&
    currentTrip.status !== 'no_driver_found';

  const goBooking = () => router.push('/(tabs)/request-ride');

  const handleSearchPress = () => goBooking();

  const handleSelectRecent = (dest: (typeof RECENT_DESTINATIONS)[number]) => {
    setDropoff({ latitude: dest.latitude, longitude: dest.longitude, address: dest.address });
    goBooking();
  };

  const handleRequestRide = () => {
    if (!pickup) {
      setPickup({
        latitude: DEFAULT_REGION.latitude,
        longitude: DEFAULT_REGION.longitude,
        address: 'Current Location',
      });
    }
    goBooking();
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* --- Map with nearby drivers --- */}
      <View className="flex-1">
        <MapView
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          initialRegion={DEFAULT_REGION}
          showsUserLocation
          showsMyLocationButton
          showsCompass
        >
          {/* Nearby driver pins */}
          {NEARBY_DRIVERS.map((d) => (
            <Marker
              key={d.id}
              coordinate={{ latitude: d.latitude, longitude: d.longitude }}
              tracksViewChanges={false}
            >
              <View className="w-9 h-9 rounded-full bg-surface-card items-center justify-center shadow-md">
                <Ionicons name="car" size={20} color="#0EA5E9" />
              </View>
            </Marker>
          ))}

          {pickup && (
            <Marker
              coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }}
              title="Pickup"
              {...(pickup.address != null ? { description: pickup.address } : {})}
              pinColor="#0EA5E9"
            />
          )}
          {dropoff && (
            <Marker
              coordinate={{ latitude: dropoff.latitude, longitude: dropoff.longitude }}
              title="Drop-off"
              {...(dropoff.address != null ? { description: dropoff.address } : {})}
              pinColor="#EF4444"
            />
          )}
        </MapView>
      </View>

      {/* --- "Where to?" search card --- */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        <TouchableOpacity
          className="bg-surface-card rounded-lg shadow-map px-lg py-md flex-row items-center border border-border"
          onPress={handleSearchPress}
          activeOpacity={0.85}
        >
          <Ionicons name="search" size={20} color="#94A3B8" />
          <Text className="flex-1 ml-md text-body text-text-tertiary">Where to?</Text>
        </TouchableOpacity>
      </View>

      {/* --- Bottom sheet: recent destinations + Request Ride --- */}
      <View className="absolute bottom-6 left-0 right-0 px-lg">
        {hasActiveTrip ? (
          <TouchableOpacity
            className="bg-surface-card rounded-xl shadow-lg p-lg border border-border"
            onPress={() => router.push('/(tabs)/trip-tracking')}
            activeOpacity={0.85}
          >
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-full bg-brand-primary/10 items-center justify-center mr-md">
                <Ionicons name="car" size={20} color="#0EA5E9" />
              </View>
              <View className="flex-1">
                <Text className="text-heading3 text-text-primary">Trip in progress</Text>
                <Text className="text-bodySmall text-text-secondary">Your driver is on the way</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
            </View>
          </TouchableOpacity>
        ) : (
          <View className="bg-surface-card rounded-xl shadow-lg p-lg border border-border">
            <Text className="text-heading3 text-text-primary mb-sm">Recent destinations</Text>

            {RECENT_DESTINATIONS.map((dest) => (
              <TouchableOpacity
                key={dest.name}
                className="flex-row items-center py-md border-b border-border"
                onPress={() => handleSelectRecent(dest)}
                activeOpacity={0.7}
              >
                <View className="w-9 h-9 rounded-full bg-surface-input items-center justify-center mr-md">
                  <Ionicons name="location-outline" size={18} color="#0EA5E9" />
                </View>
                <View className="flex-1">
                  <Text className="text-body text-text-primary">{dest.name}</Text>
                  <Text className="text-caption text-text-tertiary" numberOfLines={1}>
                    {dest.address}
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>
            ))}

            <TouchableOpacity
              className="rounded-md py-lg items-center bg-brand-primary mt-md"
              onPress={handleRequestRide}
              activeOpacity={0.8}
            >
              <Text className="text-button text-text-inverse">Request Ride</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="rounded-md py-lg items-center bg-surface-input mt-sm"
              onPress={() => router.push('/(tabs)/negotiate')}
              activeOpacity={0.8}
            >
              <Text className="text-button text-brand-secondary">Negotiate Fare</Text>
            </TouchableOpacity>

            {/* Services (ADR-0019 verticals) */}
            <Text className="text-heading3 text-text-primary mt-md mb-sm">More services</Text>
            <View className="flex-row flex-wrap gap-sm">
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/shared-rides')}
              >
                <Ionicons name="people" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Shared Rides</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/courier')}
              >
                <Ionicons name="cube-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Courier</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/food')}
              >
                <Ionicons name="restaurant-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Food</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/grocery')}
              >
                <Ionicons name="basket-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Grocery</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/loyalty')}
              >
                <Ionicons name="trophy-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Loyalty</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/roadside')}
              >
                <Ionicons name="car-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Roadside</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="flex-1 bg-surface-input rounded-lg py-md items-center min-w-[45%]"
                onPress={() => router.push('/(tabs)/fleet')}
              >
                <Ionicons name="bicycle-outline" size={18} color="#0EA5E9" />
                <Text className="text-bodySmall text-text-secondary mt-xs">Scooters</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}
