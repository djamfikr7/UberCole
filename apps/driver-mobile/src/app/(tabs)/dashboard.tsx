/**
 * (tabs)/dashboard.tsx — Driver Home (D-006)
 *
 * Driver home screen: online/offline hero, today's earnings, wallet balance,
 * current trip, loyalty tier and socket-driven ride / negotiation offers.
 * Tapping the active trip card opens the navigation flow (active-trip).
 *
 * Endpoints:
 *   GET /api/v1/drivers/me            — profile (rating, status)
 *   GET /api/v1/drivers/me/earnings   — today's totals
 *   GET /api/v1/wallet               — available balance
 *   GET /api/v1/trips?status=active   — current trip (polled)
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, Switch, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useI18n } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';
import { useDriverStore, reportDriverLocation } from '../../store/driver-store';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api-client';
import { startDriverTracking, stopDriverTracking } from '../../lib/background-location';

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
  const { status, setStatus, currentOffer, offerExpiresAt, acceptOffer, declineOffer, negotiationOffer, statusRejection, clearStatusRejection } = useDriverStore();
  const isOnline = status === 'ONLINE';
  const { isDark } = useTheme();
  const { t, formatCurrency } = useI18n();

  // Icon colors cannot come from className.
  const ink = isDark ? '#F7F2F5' : '#17121C';
  const muted = isDark ? '#918397' : '#8C8294';
  const mint = isDark ? '#37E0AE' : '#0E9F7B';
  const signal = '#FB2576';

  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [profile, setProfile] = useState<DriverProfile | null>(null);
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [suspension, setSuspension] = useState<{ isSuspended: boolean; reason: string | null } | null>(null);
  const isSuspended = suspension?.isSuspended === true;
  // Set while a toggleOnline PATCH is in flight so loadStats never reverts an
  // optimistic status with a stale DB snapshot.
  const toggleInFlightRef = useRef(false);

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
      if (meRes) {
        setProfile(meRes.driver);
        // Authoritative DB status on cold start: the store defaults to OFFLINE
        // before anything loads, so without this sync an ONLINE driver emits
        // OFFLINE at socket connect and disappears from matching ("driver not
        // found"). Calling setStatus also re-seeds GEO and requeues pending
        // trips on the backend. Skip while a toggle is in flight (or after a
        // suspension rejection) so a stale GET cannot undo the local status.
        const serverStatus = meRes.driver.status;
        if (serverStatus === 'ONLINE' || serverStatus === 'OFFLINE') {
          const localStatus = useDriverStore.getState().status;
          if (!toggleInFlightRef.current && !useDriverStore.getState().statusRejection && localStatus !== serverStatus) {
            await useDriverStore.getState().setStatus(serverStatus);
          }
        }
      }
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
    const timer = setInterval(() => void loadActiveTrip(), 5000);
    return () => clearInterval(timer);
  }, [loadActiveTrip]);

  // Stream location to the backend while ONLINE so the driver is visible to
  // GEO-based matching and negotiation fan-out. Uses real device GPS
  // (expo-location, permission requested once). Never invent a position: if
  // GPS gives nothing we keep the last real fix the server already has, so
  // matching can never send us a ride from a made-up location.
  const permRef = useRef<'granted' | 'denied' | null>(null);
  useEffect(() => {
    if (!isOnline) return;
    let cancelled = false;
    // Foreground service: keeps the process (and the socket) alive while the
    // app is backgrounded so the driver stays visible to matching.
    void startDriverTracking();
    const locate = async () => {
      try {
        if (permRef.current === null) {
          const req = await Location.requestForegroundPermissionsAsync();
          if (cancelled) return;
          permRef.current = req.status === 'granted' ? 'granted' : 'denied';
        }
        if (permRef.current === 'granted') {
          // Last known fix is instant; the precise fix is bounded so a cold
          // GPS never blocks the position stream (matching needs a GEO entry).
          const last = await Location.getLastKnownPositionAsync();
          const pos =
            last ??
            (await Promise.race([
              Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
            ]));
          if (!cancelled && pos) {
            reportDriverLocation(pos.coords.latitude, pos.coords.longitude);
          }
        }
      } catch {
        /* GPS hiccup — keep the last real position reported earlier */
      }
    };
    void locate();
    const timer = setInterval(() => void locate(), 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      void stopDriverTracking();
    };
  }, [isOnline]);

  function toggleOnline() {
    if (isSuspended) return;
    const next = isOnline ? 'OFFLINE' : 'ONLINE';
    toggleInFlightRef.current = true;
    clearStatusRejection();
    void setStatus(next);
    void api
      .patch('/api/v1/drivers/me', { status: next })
      .then(() => {
        // PATCH settled: reconcile with the server's authoritative status only
        // if the toggle was not already rolled back by a socket rejection.
        const state = useDriverStore.getState();
        if (state.statusRejection) return;
        const serverStatus = next === 'ONLINE' ? 'ONLINE' : 'OFFLINE';
        if (state.status !== serverStatus) void state.setStatus(serverStatus);
      })
      .catch(() => {
        // PATCH failed (e.g. 409 DRIVER_SUSPENDED): undo the optimistic status.
        const state = useDriverStore.getState();
        if (!state.statusRejection) {
          void state.setStatus(isOnline ? 'ONLINE' : 'OFFLINE');
        }
      })
      .finally(() => {
        toggleInFlightRef.current = false;
      });
  }

  // Surface a backend driver:status:rejected reason to the driver (in addition
  // to the store's local status rollback).
  useEffect(() => {
    if (!statusRejection) return;
    const reason = statusRejection.reason;
    Alert.alert(
      t('driver.accountSuspended', 'Account suspended'),
      reason === 'DRIVER_SUSPENDED' ? 'Your account is suspended — contact support to go online.' : `Status change rejected: ${reason}`,
    );
    void loadStats();
  }, [statusRejection, t, loadStats]);

  const firstName = (user?.fullName ?? 'Driver').split(' ')[0] ?? 'Driver';
  const rating = profile?.ratingAvg != null ? Number(profile.ratingAvg).toFixed(1) : '—';

  // Loyalty tier card (P04) — driver privileges: payout bonus %, heatmap access.
  const loyaltyQuery = useQuery({
    queryKey: ['loyalty', 'me'],
    queryFn: async () => {
      const res = await api.get<{ tier: string; benefits: { rewardPct: number; heatmapAccess: boolean; feeReductionPct: number } }>('/api/v1/loyalty/me');
      return res;
    },
    refetchInterval: 30000,
  });
  const tier = loyaltyQuery.data?.tier ?? null;
  const tierColor: Record<string, string> = { BRONZE: '#B45309', SILVER: '#64748B', GOLD: '#FFB020', PLATINUM: '#B8337F' };
  const tierBg = tier ? tierColor[tier] ?? '#B45309' : '#B45309';

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 32 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); void loadStats(); }}
          tintColor={signal}
        />
      }
    >
      {/* Header */}
      <View className="flex-row items-center mb-lg">
        <View className="w-12 h-12 rounded-full bg-brand-primary items-center justify-center mr-md">
          <Text className="text-heading3 text-brand-ink">{firstName.charAt(0).toUpperCase()}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-caption text-text-tertiary">{t('driver.welcomeBack')}</Text>
          <Text className="text-heading2 text-text-primary">{firstName}</Text>
        </View>
        <TouchableOpacity
          className="w-11 h-11 rounded-full bg-surface-card border border-border items-center justify-center"
          onPress={() => router.push('/(tabs)/notifications')}
          accessibilityRole="button"
          accessibilityLabel={t('nav.notifications')}
          activeOpacity={0.8}
        >
          <Ionicons name="notifications-outline" size={20} color={ink} />
        </TouchableOpacity>
      </View>

      {/* Suspension banner (audit D9) — suspended drivers cannot go online */}
      {suspension?.isSuspended === true && (
        <View className="rounded-xl p-md mb-lg border bg-brand-danger/10 border-brand-danger/40 flex-row items-start">
          <Ionicons name="alert-circle" size={20} color="#FF5A6E" />
          <View className="flex-1 ml-sm">
            <Text className="text-body font-semibold text-brand-danger">{t('driver.accountSuspended', 'Account suspended')}</Text>
            <Text className="text-bodySmall text-text-secondary mt-xs">
              {suspension.reason ?? 'Contact support to restore your account.'}
            </Text>
          </View>
        </View>
      )}

      {/* Online hero */}
      <View className="rounded-2xl bg-surface-dark-card p-lg mb-lg">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center flex-1">
            <View
              className="w-12 h-12 rounded-full items-center justify-center mr-md"
              style={{ backgroundColor: isOnline ? 'rgba(55,224,174,0.16)' : 'rgba(255,255,255,0.08)' }}
            >
              <Ionicons name={isOnline ? 'radio' : 'moon-outline'} size={22} color={isOnline ? mint : muted} />
            </View>
            <View className="flex-1">
              <Text className="text-heading3 text-white">
                {isOnline ? t('driver.online') : t('driver.offline')}
              </Text>
              <Text className="text-caption text-text-tertiary">
                {isOnline ? t('driver.receiving') : t('driver.goOnline')}
              </Text>
            </View>
          </View>
          <Switch
            value={isOnline}
            disabled={isSuspended}
            onValueChange={toggleOnline}
            trackColor={{ true: '#37E0AE', false: '#3A3145' }}
            thumbColor="#FFFFFF"
          />
        </View>
        <View className="flex-row mt-lg gap-md">
          <View className="flex-1 rounded-xl bg-white/5 px-md py-sm">
            <Text className="text-caption text-text-tertiary">{t('common.today')}</Text>
            <Text className="text-heading3 text-white">
              {earnings ? formatCurrency(Number(earnings.totalEarnings)) : '—'}
            </Text>
          </View>
          <View className="flex-1 rounded-xl bg-white/5 px-md py-sm">
            <Text className="text-caption text-text-tertiary">{t('nav.trips')}</Text>
            <Text className="text-heading3 text-white">{earnings ? String(earnings.totalTrips) : '—'}</Text>
          </View>
          <View className="flex-1 rounded-xl bg-white/5 px-md py-sm">
            <Text className="text-caption text-text-tertiary">{t('loyalty.stats.rating')}</Text>
            <View className="flex-row items-center">
              <Ionicons name="star" size={14} color="#FFB020" />
              <Text className="text-heading3 text-white ml-xs">{rating}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Wallet balance */}
      <TouchableOpacity
        className="bg-surface-card rounded-xl p-lg mb-lg border border-border flex-row items-center justify-between"
        onPress={() => router.push('/(tabs)/earnings')}
        activeOpacity={0.85}
      >
        <View className="flex-row items-center">
          <View className="w-11 h-11 rounded-full bg-brand-secondary/15 items-center justify-center mr-md">
            <Ionicons name="wallet" size={20} color={mint} />
          </View>
          <View>
            <Text className="text-caption text-text-tertiary">{t('payment.balance')}</Text>
            <Text className="text-heading2 text-text-primary">{balance !== null ? formatCurrency(balance) : '—'}</Text>
          </View>
        </View>
        <View className="w-10 h-10 rounded-full bg-surface-input items-center justify-center">
          <Ionicons name="chevron-forward" size={20} color={ink} />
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
              {t('loyalty.heatmap')}: {loyaltyQuery.data?.benefits?.heatmapAccess ? t('common.online', 'On') : '—'}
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
          <AddressRow dot="bg-brand-primary" text={activeTrip.pickupAddress} />
          <AddressRow dot="bg-brand-danger" text={activeTrip.destinationAddress} last />
          <View className="flex-row justify-between mt-md pt-md border-t border-border mb-md">
            <Text className="text-bodySmall text-text-secondary">
              {t('ride.total')} {formatCurrency(Number(activeTrip.fareEstimate))}
            </Text>
            <Text className="text-bodySmall text-text-secondary">{activeTrip.paymentMethod}</Text>
          </View>
          <TouchableOpacity
            className="bg-brand-primary rounded-lg py-md items-center flex-row justify-center"
            onPress={() => router.push('/(tabs)/active-trip')}
            activeOpacity={0.85}
          >
            <Ionicons name="navigate" size={16} color="#190610" />
            <Text className="text-button text-brand-ink ml-xs">
              {activeTrip.status === 'IN_PROGRESS' ? t('driver.continue') : t('driver.viewNavigation', 'View navigation')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Ride offer (from socket) */}
      {currentOffer !== null && activeTrip === null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border-2 border-status-success">
          <View className="flex-row items-center justify-between mb-md">
            <View className="flex-row items-center">
              <View className="w-9 h-9 rounded-full bg-status-success/15 items-center justify-center mr-sm">
                <Ionicons name="notifications" size={18} color={mint} />
              </View>
              <Text className="text-heading3 text-text-primary">{t('driver.newOffer')}</Text>
            </View>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/incoming-request')}
              accessibilityRole="button"
              accessibilityLabel="Open full ride request"
              hitSlop={8}
            >
              <Ionicons name="chevron-forward" size={18} color={muted} />
            </TouchableOpacity>
          </View>
          <View className="flex-row items-center mb-xs">
            <Text className="text-heading3 text-text-primary">
              {formatCurrency(Number(currentOffer.fare ?? 0))}
            </Text>
            <Text className="text-bodySmall text-text-secondary ml-md">
              {((Number(currentOffer.distanceMeters ?? 0)) / 1000).toFixed(1)} km
            </Text>
          </View>
          <View className="flex-row items-center mb-md">
            <Ionicons name="location" size={13} color={signal} />
            <Text className="text-bodySmall text-text-secondary ml-xs" numberOfLines={1}>
              {currentOffer.pickupAddress ?? 'Nearby'}
            </Text>
            {offerExpiresAt !== null && (
              <Text className="text-caption text-text-tertiary ml-sm">
                {Math.max(0, Math.ceil((offerExpiresAt - Date.now()) / 1000))}s
              </Text>
            )}
          </View>
          <View className="flex-row gap-md">
            <TouchableOpacity
              className="flex-1 bg-surface-input rounded-lg py-md items-center"
              onPress={declineOffer}
              activeOpacity={0.8}
            >
              <Text className="text-button text-text-secondary">Decline</Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="flex-1 bg-brand-secondary rounded-lg py-md items-center"
              onPress={() => {
                if (acceptOffer()) router.push('/(tabs)/active-trip');
                else Alert.alert(t('driver.offerExpired', 'Offer expired'), 'This ride request has expired.');
              }}
              activeOpacity={0.85}
            >
              <Text className="text-button text-brand-ink">Accept</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Fare-bargaining offer (negotiation:offer socket event) */}
      {negotiationOffer !== null && activeTrip === null && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border-2 border-brand-primary">
          <View className="flex-row items-center mb-md">
            <View className="w-9 h-9 rounded-full bg-brand-primary/15 items-center justify-center mr-sm">
              <Ionicons name="pricetag" size={18} color={signal} />
            </View>
            <Text className="text-heading3 text-text-primary">{t('driver.fareOffer')}</Text>
          </View>
          <Text className="text-bodySmall text-text-secondary mb-xs">
            Rider offered {formatCurrency(Number(negotiationOffer.offeredAmount ?? 0))} · {negotiationOffer.vehicleType ?? 'ECONOMY'}
          </Text>
          <Text className="text-bodySmall text-text-secondary mb-md" numberOfLines={1}>
            {negotiationOffer.pickupAddress ?? 'Nearby'}
          </Text>
          <TouchableOpacity
            className="bg-brand-primary rounded-lg py-md items-center"
            onPress={() => router.push('/(tabs)/negotiation-offer')}
            activeOpacity={0.85}
          >
            <Text className="text-button text-brand-ink">Review offer</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Services (ADR-0018/0019 verticals) */}
      <View className="flex-row gap-md mb-lg">
        <TouchableOpacity
          className="flex-1 bg-surface-card rounded-xl p-md items-center border border-border"
          onPress={() => router.push('/(tabs)/shared-rides')}
          activeOpacity={0.8}
        >
          <Ionicons name="people" size={20} color={signal} />
          <Text className="text-caption text-text-secondary mt-xs">{t('shared.title')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className="flex-1 bg-surface-card rounded-xl p-md items-center border border-border"
          onPress={() => router.push('/(tabs)/jobs')}
          activeOpacity={0.8}
        >
          <Ionicons name="briefcase" size={20} color={signal} />
          <Text className="text-caption text-text-secondary mt-xs">{t('driver.jobs')}</Text>
        </TouchableOpacity>
      </View>

      {/* Idle / offline states */}
      {activeTrip === null && currentOffer === null && (
        <View className="bg-surface-card rounded-xl p-2xl items-center border border-border">
          {loading ? (
            <ActivityIndicator size="large" color={signal} />
          ) : (
            <>
              <View className={`w-16 h-16 rounded-full items-center justify-center mb-md ${isOnline ? 'bg-status-success/15' : 'bg-surface-input'}`}>
                <Ionicons name={isOnline ? 'search-outline' : 'moon-outline'} size={28} color={isOnline ? mint : muted} />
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
