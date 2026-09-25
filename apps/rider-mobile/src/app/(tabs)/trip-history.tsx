/**
 * (tabs)/trip-history.tsx — R-014 Trip History (list).
 *
 * The rider's past trips, newest first. Filter chips (All / Completed /
 * Cancelled), pull-to-refresh, and tappable rows that open Trip Detail (R-014).
 *
 * Data: GET /trips returns `{ trips, pagination }` (rider sees their own).
 * Decimal fare fields serialize as strings, so we parse them for display.
 */

import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, useI18n } from '@ubercole/shared';
import type { Locale } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Backend shape (GET /trips)
// ---------------------------------------------------------------------------

interface TripRow {
  id: string;
  pickupAddress: string;
  destinationAddress: string;
  fareFinal: string | null;
  fareEstimate: string;
  status: string;
  requestedAt: string;
}

interface TripsResponse {
  trips: TripRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const FILTERS = ['All', 'Completed', 'Cancelled'] as const;
type Filter = (typeof FILTERS)[number];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtMoney(v: string | null | undefined, locale: Locale): string {
  const n = Number(v ?? 0);
  return formatCurrency(Number.isFinite(n) ? n : 0, locale);
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function statusLabel(status: string): string {
  switch (status) {
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED_BY_RIDER':
    case 'CANCELLED_BY_DRIVER':
      return 'Cancelled';
    case 'NO_DRIVER_FOUND':
      return 'No driver';
    default:
      return status.replace(/_/g, ' ');
  }
}

/** Badge color per status (brand tokens — there are no `status.*` colors). */
function statusColor(status: string): string {
  if (status === 'COMPLETED') return '#10B981';
  if (status.startsWith('CANCELLED') || status === 'NO_DRIVER_FOUND') return '#EF4444';
  return '#F59E0B';
}

function matchesFilter(status: string, filter: Filter): boolean {
  if (filter === 'All') return true;
  if (filter === 'Completed') return status === 'COMPLETED';
  return status.startsWith('CANCELLED') || status === 'NO_DRIVER_FOUND';
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function TripHistoryScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('All');

  const fetchTrips = useCallback(async () => {
    const res = await apiRequest<TripsResponse>('/trips?limit=50');
    if (res.ok && res.data.trips) setTrips(res.data.trips);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void fetchTrips();
  }, [fetchTrips]);

  const filtered = trips.filter((t) => matchesFilter(t.status, filter));

  const renderTrip = ({ item }: { item: TripRow }) => {
    const color = statusColor(item.status);
    return (
      <TouchableOpacity
        className="bg-surface-card rounded-lg p-md mb-sm border border-border"
        activeOpacity={0.8}
        onPress={() => router.push({ pathname: '/(tabs)/trip-detail', params: { id: item.id } })}
      >
        <View className="flex-row justify-between items-center mb-xs">
          <Text className="text-caption text-text-tertiary">{fmtDate(item.requestedAt)}</Text>
          <View className="rounded-full px-sm py-xs" style={{ backgroundColor: `${color}1A` }}>
            <Text className="text-caption" style={{ color }}>
              {statusLabel(item.status)}
            </Text>
          </View>
        </View>

        {/* Route */}
        <View className="flex-row items-center mb-xs">
          <View className="w-2 h-2 rounded-full bg-brand-primary mr-sm" />
          <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={1}>
            {item.pickupAddress}
          </Text>
        </View>
        <View className="flex-row items-center mb-sm">
          <View className="w-2 h-2 rounded-full bg-brand-danger mr-sm" />
          <Text className="text-bodySmall text-text-secondary flex-1" numberOfLines={1}>
            {item.destinationAddress}
          </Text>
        </View>

        <View className="flex-row justify-between items-center">
          <Text className="text-heading3 text-text-primary">
            {fmtMoney(item.fareFinal ?? item.fareEstimate, locale)}
          </Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-md">{t('trip.history')}</Text>

      {/* Filter chips */}
      <View className="flex-row mb-md">
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            className={`px-md py-sm rounded-full mr-sm ${
              filter === f ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'
            }`}
            onPress={() => setFilter(f)}
          >
            <Text className={`text-bodySmall ${filter === f ? 'text-text-inverse' : 'text-text-secondary'}`}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0EA5E9" />
        </View>
      ) : filtered.length === 0 ? (
        <View className="flex-1 items-center justify-center px-lg">
          <Ionicons name="car-outline" size={48} color="#94A3B8" />
          <Text className="text-body text-text-tertiary mt-md text-center">
            {filter === 'All' ? 'No trips yet' : `No ${filter.toLowerCase()} trips`}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderTrip}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void fetchTrips();
              }}
              tintColor="#0EA5E9"
            />
          }
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}
    </View>
  );
}
