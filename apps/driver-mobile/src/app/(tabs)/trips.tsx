/**
 * (tabs)/trips.tsx — Driver trip history
 *
 * Fetches trips from GET /api/v1/trips, shows them in a FlatList
 * with status badges, fare amount, pickup/destination addresses.
 */

import { useEffect, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { api } from '../../lib/api-client';

interface Trip {
  id: string;
  status: string;
  pickupAddress: string;
  destinationAddress: string;
  fareEstimate: number;
  vehicleType: string;
  requestedAt: string;
}

interface TripsResponse {
  trips: Trip[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const statusColors: Record<string, string> = {
  COMPLETED: '#10b981',
  IN_PROGRESS: '#3b82f6',
  MATCHED: '#3b82f6',
  DRIVER_ARRIVING: '#3b82f6',
  MATCHING: '#f59e0b',
  REQUESTED: '#f59e0b',
  CANCELLED_BY_RIDER: '#ef4444',
  CANCELLED_BY_DRIVER: '#ef4444',
};

export default function TripsScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchTrips() {
    try {
      setError(null);
      const res = await api.get<TripsResponse>('/api/v1/trips?limit=50');
      setTrips(res.trips);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load trips');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    fetchTrips();
  }, []);

  function onRefresh() {
    setRefreshing(true);
    fetchTrips();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  if (error !== null) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  if (trips.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>No trips yet</Text>
      </View>
    );
  }

  const renderItem = ({ item }: { item: Trip }) => {
    const statusColor = statusColors[item.status] ?? '#64748b';

    return (
      <View style={styles.tripCard}>
        <View style={styles.tripHeader}>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
            <Text style={[styles.statusText, { color: statusColor }]}>{item.status.replace(/_/g, ' ')}</Text>
          </View>
          <Text style={styles.fareText}>${item.fareEstimate?.toFixed(2)}</Text>
        </View>

        <Text style={styles.addressText} numberOfLines={1}>pickup {item.pickupAddress}</Text>
        <Text style={styles.addressText} numberOfLines={1}>dropoff {item.destinationAddress}</Text>

        <View style={styles.tripFooter}>
          <Text style={styles.metaText}>{item.vehicleType}</Text>
          <Text style={styles.metaText}>{new Date(item.requestedAt).toLocaleDateString()}</Text>
          <Text style={styles.tripId}>#{item.id.slice(-6)}</Text>
        </View>
      </View>
    );
  };

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={trips}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3b82f6" />}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16 },
  center: { flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' },
  tripCard: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12 },
  tripHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontSize: 12, fontWeight: '600' },
  fareText: { color: '#10b981', fontSize: 18, fontWeight: 'bold' },
  addressText: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  tripFooter: { flexDirection: 'row', gap: 12, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#334155' },
  metaText: { color: '#64748b', fontSize: 12 },
  tripId: { color: '#64748b', fontSize: 12, fontFamily: 'monospace', marginLeft: 'auto' },
  error: { color: '#ef4444', fontSize: 14 },
  empty: { color: '#64748b', fontSize: 16 },
});
