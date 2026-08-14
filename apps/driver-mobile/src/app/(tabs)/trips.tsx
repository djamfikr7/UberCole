/**
 * (tabs)/trips.tsx — Driver Trip History (D3 Panel 2)
 *
 * Day / Week / Month filter over the driver's trips, grouped as status cards
 * (Completed / Cancelled / active) with time and fare.
 *
 * Endpoint: GET /api/v1/trips?limit=100  (driver-scoped by the backend).
 */

import { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

interface Trip {
  id: string;
  status: string;
  pickupAddress: string;
  destinationAddress: string;
  fareEstimate: string | number;
  vehicleType: string;
  requestedAt: string;
  completedAt?: string | null;
}

interface TripsResponse {
  trips: Trip[];
}

type Range = 'Day' | 'Week' | 'Month';

const RANGES: Range[] = ['Day', 'Week', 'Month'];

const RANGE_DAYS: Record<Range, number> = { Day: 1, Week: 7, Month: 31 };

function statusTone(status: string): { label: string; cls: string; icon: keyof typeof Ionicons.glyphMap } {
  if (status === 'COMPLETED') return { label: 'Completed', cls: 'text-status-success', icon: 'checkmark-circle' };
  if (status.startsWith('CANCELLED')) return { label: 'Cancelled', cls: 'text-status-error', icon: 'close-circle' };
  return { label: status.replace(/_/g, ' ').toLowerCase(), cls: 'text-status-info', icon: 'time' };
}

function timeLabel(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function TripsScreen() {
  const { t } = useI18n();
  const [range, setRange] = useState<Range>('Week');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTrips = useCallback(async () => {
    setError(null);
    try {
      const res = await api.get<TripsResponse>('/api/v1/trips?limit=100');
      setTrips(res.trips);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load trips');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void fetchTrips(); }, [fetchTrips]));

  const filtered = useMemo(() => {
    const cutoff = Date.now() - RANGE_DAYS[range] * 24 * 60 * 60 * 1000;
    return trips.filter((t) => new Date(t.requestedAt).getTime() >= cutoff);
  }, [trips, range]);

  const completedCount = filtered.filter((t) => t.status === 'COMPLETED').length;
  const earned = filtered
    .filter((t) => t.status === 'COMPLETED')
    .reduce((sum, t) => sum + Number(t.fareEstimate ?? 0), 0);

  const renderItem = ({ item }: { item: Trip }) => {
    const tone = statusTone(item.status);
    return (
      <View className="bg-surface-card rounded-xl p-lg mb-md border border-border">
        <View className="flex-row items-center justify-between mb-sm">
          <View className="flex-row items-center">
            <Ionicons name={tone.icon} size={18} color={item.status === 'COMPLETED' ? '#10B981' : item.status.startsWith('CANCELLED') ? '#EF4444' : '#0EA5E9'} />
            <Text className={`text-body ml-sm ${tone.cls}`}>{tone.label}</Text>
          </View>
          <Text className="text-caption text-text-tertiary">{timeLabel(item.requestedAt)}</Text>
        </View>
        <Text className="text-bodySmall text-text-secondary" numberOfLines={1}>
          {item.pickupAddress}
        </Text>
        <Text className="text-bodySmall text-text-secondary mb-sm" numberOfLines={1}>
          {item.destinationAddress}
        </Text>
        <View className="flex-row justify-between pt-sm border-t border-border">
          <Text className="text-caption text-text-tertiary">{item.vehicleType}</Text>
          <Text className="text-bodySmall text-text-primary">${Number(item.fareEstimate ?? 0).toFixed(2)}</Text>
        </View>
      </View>
    );
  };

  return (
    <View className="flex-1 bg-surface-background">
      <View style={{ paddingTop: 56, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Text className="text-heading1 text-text-primary mb-md">Trip History</Text>

        {/* Range filter */}
        <View className="flex-row bg-surface-input rounded-lg p-xs mb-md">
          {RANGES.map((r) => (
            <TouchableOpacity
              key={r}
              className={`flex-1 py-sm rounded-md items-center ${range === r ? 'bg-brand-secondary' : ''}`}
              onPress={() => setRange(r)}
            >
              <Text className={`text-button ${range === r ? 'text-text-inverse' : 'text-text-secondary'}`}>{r}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Summary */}
        <View className="flex-row gap-md">
          <View className="flex-1 bg-surface-card rounded-lg p-md border border-border">
            <Text className="text-heading3 text-text-primary">{completedCount}</Text>
            <Text className="text-caption text-text-tertiary">{t('driver.completed')}</Text>
          </View>
          <View className="flex-1 bg-surface-card rounded-lg p-md border border-border">
            <Text className="text-heading3 text-brand-secondary">${earned.toFixed(2)}</Text>
            <Text className="text-caption text-text-tertiary">{t('driver.earned')}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#10B981" />
        </View>
      ) : error !== null ? (
        <View className="flex-1 items-center justify-center px-xl">
          <Text className="text-bodySmall text-status-error text-center">{error}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchTrips(); }} tintColor="#10B981" />}
          ListEmptyComponent={
            <View className="items-center py-3xl">
              <Ionicons name="receipt-outline" size={40} color="#CBD5E1" />
              <Text className="text-body text-text-tertiary mt-md">{t('driver.noTrips')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}
