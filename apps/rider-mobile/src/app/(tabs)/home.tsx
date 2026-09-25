/**
 * (tabs)/home.tsx — Unified Multi-Service Home (super-app hub, P-M05).
 *
 * Careem/Yassir-style single interface exposing every vertical from one screen:
 *  - Map as the living backdrop (nearby drivers, pickup/dropoff pins)
 *  - Top bar: city chip + loyalty tier badge + notifications
 *  - "Where to?" unified search entry (rides / courier / food destinations)
 *  - Resume card: active trip OR in-progress merchant order
 *  - Service tile registry (icon + brand color + i18n label + deep link) —
 *    adding a vertical later = one registry entry (see wiki/MultiServiceUX.md)
 *  - Live strip: nearby scooters + open stores counts
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import MapView, { PROVIDER_DEFAULT, Marker } from 'react-native-maps';
import type { Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useTripStore } from '../../store/trip-store';
import { useAuthStore } from '../../lib/auth';
import { apiRequest } from '../../lib/api-client';

const DEFAULT_REGION: Region = {
  latitude: 36.7538,
  longitude: 3.0588,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

/** Live driver telemetry fetched from the platform orchestrator (/status). */
interface LiveDriverInfo {
  id: string;
  lat: number;
  lng: number;
  phase?: string;
}

/** Recent destinations (Algiers landmarks). */
const RECENT_DESTINATIONS = [
  { name: 'Aéroport', address: 'Aéroport Houari Boumediene', latitude: 36.691, longitude: 3.215 },
  { name: 'Bab Ezzouar', address: 'Centre commercial Bab Ezzouar', latitude: 36.7186, longitude: 3.1773 },
  { name: 'Université', address: 'USTHB, Bab Ezzouar', latitude: 36.7136, longitude: 3.1808 },
];

/**
 * Service tile registry — the single source of truth for the hub grid.
 * Adding a vertical = one entry here (icon, brand color, i18n label, route).
 */
const SERVICE_TILES: Array<{
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: string;
  route: string;
  color: string;
}> = [
  { key: 'ride', icon: 'car', labelKey: 'nav.home', route: '/(tabs)/request-ride', color: '#0EA5E9' },
  { key: 'scooter', icon: 'bicycle', labelKey: 'fleet.title', route: '/(tabs)/fleet', color: '#10B981' },
  { key: 'food', icon: 'restaurant', labelKey: 'food.title', route: '/(tabs)/food', color: '#F59E0B' },
  { key: 'grocery', icon: 'basket', labelKey: 'grocery.title', route: '/(tabs)/grocery', color: '#8B5CF6' },
  { key: 'courier', icon: 'cube', labelKey: 'courier.title', route: '/(tabs)/courier', color: '#0EA5E9' },
  { key: 'roadside', icon: 'car-sport', labelKey: 'roadside.title', route: '/(tabs)/roadside', color: '#EF4444' },
  { key: 'shared', icon: 'people', labelKey: 'shared.title', route: '/(tabs)/shared-rides', color: '#F59E0B' },
  { key: 'negotiate', icon: 'pricetag', labelKey: 'trip.negotiate', route: '/(tabs)/negotiate', color: '#10B981' },
  { key: 'loyalty', icon: 'trophy', labelKey: 'loyalty.title', route: '/(tabs)/loyalty', color: '#8B5CF6' },
];

interface MerchantOrder {
  id: string;
  status: string;
  total: number;
  createdAt: string;
  merchant?: { name: string; kind?: string } | null;
}

