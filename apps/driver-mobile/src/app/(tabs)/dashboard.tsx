/**
 * (tabs)/dashboard.tsx — Driver Home (D-006)
 *
 * Green driver home screen: online/offline toggle, today's earnings stats,
 * current trip status, and the socket-driven ride offer. Tapping the active
 * trip card opens the navigation flow (active-trip).
 *
 * Endpoints:
 *   GET /api/v1/drivers/me            — profile (rating, status)
 *   GET /api/v1/drivers/me/earnings   — today's totals
 *   GET /api/v1/wallet                — available balance
 *   GET /api/v1/trips?status=active   — current trip (polled)
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Switch, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useI18n } from '@ubercole/shared';
import { useDriverStore, reportDriverLocation } from '../../store/driver-store';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api-client';

interface Earnings {
  totalEarnings: number;
  totalTrips: number;
  totalDistanceMeters: number;
}

interface ActiveTrip {
  id: string;
  status: string;
  pickupAddress: string;
  destinationAddress: string;
  fareEstimate: string | number;
  vehicleType: string;
  paymentMethod: string;
}

interface DriverProfile {
  ratingAvg?: number | null;
  totalTrips?: number | null;
  status?: string;
}

interface WalletInfo {
  balance: number | string;
}

const tripStatusLabel = (t: (k: string) => string, status: string): string => {
  const map: Record<string, string> = {
    MATCHED: t('driver.headToPickup'),
    DRIVER_ARRIVING: t('driver.headToPickup'),
    ARRIVED: t('driver.arrivedShort'),
    IN_PROGRESS: t('driver.tripInProgress'),
  };
  return map[status] ?? status;
};

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { status, setStatus, currentOffer, acceptOffer, declineOffer, negotiationOffer } = useDriverStore();
  const isOnline = status === 'ONLINE';

  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [suspension, setSuspension] = useState<{ isSuspended: boolean; reason: string | null } | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const [earnRes, walletRes, meRes, suspRes] = await Promise.all([
        api.get<Earnings>('/api/v1/drivers/me/earnings?period=daily').catch(() => null),
        api.get<{ wallet: WalletInfo }>('/api/v1/wallet').catch(() => null),
        api.get<{ driver: DriverProfile }>('/api/v1/drivers/me').catch(() => null),
        api.get<{ isSuspended: boolean; activeSuspension?: { reason?: string } | null }>('/api/v1/drivers/me/suspension').catch(() => null),
      ]);
      if (earnRes) setEarnings(earnRes);
      if (walletRes) setBalance(Number(walletRes.wallet.balance));
      if (meRes) setProfile(meRes.driver);
      if (suspRes) setSuspension({ isSuspended: suspRes.isSuspended, reason: suspRes.activeSuspension?.reason ?? null });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadActiveTrip = useCallback(async () => {
    try {
      const res = await api.get<{ trips: ActiveTrip[] }>('/api/v1/trips?status=active');
      setActiveTrip(res.trips[0] ?? null);
    } catch {
      /* no active trip */
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStats();
      void loadActiveTrip();
    }, [loadStats, loadActiveTrip]),
  );

  // Poll for an active trip so the home card appears after accepting/advancing.
  useEffect(() => {
    const t = setInterval(() => void loadActiveTrip(), 5000);
    return () => clearInterval(t);
  }, [loadActiveTrip]);

  // Stream location to the backend while ONLINE so the driver is visible to
  // GEO-based matching and negotiation fan-out. Uses real device GPS
  // (expo-location, permission requested once); falls back to the Algiers
  // demo position when permission is denied or GPS fails (2026-09-04: the
  // previous navigator.geolocation shim never resolved on native, so the
  // fallback was silently always used and no real tracking occurred).
  const permRef = useRef<'granted' | 'denied' | null>(null);
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    const fallback = { lat: 36.7538, lng: 3.0588 };
    const locate = async () => {
      try {
        if (permRef.current === null) {
          const req = await Location.requestForegroundPermissionsAsync();
          if (cancelled) return;
          permRef.current = req.status === 'granted' ? 'granted' : 'denied';
        }
        if (permRef.current === 'granted') {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (!cancelled) {
            reportDriverLocation(pos.coords.latitude, pos.coords.longitude);
            return;
          }
        }
      } catch {
        /* GPS hiccup — fall through to the last-known/demo position */
      }
      if (!cancelled) reportDriverLocation(fallback.lat, fallback.lng);
    };
    void locate();
    const timer = setInterval(() => void locate(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isOnline]);

  function toggleOnline() {
    const next = isOnline ? 'OFFLINE' : 'ONLINE';
    void setStatus(next);
    void api.patch('/api/v1/drivers/me', { status: next }).catch(() => undefined);
  }

  const firstName = (user?.fullName ?? 'Driver').split(' ')[0] ?? 'Driver';
  const rating = profile?.ratingAvg != null ? Number(profile.ratingAvg).toFixed(1) : '—';

  // Loyalty tier card (P04) — driver privileges: payout bonus %, heatmap access.
  const { t, formatCurrency } = useI18n();
  const loyaltyQuery = useQuery({
    queryKey: ['loyalty', 'me'],
    queryFn: async () => {
      const res = await api.get<{ tier: string; benefits: { rewardPct: number; heatmapAccess: boolean; feeReductionPct: number } }>('/api/v1/loyalty/me');
      return res;
    },
    refetchInterval: 30000,
  });
  const tier = loyaltyQuery.data?.tier ?? null;
  const tierColor: Record<string, string> = { BRONZE: '#B45309', SILVER: '#64748B', GOLD: '#F59E0B', PLATINUM: '#8B5CF6' };
  const tierBg = tier ? tierColor[tier] ?? '#B45309' : '#B45309';

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadStats(); }} tintColor="#10B981" />}
    >
      {/* Greeting */}
      <Text className="text-caption text-text-tertiary">{t('driver.welcomeBack')}</Text>
      <Text className="text-heading1 text-text-primary mb-lg">{firstName}</Text>

      {/* Suspension banner (audit D9) — suspended drivers cannot go online */}
      {suspension?.isSuspended === true && (
        <View className="rounded-xl p-md mb-lg border bg-brand-danger/10 border-brand-danger/40">
          <Text className="text-body font-semibold text-brand-danger">Account suspended</Text>
          <Text className="text-bodySmall text-text-secondary mt-xs">
            {suspension.reason ?? 'Contact support to restore your account.'}
          </Text>
        </View>
      )}

      {/* Online toggle card */}
      <View className={`rounded-xl p-lg mb-lg border ${isOnline ? 'bg-status-success/10 border-status-success/30' : 'bg-surface-card border-border'}`}>
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1">
            <View className={`w-3 h-3 rounded-full mr-md ${isOnline ? 'bg-status-success' : 'bg-text-disabled'}`} />
            <View>
              <Text className="text-heading3 text-text-primary">{isOnline ? t('driver.online') : t('driver.offline')}</Text>
              <Text className="text-caption text-text-secondary">
                {isOnline ? t('driver.receiving') : t('driver.goOnline')}
              </Text>
            </View>
          </View>
          <Switch value={isOnline} onValueChange={toggleOnline} trackColor={{ true: '#10B981', false: '#CBD5E1' }} />
        </View>
      </View>

      {/* Stats */}
      <View className="flex-row gap-md mb-lg">
        <StatCard label={t('common.today')} value={earnings ? formatCurrency(Number(earnings.totalEarnings)) : '—'} icon="cash-outline" />
        <StatCard label={t('nav.trips')} value={earnings ? String(earnings.totalTrips) : '—'} icon="car-outline" />
        <StatCard label={t('loyalty.stats.rating')} value={rating} icon="star-outline" />
      </View>

      {/* Wallet balance */}
      <TouchableOpacity
        className="bg-brand-secondary rounded-xl p-lg mb-lg flex-row items-center justify-between"
        onPress={() => router.push('/(tabs)/earnings')}
      >
        <View>
          <Text className="text-caption text-text-inverse">{t('payment.balance')}</Text>
          <Text className="text-heading1 text-text-inverse">{balance !== null ? formatCurrency(balance) : '—'}</Text>
        </View>
        <View className="bg-text-inverse/20 rounded-full w-10 h-10 items-center justify-center">
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </View>
      </TouchableOpacity>

      {/* Loyalty tier card (P04) */}
      {tier !== null && (
        <View className="rounded-xl p-lg mb-lg border flex-row items-center" style={{ backgroundColor: `${tierBg}15`, borderColor: `${tierBg}44` }}>
          <View className="w-12 h-12 rounded-full items-center justify-center mr-md" style={{ backgroundColor: tierBg }}>
            <Ionicons name="trophy" size={22} color="#FFFFFF" />
          </View>
          <View className="flex-1">
            <Text className="text-caption text-text-tertiary">{t('loyalty.title')}</Text>
            <Text className="text-heading3" style={{ color: tierBg }}>{t(`loyalty.tier.${tier}`)}</Text>
          </View>
          <View className="items-end">
            <Text className="text-bodySmall text-text-secondary">
              {t('driver.payoutBonus')}: {loyaltyQuery.data?.benefits?.rewardPct ?? 0}%
            </Text>
            <Text className="text-caption text-text-tertiary">
              {t('loyalty.heatmap')}: {loyaltyQuery.data?.benefits?.heatmapAccess ? t('common.online') : '—'}
            </Text>
          </View>
        </View>
      )}

      {/* Active trip */}
      {activeTrip !== null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border shadow-sm">
          <View className="flex-row items-center justify-between mb-md">
            <Text className="text-heading3 text-text-primary">{t('driver.currentTrip')}</Text>
            <View className="bg-status-info/15 rounded-full px-md py-xs">
              <Text className="text-caption text-status-info">{tripStatusLabel(t, activeTrip.status)}</Text>
            </View>
          </View>
          <AddressRow dot="bg-map-riderPin" text={activeTrip.pickupAddress} />
          <AddressRow dot="bg-map-destinationPin" text={activeTrip.destinationAddress} last />
          <View className="flex-row justify-between mt-md pt-md border-t border-border mb-md">
            <Text className="text-bodySmall text-text-secondary">Fare ${Number(activeTrip.fareEstimate).toFixed(2)}</Text>
            <Text className="text-bodySmall text-text-secondary">{activeTrip.paymentMethod}</Text>
          </View>
          <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={() => router.push('/(tabs)/active-trip')}>
            <Text className="text-button text-text-inverse">
              {activeTrip.status === 'IN_PROGRESS' ? 'Continue trip' : 'View navigation'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Ride offer (from socket) */}
      {currentOffer !== null && activeTrip === null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border-2 border-status-success">
          <View className="flex-row items-center mb-md">
            <Ionicons name="notifications" size={18} color="#10B981" />
            <Text className="text-heading3 text-text-primary ml-sm">{t('driver.newOffer')}</Text>
          </View>
          <Text className="text-bodySmall text-text-secondary mb-xs">
            Fare ${Number(currentOffer.fare ?? 0).toFixed(2)} · {(Number(currentOffer.distanceMeters ?? 0) / 1000).toFixed(1)} km
          </Text>
          <Text className="text-bodySmall text-text-secondary mb-md" numberOfLines={1}>
            {currentOffer.pickupAddress ?? 'Nearby'}
          </Text>
          <View className="flex-row gap-md">
            <TouchableOpacity className="flex-1 bg-surface-input rounded-lg py-md items-center" onPress={declineOffer}>
              <Text className="text-button text-text-secondary">Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-1 bg-brand-secondary rounded-lg py-md items-center"
              onPress={() => {
                acceptOffer();
                router.push('/(tabs)/active-trip');
              }}
            >
              <Text className="text-button text-text-inverse">Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Fare-bargaining offer (negotiation:offer socket event) */}
      {negotiationOffer !== null && activeTrip === null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border-2 border-brand-secondary">
          <View className="flex-row items-center mb-md">
            <Ionicons name="pricetag" size={18} color="#0EA5E9" />
            <Text className="text-heading3 text-text-primary ml-sm">{t('driver.fareOffer')}</Text>
          </View>
          <Text className="text-bodySmall text-text-secondary mb-xs">
            Rider offered ${Number(negotiationOffer.offeredAmount ?? 0).toFixed(2)} ·{' '}
            {negotiationOffer.vehicleType ?? 'ECONOMY'}
          </Text>
          <Text className="text-bodySmall text-text-secondary mb-md" numberOfLines={1}>
            {negotiationOffer.pickupAddress ?? 'Nearby'}
          </Text>
          <TouchableOpacity
            className="bg-brand-secondary rounded-lg py-md items-center"
            onPress={() => router.push('/(tabs)/negotiation-offer')}
          >
            <Text className="text-button text-text-inverse">Review offer</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Services (ADR-0018/0019 verticals) */}
      <View className="flex-row gap-md mb-lg">
        <TouchableOpacity
          className="flex-1 bg-surface-card rounded-xl p-md items-center border border-border"
          onPress={() => router.push('/(tabs)/shared-rides')}
        >
          <Ionicons name="people" size={20} color="#0EA5E9" />
          <Text className="text-caption text-text-secondary mt-xs">{t('shared.title')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-1 bg-surface-card rounded-xl p-md items-center border border-border"
          onPress={() => router.push('/(tabs)/jobs')}
        >
          <Ionicons name="briefcase" size={20} color="#0EA5E9" />
          <Text className="text-caption text-text-secondary mt-xs">{t('driver.jobs')}</Text>
        </TouchableOpacity>
      </View>

      {/* Idle / offline states */}
      {activeTrip === null && currentOffer === null && (
        <View className="bg-surface-card rounded-xl p-2xl items-center border border-border">
          {loading ? (
            <ActivityIndicator size="large" color="#10B981" />
          ) : (
            <>
              <View className="w-16 h-16 rounded-full bg-surface-input items-center justify-center mb-md">
                <Ionicons name={isOnline ? 'search-outline' : 'moon-outline'} size={28} color="#94A3B8" />
              </View>
              <Text className="text-body text-text-secondary text-center">
                {isOnline ? t('driver.waiting') : t('driver.goOnline')}
              </Text>
            </>
          )}
        </View>
      )}
    </ScrollView>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View className="flex-1 bg-surface-card rounded-xl p-md border border-border items-center">
      <Ionicons name={icon} size={20} color="#10B981" />
      <Text className="text-heading3 text-text-primary mt-xs">{value}</Text>
      <Text className="text-caption text-text-tertiary">{label}</Text>
    </View>
  );
}

function AddressRow({ dot, text, last }: { dot: string; text: string; last?: boolean }) {
  return (
    <View className={`flex-row items-center ${last ? '' : 'mb-sm'}`}>
      <View className={`w-2.5 h-2.5 rounded-full ${dot} mr-md`} />
      <Text className="flex-1 text-bodySmall text-text-secondary" numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}
