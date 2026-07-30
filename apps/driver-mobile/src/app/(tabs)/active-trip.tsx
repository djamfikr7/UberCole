/**
 * (tabs)/active-trip.tsx — D-008/D-009/D-010 Active Trip (Navigation)
 * 
 * Combined navigation screen: to pickup → arrived → in progress → complete.
 * Shows turn-by-turn map, distance/ETA, rider card, action buttons.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import MapView, { PROVIDER_DEFAULT, Marker } from 'react-native-maps';
import { useDriverStore } from '../../store/driver-store';
import { api } from '../../lib/api-client';

type TripPhase = 'TO_PICKUP' | 'ARRIVED' | 'IN_PROGRESS' | 'COMPLETED';

export default function ActiveTripScreen() {
  const activeTrip = useDriverStore((s) => s.activeTrip);
  const [phase, setPhase] = useState<TripPhase>('TO_PICKUP');
  const [completing, setCompleting] = useState(false);

  if (!activeTrip) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <Text className="text-body text-text-tertiary">No active trip</Text>
      </View>
    );
  }

  const handleArrived = async () => {
    try {
      await api.post(`/trips/${activeTrip.id}/arrive`, {});
      setPhase('ARRIVED');
    } catch { Alert.alert('Error', 'Failed to update status'); }
  };

  const handleStartTrip = async () => {
    try {
      await api.post(`/trips/${activeTrip.id}/start`, {});
      setPhase('IN_PROGRESS');
    } catch { Alert.alert('Error', 'Failed to start trip'); }
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      await api.post(`/trips/${activeTrip.id}/complete`, {});
      setPhase('COMPLETED');
      Alert.alert('Trip Completed', `Fare: ${activeTrip.fareEstimate?.toFixed(0) || '—'} DZD`);
    } catch { Alert.alert('Error', 'Failed to complete trip'); }
    finally { setCompleting(false); }
  };

  const phaseConfig: Record<TripPhase, { label: string; color: string; action: string; handler: () => void }> = {
    TO_PICKUP: { label: 'Navigate to Pickup', color: 'bg-brand-primary', action: "I've Arrived at Pickup", handler: handleArrived },
    ARRIVED: { label: 'Waiting for Rider', color: 'bg-status-warning', action: 'Start Trip', handler: handleStartTrip },
    IN_PROGRESS: { label: 'Trip In Progress', color: 'bg-status-success', action: 'Complete Trip', handler: handleComplete },
    COMPLETED: { label: 'Trip Completed ✓', color: 'bg-status-success', action: '', handler: () => {} },
  };

  const config = phaseConfig[phase];

  return (
    <View className="flex-1 bg-surface-background">
      {/* Map */}
      <View className="flex-1">
        <MapView
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          initialRegion={{
            latitude: activeTrip.pickupLat,
            longitude: activeTrip.pickupLng,
            latitudeDelta: 0.03,
            longitudeDelta: 0.03,
          }}
          showsUserLocation
        >
          <Marker coordinate={{ latitude: activeTrip.pickupLat, longitude: activeTrip.pickupLng }} title="Pickup" pinColor="#0EA5E9" />
          <Marker coordinate={{ latitude: activeTrip.destinationLat, longitude: activeTrip.destinationLng }} title="Destination" pinColor="#EF4444" />
        </MapView>
      </View>

      {/* Status banner */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        <View className={`${config.color} rounded-lg px-lg py-md items-center shadow-md`}>
          <Text className="text-button text-text-inverse">{config.label}</Text>
        </View>
      </View>

      {/* Bottom panel */}
      <View className="bg-surface-card rounded-t-2xl p-lg border-t border-border">
        {/* Trip info */}
        <View className="flex-row justify-between mb-md">
          <View>
            <Text className="text-caption text-text-tertiary">Fare</Text>
            <Text className="text-heading3 text-text-primary">{activeTrip.fareEstimate?.toFixed(0) || '—'} DZD</Text>
          </View>
          <View>
            <Text className="text-caption text-text-tertiary">Distance</Text>
            <Text className="text-heading3 text-text-primary">
              {activeTrip.distanceMeters ? `${(activeTrip.distanceMeters / 1000).toFixed(1)} km` : '—'}
            </Text>
          </View>
          <View>
            <Text className="text-caption text-text-tertiary">Payment</Text>
            <Text className="text-heading3 text-text-primary">{activeTrip.paymentMethod || 'CASH'}</Text>
          </View>
        </View>

        {/* Addresses */}
        <View className="mb-md">
          <Text className="text-bodySmall text-text-secondary" numberOfLines={1}>📍 {activeTrip.pickupAddress}</Text>
          <Text className="text-bodySmall text-text-secondary" numberOfLines={1}>🏁 {activeTrip.destinationAddress}</Text>
        </View>

        {/* Action button */}
        {config.action ? (
          <TouchableOpacity
            className={`${config.color} rounded-lg py-lg items-center`}
            onPress={config.handler}
            disabled={completing}
          >
            <Text className="text-button text-text-inverse">
              {completing ? 'Processing...' : config.action}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text className="text-body text-status-success text-center">Trip completed successfully ✓</Text>
        )}
      </View>
    </View>
  );
}
