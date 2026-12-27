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

import { useEffect, useRef } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import * as ExpoLocation from 'expo-location';
import { useI18n } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';
import { MapControls, MapEtaPill } from '@ubercole/ui/maps/controls';
import { useTripStore } from '../../store/trip-store';
import { useAuthStore } from '../../lib/auth';
import { apiRequest } from '../../lib/api-client';
import { useCurrentLocation } from '../../lib/use-current-location';

/**
 * Service tile registry — the single source of truth for the hub grid.
 * Adding a vertical = one entry here (icon, brand color, i18n label, route).
 *
 * F-01 (audit 2026-12-26): every vertical tile carries the feature flag that
 * gates it on the backend. A tile renders only when its flag is enabled (the
 * public flag endpoint is unauthenticated), so the hub never offers a service
 * that would reject the request with 403 FEATURE_DISABLED. `ride` and
 * `loyalty` have no flag — they are always available.
 */
const SERVICE_TILES: Array<{
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  labelKey: string;
  route: string;
  color: string;
  flagKey?: string;
}> = [
  { key: 'ride', icon: 'car', labelKey: 'nav.home', route: '/(tabs)/request-ride', color: '#FB2576' },
  { key: 'scooter', icon: 'bicycle', labelKey: 'fleet.title', route: '/(tabs)/fleet', color: '#0E9F7B', flagKey: 'fleet_sharing' },
  { key: 'food', icon: 'restaurant', labelKey: 'food.title', route: '/(tabs)/food', color: '#FFB020', flagKey: 'food_delivery' },
  { key: 'grocery', icon: 'basket', labelKey: 'grocery.title', route: '/(tabs)/grocery', color: '#B8337F', flagKey: 'food_delivery' },
  { key: 'courier', icon: 'cube', labelKey: 'courier.title', route: '/(tabs)/courier', color: '#6BB8FF', flagKey: 'courier_delivery' },
  { key: 'roadside', icon: 'car-sport', labelKey: 'roadside.title', route: '/(tabs)/roadside', color: '#FF5A6E', flagKey: 'vehicle_services' },
  { key: 'shared', icon: 'people', labelKey: 'shared.title', route: '/(tabs)/shared-rides', color: '#FFB020', flagKey: 'shared_rides' },
  { key: 'negotiate', icon: 'pricetag', labelKey: 'trip.negotiate', route: '/(tabs)/negotiate', color: '#0E9F7B', flagKey: 'negotiable_pricing' },
  { key: 'loyalty', icon: 'trophy', labelKey: 'loyalty.title', route: '/(tabs)/loyalty', color: '#B8337F' },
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
  const { isDark } = useTheme();
  const pickup = useTripStore((s) => s.pickup);
  // Real position only - never a demo point (audit 2026-12-23). Streams the
  // device fix while the home screen is open.
  const { coords: riderCoords } = useCurrentLocation();
  const dropoff = useTripStore((s) => s.dropoff);
  const currentTrip = useTripStore((s) => s.currentTrip);
  const setPickup = useTripStore((s) => s.setPickup);
  const setDropoff = useTripStore((s) => s.setDropoff);
  const rehydrateTrip = useTripStore((s) => s.rehydrateTrip);
  const authUser = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.isLoading);

  // Map camera handle: recenter / zoom tools and controlled refits.
  const mapRef = useRef<MapView>(null);

  // Icon / overlay colors that cannot be expressed with className.
  const ink = isDark ? '#F7F2F5' : '#17121C';
  const muted = isDark ? '#918397' : '#8C8294';
  const signal = '#FB2576';
  const mint = isDark ? '#37E0AE' : '#0E9F7B';

  // F-02 (audit 2026-12-26): the orchestrator poll that drew a fake
  // `demo-driver` marker from http://localhost:8787 has been removed. It ran
  // in production builds (no __DEV__ guard) and showed a ghost driver that no
  // rider could ever be matched with. Live driver positions arrive through the
  // trip room once a trip is matched.

  // Seed the pickup from the device location on first mount so the map starts
  // near the rider instead of the Algiers demo centre. Best-effort: the last
  // known fix is instant; the precise fix is bounded so a cold GPS never hangs.
  const autoSeededRef = useRef(false);
  useEffect(() => {
    if (autoSeededRef.current || pickup !== null) return;
    let cancelled = false;
    (async () => {
      try {
        const perm = await ExpoLocation.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const last = await ExpoLocation.getLastKnownPositionAsync();
        const pos =
          last ??
          (await Promise.race([
            ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
          ]));
        if (cancelled || !pos) return;
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          address: 'Current location',
        };
        setPickup(next);
        autoSeededRef.current = true;
        mapRef.current?.animateToRegion(
          { ...next, latitudeDelta: 0.02, longitudeDelta: 0.02 },
          600,
        );
      } catch {
        /* GPS unavailable — no pickup is seeded until a real fix arrives */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pickup, setPickup]);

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

  // ── Map tools: locate me + tap-to-set pickup ─────────────────────────
  const locateMe = async () => {
    try {
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return;
      // Explicit press: prefer a FRESH fix (bounded), fall back to last known.
      const pos =
        (await Promise.race([
          ExpoLocation.getCurrentPositionAsync({ accuracy: ExpoLocation.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
        ])) ?? (await ExpoLocation.getLastKnownPositionAsync());
      if (!pos) return;
      const next = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        address: 'Current location',
      };
      setPickup(next);
      mapRef.current?.animateToRegion(
        { ...next, latitudeDelta: 0.02, longitudeDelta: 0.02 },
        600,
      );
      const res = await apiRequest<{ reverse: { displayName: string } }>(
        `/maps/geocode?lat=${next.latitude}&lon=${next.longitude}&reverse=1`,
      );
      const name = res.ok ? res.data.reverse?.displayName : '';
      if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
        setPickup({ ...next, address: name });
      }
    } catch {
      /* GPS unavailable — keep the current pickup */
    }
  };

  const pinPickupOnMap = async (coordinate: { latitude: number; longitude: number }) => {
    const next = { ...coordinate, address: 'Pinned pickup' };
    setPickup(next);
    try {
      const res = await apiRequest<{ reverse: { displayName: string } }>(
        `/maps/geocode?lat=${coordinate.latitude}&lon=${coordinate.longitude}&reverse=1`,
      );
      const name = res.ok ? res.data.reverse?.displayName : '';
      if (name && !/^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) {
        setPickup({ ...next, address: name });
      }
    } catch {
      /* keep the fallback label */
    }
  };

  const handleMapPress = (event: {
    nativeEvent: { coordinate: { latitude: number; longitude: number } };
  }) => {
    if (hasActiveTrip) return;
    void pinPickupOnMap(event.nativeEvent.coordinate);
  };

  // ── Live strip: nearby scooters + open stores ────────────────────────
  const scootersQuery = useQuery({
    queryKey: ['home', 'scooters', riderCoords?.latitude, riderCoords?.longitude],
    queryFn: async () => {
      if (!riderCoords) return 0;
      const res = await apiRequest<{ vehicles: unknown[] }>(
        `/fleet/vehicles/nearby?lat=${riderCoords.latitude}&lng=${riderCoords.longitude}&radiusKm=5`,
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
  const activeOrder = (ordersQuery.data ?? []).find((o: MerchantOrder) => ['CREATED', 'CONFIRMED', 'READY'].includes(o.status)) ?? null;

  // ── Loyalty chip ─────────────────────────────────────────────────────
  const loyaltyQuery = useQuery({
    queryKey: ['home', 'loyalty'],
    queryFn: async () => {
      const res = await apiRequest<{ tier: string }>('/loyalty/me');
      return res.ok ? res.data.tier : null;
    },
    refetchInterval: 60000,
  });

  // ── Feature flags: gate the vertical tiles (F-01) ────────────────────
  // Public, unauthenticated endpoint. Until the flags arrive only the
  // unflagged tiles (ride, loyalty) render — a disabled vertical must never
  // be offered as a dead-end screen that rejects the final submit with 403.
  const flagsQuery = useQuery({
    queryKey: ['home', 'feature-flags'],
    queryFn: async () => {
      const res = await apiRequest<{ flags: Record<string, boolean> }>(
        '/admin-ext/feature-flags/public',
      );
      return res.ok ? (res.data.flags ?? {}) : {};
    },
    refetchInterval: 60000,
  });
  const flags = flagsQuery.data ?? {};
  const visibleTiles = SERVICE_TILES.filter((s) => !s.flagKey || flags[s.flagKey] === true);

  // ── Recent destinations: real completed trip history (no hardcoded city) ──
  interface RecentDestination {
    id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  }
  const recentQuery = useQuery<RecentDestination[]>({
    queryKey: ['home', 'recent-destinations'],
    queryFn: async () => {
      const res = await apiRequest<{
        trips: Array<{
          id: string;
          status: string;
          destinationAddress?: string | null;
          destinationLat?: number | null;
          destinationLng?: number | null;
        }>;
      }>('/trips?status=COMPLETED&limit=5');
      if (!res.ok) return [];
      const seen = new Set<string>();
      const out: RecentDestination[] = [];
      for (const trip of res.data.trips ?? []) {
        const lat = Number(trip.destinationLat);
        const lng = Number(trip.destinationLng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const address = trip.destinationAddress ?? 'Destination';
        const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ id: trip.id, name: address.split(',')[0] || address, address, latitude: lat, longitude: lng });
        if (out.length >= 3) break;
      }
      return out;
    },
    refetchInterval: 60000,
  });
  const recentDestinations: RecentDestination[] = recentQuery.data ?? [];

  const goBooking = () => router.push('/(tabs)/request-ride');

  const handleSelectRecent = (dest: RecentDestination) => {
    setDropoff({ latitude: dest.latitude, longitude: dest.longitude, address: dest.address });
    goBooking();
  };

  // No fabricated pickup here: request-ride resolves the real GPS position
  // and shows an explicit unavailable state if there is none.
  const handleRequestRide = () => goBooking();

  const firstName = (authUser?.fullName ?? 'Rider').split(' ')[0] ?? 'Rider';

  return (
    <View className="flex-1 bg-surface-background">
      {/* ─── Map (living backdrop) ─────────────────────────────────── */}
      <View className="flex-1">
        <MapView
          ref={mapRef}
          style={StyleSheet.absoluteFillObject}
          provider={PROVIDER_DEFAULT}
          {...(riderCoords
            ? { initialRegion: { ...riderCoords, latitudeDelta: 0.05, longitudeDelta: 0.05 } }
            : {})}
          showsUserLocation
          onPress={handleMapPress}
        >
          {pickup && (
            <Marker
              coordinate={{ latitude: pickup.latitude, longitude: pickup.longitude }}
              title="Pickup"
              {...(pickup.address != null ? { description: pickup.address } : {})}
              pinColor={signal}
            />
          )}
          {dropoff && (
            <Marker
              coordinate={{ latitude: dropoff.latitude, longitude: dropoff.longitude }}
              title="Drop-off"
              {...(dropoff.address != null ? { description: dropoff.address } : {})}
              pinColor="#FF5A6E"
            />
          )}
        </MapView>

        {/* Soft gradient scrim so the floating chips stay readable on any map. */}
        <View pointerEvents="none" className="absolute top-0 left-0 right-0 h-44 bg-surface-background/60" />

        {/* Map tools: recenter on GPS, zoom, and the current pickup readout. */}
        <MapControls
          mapRef={mapRef}
          onLocate={() => void locateMe()}
          top={190}
          inset={16}
        />
        {pickup && (
          <MapEtaPill
            label={pickup.address ?? 'Pickup'}
            detail="Tap map to move"
            style={{ position: 'absolute', left: 16, top: 168, maxWidth: '70%' }}
          />
        )}
      </View>

      {/* ─── Top bar: greeting + loyalty + notifications ─────────── */}
      <View className="absolute top-12 left-0 right-0 px-lg">
        <View className="flex-row items-center mb-sm">
          <View className="flex-1">
            <Text className="text-caption text-text-secondary">{t('driver.welcomeBack')}</Text>
            <Text className="text-heading3 text-text-primary">{firstName}</Text>
          </View>
          <TouchableOpacity
            className="bg-surface-card rounded-full w-11 h-11 items-center justify-center shadow-map border border-border"
            onPress={() => router.push('/(tabs)/notifications')}
            accessibilityRole="button"
            accessibilityLabel={t('nav.notifications', 'Notifications')}
            activeOpacity={0.8}
          >
            <Ionicons name="notifications-outline" size={20} color={ink} />
          </TouchableOpacity>
        </View>

        {/* Search entry */}
        <TouchableOpacity
          className="bg-surface-card rounded-full shadow-map px-lg py-md flex-row items-center border border-border"
          onPress={goBooking}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <View className="w-8 h-8 rounded-full bg-brand-primary items-center justify-center mr-md">
            <Ionicons name="search" size={16} color="#190610" />
          </View>
          <Text className="flex-1 text-body text-text-secondary">{t('home.whereTo')}</Text>
          <View className="rounded-full bg-surface-input px-sm py-xs">
            <Text className="text-overline text-text-tertiary">NOW</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* ─── Service hub panel (floating bottom sheet) ───────────── */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface-background rounded-t-3xl border-t border-border shadow-float" style={{ maxHeight: '50%' }}>
        {/* Drag handle */}
        <View className="items-center pt-sm">
          <View className="w-10 h-1 rounded-full bg-border" />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          {/* Resume card */}
          {hasActiveTrip ? (
            <TouchableOpacity
              className="bg-surface-dark-card rounded-xl p-lg mb-md flex-row items-center"
              onPress={() => router.push('/(tabs)/trip-tracking')}
              activeOpacity={0.85}
            >
              <View className="w-11 h-11 rounded-full bg-brand-primary items-center justify-center mr-md">
                <Ionicons name="car" size={22} color="#190610" />
              </View>
              <View className="flex-1">
                <Text className="text-caption text-brand-secondary">{t('home.resumeTrip')}</Text>
                <Text className="text-heading3 text-white">
                  {currentTrip?.driver?.fullName ?? '...'}
                </Text>
              </View>
              <View className="rounded-full bg-brand-primary px-md py-sm flex-row items-center">
                <Text className="text-caption font-semibold text-brand-ink">Track</Text>
                <Ionicons name="chevron-forward" size={14} color="#190610" />
              </View>
            </TouchableOpacity>
          ) : activeOrder ? (
            <TouchableOpacity
              className="bg-surface-card rounded-xl border border-border p-lg mb-md flex-row items-center"
              onPress={() => router.push(activeOrder.merchant?.kind === 'GROCERY' ? '/(tabs)/grocery' : '/(tabs)/food')}
              activeOpacity={0.85}
            >
              <View className="w-11 h-11 rounded-full bg-brand-secondary/15 items-center justify-center mr-md">
                <Ionicons name="basket" size={22} color={mint} />
              </View>
              <View className="flex-1">
                <Text className="text-caption text-text-tertiary">{t('home.resumeOrder')}</Text>
                <Text className="text-heading3 text-text-primary">
                  {activeOrder.merchant?.name ?? ''} · {formatCurrency(Number(activeOrder.total))}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={muted} />
            </TouchableOpacity>
          ) : null}

          {/* Quick actions: ride + fare estimate */}
          <View className="flex-row gap-sm mb-md">
            <TouchableOpacity
              className="flex-1 bg-brand-primary rounded-xl p-md flex-row items-center"
              onPress={handleRequestRide}
              activeOpacity={0.85}
              accessibilityRole="button"
            >
              <View className="w-10 h-10 rounded-full bg-brand-ink/15 items-center justify-center mr-sm">
                <Ionicons name="car-sport" size={20} color="#190610" />
              </View>
              <View className="flex-1">
                <Text className="text-body font-semibold text-brand-ink">{t('trip.request')}</Text>
                <Text className="text-caption text-brand-ink/70">{t('ride.choose')}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              className="bg-surface-card rounded-xl border border-border px-md items-center justify-center"
              onPress={() => router.push('/(tabs)/fare-estimate')}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={t('ride.getEstimate')}
            >
              <Ionicons name="calculator-outline" size={20} color={signal} />
              <Text className="text-caption text-text-secondary mt-xs">{t('ride.getEstimate')}</Text>
            </TouchableOpacity>
          </View>

          {/* Service tiles */}
          <View className="flex-row items-center justify-between mb-sm">
            <Text className="text-heading3 text-text-primary">{t('home.services')}</Text>
            {loyaltyQuery.data ? (
              <TouchableOpacity
                className="rounded-full px-md py-xs flex-row items-center border border-brand-accent/40 bg-brand-accent/10"
                onPress={() => router.push('/(tabs)/loyalty')}
                activeOpacity={0.8}
              >
                <Ionicons name="trophy" size={12} color="#FFB020" />
                <Text className="ml-xs text-caption font-bold text-text-primary">
                  {t(`loyalty.tier.${loyaltyQuery.data}`)}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View className="flex-row flex-wrap mb-md">
            {visibleTiles.map((s) => (
              <TouchableOpacity
                key={s.key}
                className="w-[31%] items-center py-md mx-[1%] rounded-xl border border-border bg-surface-card"
                onPress={() => router.push(s.route as never)}
                activeOpacity={0.7}
                accessibilityRole="button"
              >
                <View className="w-12 h-12 rounded-2xl items-center justify-center mb-xs" style={{ backgroundColor: `${s.color}1A` }}>
                  <Ionicons name={s.icon} size={22} color={s.color} />
                </View>
                <Text className="text-caption text-text-primary text-center" numberOfLines={1}>
                  {t(s.labelKey)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Live strip */}
          <View className="flex-row gap-sm mb-md">
            <View className="flex-1 bg-surface-card rounded-xl border border-border p-md flex-row items-center">
              <Ionicons name="bicycle" size={18} color={mint} />
              <Text className="text-caption text-text-secondary ml-sm">
                {scootersQuery.data ?? '—'} {t('home.nearbyScooters')}
              </Text>
            </View>
            <View className="flex-1 bg-surface-card rounded-xl border border-border p-md flex-row items-center">
              <Ionicons name="storefront" size={18} color="#FFB020" />
              <Text className="text-caption text-text-secondary ml-sm">
                {storesQuery.data ?? '—'} {t('home.openStores')}
              </Text>
            </View>
          </View>

          {/* Recent destinations (idle) */}
          {!hasActiveTrip && !activeOrder && recentDestinations.length > 0 && (
            <View>
              <Text className="text-heading3 text-text-primary mb-sm">{t('trip.history')}</Text>
              <View className="bg-surface-card rounded-xl border border-border overflow-hidden">
                {recentDestinations.map((dest, i) => (
                  <TouchableOpacity
                    key={dest.id}
                    className={`flex-row items-center px-md py-md ${i < recentDestinations.length - 1 ? 'border-b border-border' : ''}`}
                    onPress={() => handleSelectRecent(dest)}
                    activeOpacity={0.7}
                  >
                    <View className="w-9 h-9 rounded-full bg-surface-input items-center justify-center mr-md">
                      <Ionicons name="location-outline" size={18} color={muted} />
                    </View>
                    <View className="flex-1">
                      <Text className="text-body text-text-primary">{dest.name}</Text>
                      <Text className="text-caption text-text-tertiary" numberOfLines={1}>{dest.address}</Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color={muted} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </View>
  );
}
