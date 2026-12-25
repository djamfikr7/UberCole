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
import * as ExpoLocation from 'expo-location';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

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
  // Scooters are for short trips, so the search must follow the rider.
  // NO hardcoded fallback: a silent "default city" centre is exactly what kept
  // making the app point at Algiers. Last-known first, then a bounded real fix.
  const [center, setCenter] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const perm = await ExpoLocation.requestForegroundPermissionsAsync();
        if (!perm.granted) return;
        const last = await ExpoLocation.getLastKnownPositionAsync();
        if (last && !cancelled) {
          setCenter({ lat: last.coords.latitude, lng: last.coords.longitude });
        }
        const current = await Promise.race([
          ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ]);
        if (current && !cancelled) {
          setCenter({ lat: current.coords.latitude, lng: current.coords.longitude });
        }
      } catch {
        /* no position available — the screen says so instead of guessing */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeQuery = useQuery({
    queryKey: ['fleet-active-ride'],
    queryFn: async () => {
      const res = await apiRequest<{ ride: FleetRide | null }>('/fleet/rides/active');
      return res.ok ? res.data.ride : null;
    },
    refetchInterval: 3000,
  });

  const nearbyQuery = useQuery({
    queryKey: ['fleet-nearby', center?.lat, center?.lng],
    queryFn: async () => {
      if (!center) return [];
      const res = await apiRequest<{ vehicles: FleetVehicle[] }>(
        `/fleet/vehicles/nearby?lat=${center.lat}&lng=${center.lng}&radiusKm=5`,
      );
      return res.ok ? res.data.vehicles : [];
    },
    enabled: !activeQuery.data && center != null,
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

  // ─── Active ride dashboard (kept minimal on purpose: one glance, one action) ───
  if (activeQuery.data) {
    const runningCost = 50 + 25 * elapsedMin; // 50 DA unlock + 25 DA/min
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <Ionicons name="bicycle" size={40} color="#0E9F7B" />
        <Text className="text-heading1 text-text-inverse mt-md">{elapsedMin} min</Text>
        <Text className="text-heading2 text-text-inverse">{runningCost} DA</Text>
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
        Bien moins cher qu'une voiture : 50 DA de déverrouillage + 25 DA/min. Idéal pour les trajets courts et les arrêts multiples.
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}

      {center == null ? (
        <Text className="text-body text-text-inverse/70">{t('fleet.noNearby')}</Text>
      ) : nearbyQuery.isLoading ? (
        <ActivityIndicator size="large" color="#FB2576" />
      ) : (nearbyQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('fleet.noNearby')}</Text>
      ) : (
        (nearbyQuery.data ?? []).map((v: FleetVehicle) => (
          <TouchableOpacity
            key={v.id}
            className="flex-row items-center bg-surface-card rounded-lg px-md py-sm mb-xs border border-border"
            onPress={() => unlock(v.id)}
            disabled={busy}
          >
            <Ionicons name="bicycle-outline" size={18} color="#FB2576" />
            <Text className="text-bodySmall text-text-primary mx-sm flex-1" numberOfLines={1}>
              {v.qrCode}
            </Text>
            <Text className="text-caption text-text-tertiary mr-sm">{v.batteryLevel}%</Text>
            <Text className="text-buttonSmall text-brand-secondary">{t('fleet.unlockFee')}</Text>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