export default function HomeScreen() {
  const { t, formatCurrency } = useI18n();
  const pickup = useTripStore((s) => s.pickup);
  const dropoff = useTripStore((s) => s.dropoff);
  const currentTrip = useTripStore((s) => s.currentTrip);
  const setPickup = useTripStore((s) => s.setPickup);
  const setDropoff = useTripStore((s) => s.setDropoff);
  const rehydrateTrip = useTripStore((s) => s.rehydrateTrip);
  const authUser = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);

  // Live driver proximity — poll the platform orchestrator every 4s so the
  // map shows the REAL roaming driver, not static mock dots.
  const ORCH = process.env.EXPO_PUBLIC_ORCHESTRATOR_URL || 'http://localhost:8787';
  const [liveDrivers, setLiveDrivers] = useState<LiveDriverInfo[]>([]);
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(`${ORCH}/status`);
        const st = await res.json();
        if (!res.ok || !st?.driver?.pos) return;
        if (active) {
          const d = st.driver;
          setLiveDrivers([
            {
              id: 'demo-driver',
              lat: d.pos.lat,
              lng: d.pos.lng,
              phase: d.state?.phase ?? 'IDLE',
            },
          ]);
        }
      } catch { /* orchestrator offline — keep last known */ }
    };
    poll();
    const t = setInterval(poll, 4000);
    return () => { active = false; clearInterval(t); };
  }, [ORCH]);

  // G7: restore the active-trip card after an app restart.
  // Wait until auth bootstrap finishes so the token is fresh (avoids 401 race).
  useEffect(() => {
    if (!authLoading && authUser) {
      void rehydrateTrip();
    }
  }, [authLoading, authUser, rehydrateTrip]);

  const hasActiveTrip =
    currentTrip &&
    currentTrip.status !== 'completed' &&
    currentTrip.status !== 'cancelled' &&
    currentTrip.status !== 'no_driver_found';

  // DEV: auto-navigate to trip-tracking when active trip detected (remove after demo).
  const navScheduled = useRef(false);
  useEffect(() => {
    if (__DEV__ && hasActiveTrip && !navScheduled.current) {
      navScheduled.current = true;
      console.log('[home] will navigate to trip-tracking in 3s');
      setTimeout(() => {
        console.log('[home] navigating to trip-tracking now');
        router.replace('/(tabs)/trip-tracking');
      }, 3000);
    }
  }, [hasActiveTrip]);

  // ── Live strip: nearby scooters + open stores ────────────────────────
  const scootersQuery = useQuery({
    queryKey: ['home', 'scooters'],
    queryFn: async () => {
      const res = await apiRequest<{ vehicles: unknown[] }>(
        `/fleet/vehicles/nearby?lat=36.7538&lng=3.0588&radiusKm=5`,
      );
      return res.ok ? (res.data.vehicles ?? []).length : 0;
    },
    refetchInterval: 20000,
  });

  const storesQuery = useQuery({
    queryKey: ['home', 'stores'],
    queryFn: async () => {
      const res = await apiRequest<{ merchants: unknown[] }>(`/merchants?limit=1`);
      return res.ok ? (res.data.merchants ?? []).length : 0;
    },
    refetchInterval: 30000,
  });

  // ── Resume card: in-progress merchant order ──────────────────────────
  const ordersQuery = useQuery({
    queryKey: ['home', 'orders'],
    queryFn: async () => {
      const res = await apiRequest<{ orders: MerchantOrder[] }>(`/merchants/orders/me?limit=8`);
      return res.ok ? (res.data.orders ?? []) : [];
    },
    refetchInterval: 15000,
  });
  const activeOrder = (ordersQuery.data ?? []).find((o) => ['CREATED', 'CONFIRMED', 'READY'].includes(o.status)) ?? null;

  // ── Loyalty chip ─────────────────────────────────────────────────────
  const loyaltyQuery = useQuery({
    queryKey: ['home', 'loyalty'],
    queryFn: async () => {
      const res = await apiRequest<{ tier: string }>('/loyalty/me');
      return res.ok ? res.data.tier : null;
    },
    refetchInterval: 60000,
  });

  const goBooking = () => router.push('/(tabs)/request-ride');

  const handleSelectRecent = (dest: (typeof RECENT_DESTINATIONS)[number]) => {
    setDropoff({ latitude: dest.latitude, longitude: dest.longitude, address: dest.address });
    goBooking();
  };

  const handleRequestRide = () => {
    if (!pickup) {
      setPickup({ latitude: DEFAULT_REGION.latitude, longitude: DEFAULT_REGION.longitude, address: 'Current Location' });
    }
    goBooking();
  };

  return (
    <View className="flex-1 bg-surface-background">
      {/* ─── Map (living backdrop) ─────────────────────────────────── */}
      <View className="flex-1">
        <MapView
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          initialRegion={DEFAULT_REGION}
          showsUserLocation
          showsMyLocationButton
          showsCompass
        >
          {liveDrivers.map((d) => (
            <Marker key={d.id} coordinate={{ latitude: d.lat, longitude: d.lng }} tracksViewChanges={false}>
              <View className="w-9 h-9 rounded-full bg-surface-card items-center justify-center shadow-md">
                <Ionicons name="car" size={20} color="#10B981" />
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

      {/* ─── Top bar: city + loyalty + notifications ─────────────── */}
      <View className="absolute top-12 left-0 right-0 px-lg flex-row items-center gap-sm">
        <TouchableOpacity className="flex-1 bg-surface-card rounded-full shadow-map px-md py-sm flex-row items-center border border-border" onPress={() => router.push('/(tabs)/loyalty')} activeOpacity={0.85}>
          <Ionicons name="location" size={16} color="#0EA5E9" />
          <Text className="ml-xs text-bodySmall text-text-primary font-semibold">Algiers</Text>
          <Ionicons name="chevron-down" size={14} color="#94A3B8" />
        </TouchableOpacity>
        {loyaltyQuery.data && (
          <TouchableOpacity
            className="rounded-full px-md py-sm flex-row items-center border"
            style={{ backgroundColor: '#F59E0B22', borderColor: '#F59E0B55' }}
            onPress={() => router.push('/(tabs)/loyalty')}
          >
            <Ionicons name="trophy" size={14} color="#F59E0B" />
            <Text className="ml-xs text-caption font-bold text-text-primary">{t(`loyalty.tier.${loyaltyQuery.data}`)}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity className="bg-surface-card rounded-full w-10 h-10 items-center justify-center shadow-map border border-border" onPress={() => router.push('/(tabs)/notifications')}>
          <Ionicons name="notifications-outline" size={18} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {/* ─── "Where to?" unified search entry ────────────────────── */}
      <View className="absolute top-24 left-0 right-0 px-lg">
        <TouchableOpacity
          className="bg-surface-card rounded-lg shadow-map px-lg py-md flex-row items-center border border-border"
          onPress={goBooking}
          activeOpacity={0.85}
        >
          <Ionicons name="search" size={20} color="#94A3B8" />
          <Text className="flex-1 ml-md text-body text-text-tertiary">{t('home.whereTo')}</Text>
        </TouchableOpacity>
      </View>

      {/* ─── Service hub panel (floating bottom sheet) ───────────── */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface-background rounded-t-3xl border-t border-border shadow-lg" style={{ maxHeight: '56%' }}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          {/* Resume card */}
          {hasActiveTrip ? (
            <TouchableOpacity
              className="bg-brand-primary rounded-xl p-lg mb-md flex-row items-center"
              onPress={() => router.push('/(tabs)/trip-tracking')}
              activeOpacity={0.85}
            >
              <View className="w-10 h-10 rounded-full bg-text-inverse/20 items-center justify-center mr-md">
                <Ionicons name="car" size={20} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="text-heading3 text-text-inverse">{t('home.resumeTrip')}</Text>
                <Text className="text-bodySmall text-text-inverse/80">{currentTrip?.driver?.fullName ?? '...'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : activeOrder ? (
            <TouchableOpacity
              className="bg-brand-secondary rounded-xl p-lg mb-md flex-row items-center"
              onPress={() => router.push(activeOrder.merchant?.kind === 'GROCERY' ? '/(tabs)/grocery' : '/(tabs)/food')}
              activeOpacity={0.85}
            >
              <View className="w-10 h-10 rounded-full bg-text-inverse/20 items-center justify-center mr-md">
                <Ionicons name="basket" size={20} color="#FFFFFF" />
              </View>
              <View className="flex-1">
                <Text className="text-heading3 text-text-inverse">{t('home.resumeOrder')}</Text>
                <Text className="text-bodySmall text-text-inverse/80">
                  {activeOrder.merchant?.name ?? ''} · {formatCurrency(Number(activeOrder.total))}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}

          {/* Service tiles */}
          <Text className="text-heading3 text-text-primary mb-sm">{t('home.services')}</Text>
          <View className="flex-row flex-wrap mb-md">
            {SERVICE_TILES.map((s) => (
              <TouchableOpacity
                key={s.key}
                className="w-[31%] items-center py-md mx-[1%] rounded-xl"
                onPress={() => router.push(s.route as never)}
                activeOpacity={0.7}
              >
                <View className="w-12 h-12 rounded-2xl items-center justify-center mb-xs" style={{ backgroundColor: `${s.color}18` }}>
                  <Ionicons name={s.icon} size={22} color={s.color} />
                </View>
                <Text className="text-caption text-text-primary text-center" numberOfLines={1}>
                  {t(s.labelKey)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Live strip */}
          <View className="flex-row gap-sm">
            <View className="flex-1 bg-surface-card rounded-xl border border-border p-md flex-row items-center">
              <Ionicons name="bicycle" size={18} color="#10B981" />
              <Text className="text-caption text-text-secondary ml-sm">
                {scootersQuery.data ?? '—'} {t('home.nearbyScooters')}
              </Text>
            </View>
            <View className="flex-1 bg-surface-card rounded-xl border border-border p-md flex-row items-center">
              <Ionicons name="storefront" size={18} color="#F59E0B" />
              <Text className="text-caption text-text-secondary ml-sm">
                {storesQuery.data ?? '—'} {t('home.openStores')}
              </Text>
            </View>
          </View>

          {/* Recent destinations (idle) */}
          {!hasActiveTrip && !activeOrder && (
            <View className="mt-md">
              <Text className="text-heading3 text-text-primary mb-sm">{t('trip.history')}</Text>
              {RECENT_DESTINATIONS.map((dest) => (
                <TouchableOpacity
                  key={dest.name}
                  className="flex-row items-center py-sm border-b border-border"
                  onPress={() => handleSelectRecent(dest)}
                  activeOpacity={0.7}
                >
                  <View className="w-9 h-9 rounded-full bg-surface-input items-center justify-center mr-md">
                    <Ionicons name="location-outline" size={18} color="#0EA5E9" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-body text-text-primary">{dest.name}</Text>
                    <Text className="text-caption text-text-tertiary" numberOfLines={1}>{dest.address}</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                className="rounded-md py-lg items-center bg-brand-primary mt-md"
                onPress={handleRequestRide}
                activeOpacity={0.8}
              >
                <Text className="text-button text-text-inverse">{t('trip.request')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}
