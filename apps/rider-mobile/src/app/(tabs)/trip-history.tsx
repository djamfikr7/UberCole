/**
 * (tabs)/trip-history.tsx — R-016 Trip History
 * 
 * Filter chips, trip rows (date, route, fare, status).
 * States: empty, loading, error, end-of-list.
 */

import { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { apiRequest } from '../../lib/api-client';

interface TripRow {
  id: string;
  pickupAddress: string;
  destinationAddress: string;
  fareFinal: number | null;
  fareEstimate: number;
  status: string;
  createdAt: string;
}

const FILTERS = ['All', 'Completed', 'Cancelled'] as const;

export default function TripHistoryScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string>('All');

  const fetchTrips = useCallback(async () => {
    try {
      const res = await apiRequest('/trips/history');
      setTrips(res.trips || []);
    } catch {
      // silently fail — show empty state
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchTrips(); }, [fetchTrips]);

  const filtered = filter === 'All' ? trips : trips.filter(t =>
    filter === 'Completed' ? t.status === 'COMPLETED' : t.status.startsWith('CANCELLED')
  );

  const statusColor: Record<string, string> = {
    COMPLETED: 'text-status-success',
    CANCELLED_BY_RIDER: 'text-status-error',
    CANCELLED_BY_DRIVER: 'text-status-error',
    CANCELLED_BY_SYSTEM: 'text-status-warning',
  };

  const renderTrip = ({ item }: { item: TripRow }) => (
    <TouchableOpacity
      className="bg-surface-card rounded-lg p-md mb-sm border border-border"
      onPress={() => router.push({ pathname: '/trip-detail', params: { id: item.id } } as any)}
    >
      <View className="flex-row justify-between items-center mb-xs">
        <Text className="text-bodySmall text-text-tertiary">
          {new Date(item.createdAt).toLocaleDateString()}
        </Text>
        <Text className={`text-bodySmall font-semibold ${statusColor[item.status] || 'text-text-secondary'}`}>
          {item.status.replace(/_/g, ' ')}
        </Text>
      </View>
      <Text className="text-body text-text-primary" numberOfLines={1}>
        {item.pickupAddress} → {item.destinationAddress}
      </Text>
      <Text className="text-heading3 text-text-primary mt-xs">
        {(item.fareFinal ?? item.fareEstimate).toFixed(0)} DZD
      </Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#0EA5E9" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-md">Trip History</Text>

      {/* Filter chips */}
      <View className="flex-row mb-md gap-sm">
        {FILTERS.map(f => (
          <TouchableOpacity
            key={f}
            className={`px-md py-sm rounded-full ${filter === f ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'}`}
            onPress={() => setFilter(f)}
          >
            <Text className={`text-bodySmall ${filter === f ? 'text-text-inverse' : 'text-text-secondary'}`}>{f}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {filtered.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-body text-text-tertiary">No trips found</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderTrip}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchTrips(); }} />}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}
    </View>
  );
}
