/**
 * fleet.tsx — Rider screen for ADR-0019 Fleet Scooters (wallet-only)
 *
 * Find nearby scooters, unlock (50 DA unlock fee from wallet), ride with a
 * live minute counter, end the ride (25 DA/min charged from wallet).
 */

import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

const SEARCH_CENTER = { lat: 36.7538, lng: 3.0588 }; // Center of the nearby search query below

/** Haversine distance in km between two coordinates. */
function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(s));
}

interface FleetVehicle {
  id: string;
  type: string;
  qrCode: string;
  batteryLevel: number;
  lat: number | null;
  lng: number | null;
  status: string;
}
interface FleetRide {
  id: string;
  status: string;
  startedAt: string;
  vehicle: { qrCode: string; type: string };
}

export default function FleetScreen() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedMin, setElapsedMin] = useState(0);

  const activeQuery = useQuery({
    queryKey: ['fleet-active-ride'],
    queryFn: async () => {
      const res = await apiRequest<{ ride: FleetRide | null }>('/fleet/rides/active');
      return res.ok ? res.data.ride : null;
    },
    refetchInterval: 3000,
  });

  const nearbyQuery = useQuery({
    queryKey: ['fleet-nearby'],
    queryFn: async () => {
      const res = await apiRequest<{ vehicles: FleetVehicle[] }>(
        `/fleet/vehicles/nearby?lat=36.7538&lng=3.0588&radiusKm=5`,
      );
      return res.ok ? res.data.vehicles : [];
    },
    enabled: !activeQuery.data,
    refetchInterval: 5000,
  });

  // Elapsed-minute ticker while riding
  useEffect(() => {
    if (!activeQuery.data) {
      setElapsedMin(0);
      return;
    }
    const started = new Date(activeQuery.data.startedAt).getTime();
    const timer = setInterval(() => {
      setElapsedMin(Math.max(1, Math.ceil((Date.now() - started) / 60000)));
    }, 5000);
    return () => clearInterval(timer);
  }, [activeQuery.data]);

  const unlock = async (vehicleId: string) => {
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ ride: FleetRide; unlockFee: number; perMinute: number }>(
      `/fleet/vehicles/${vehicleId}/unlock`,
      { method: 'POST', body: {} },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Unlock failed — top up your wallet');
      return;
    }
    await activeQuery.refetch();
  };

  const endRide = async () => {
    if (!activeQuery.data) return;
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ ride: { fare: number; minutes: number } }>(
      `/fleet/rides/${activeQuery.data.id}/end`,
      { method: 'POST', body: {} },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Could not end ride — top up your wallet');
      return;
    }
    await activeQuery.refetch();
  };

  // ─── Active ride view ───
  if (activeQuery.data) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-24 h-24 rounded-full bg-brand-secondary/20 items-center justify-center mb-lg">
          <Ionicons name="bicycle" size={48} color="#0E9F7B" />
        </View>
        <Text className="text-heading1 text-text-inverse mb-sm">{t('fleet.riding')}</Text>
        <Text className="text-body text-text-inverse/80 mb-xs">
          {activeQuery.data.vehicle.qrCode} · {activeQuery.data.vehicle.type}
        </Text>
        <Text className="text-heading2 text-text-inverse mb-lg">{elapsedMin} min</Text>
        <Text className="text-caption text-text-inverse/60 mb-xl">
          25 DA/min · billed from wallet when you end
        </Text>
        {error ? <Text className="text-bodySmall text-status-error mb-md">{error}</Text> : null}
        <TouchableOpacity
          className="bg-status-error rounded-xl px-xl py-lg"
          onPress={endRide}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('fleet.endRide')}</Text>}
        </TouchableOpacity>
      </View>
    );
  }

  // ─── Find & unlock view ───
  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('fleet.title')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Wallet-only: 50 DA unlock + 25 DA/min. Find a scooter near you.
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}

      {nearbyQuery.isLoading ? (
        <ActivityIndicator size="large" color="#FB2576" />
      ) : (nearbyQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('fleet.noNearby')}</Text>
      ) : (
        (nearbyQuery.data ?? []).map((v) => (
          <View key={v.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row items-center justify-between mb-xs">
              <View className="flex-row items-center">
                <Ionicons name="bicycle-outline" size={20} color="#FB2576" />
                <Text className="text-body text-text-primary ml-sm">{v.qrCode}</Text>
              </View>
              <View className="flex-row items-center">
                <Ionicons name="battery-charging" size={16} color={v.batteryLevel > 30 ? '#0E9F7B' : '#FF5A6E'} />
                <Text className="text-bodySmall text-text-secondary ml-xs">{v.batteryLevel}%</Text>
              </View>
            </View>
            <Text className="text-caption text-text-tertiary mb-md">
              {v.lat != null && v.lng != null
                ? `${v.type} · ${haversineKm(SEARCH_CENTER.lat, SEARCH_CENTER.lng, v.lat, v.lng).toFixed(1)} km away`
                : v.type}
            </Text>
            <TouchableOpacity
              className="bg-brand-secondary rounded-lg py-md items-center"
              onPress={() => unlock(v.id)}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text className="text-button text-text-inverse">{t('fleet.unlockFee')}</Text>
              )}
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScrollView>
  );
}
