import { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, RefreshControl } from 'react-native';
import { api } from '../../lib/api-client';

interface Rating {
  id: string;
  stars: number;
  comment: string | null;
  trip: { pickupAddress: string; destinationAddress: string; completedAt: string };
  rider: { fullName: string };
}

interface RatingSummary {
  average: number;
  total: number;
  breakdown: Record<number, number>;
}

export default function RatingsScreen() {
  const [summary, setSummary] = useState<RatingSummary>({ average: 0, total: 0, breakdown: {} });
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [sumRes, listRes] = await Promise.all([
        api.get<RatingSummary>('/api/v1/driver/ratings/summary'),
        api.get<{ ratings: Rating[] }>('/api/v1/driver/ratings?limit=20'),
      ]);
      setSummary(sumRes);
      setRatings(listRes.ratings || []);
    } catch { /* silent */ } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const renderStars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <Text className="text-gray-400">Loading...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <View className="px-4 pt-14 pb-3 bg-white border-b border-gray-100">
        <Text className="text-xl font-bold text-gray-900 mb-4">Ratings & Feedback</Text>

        {/* Summary card */}
        <View className="flex-row items-center mb-4">
          <View className="items-center mr-6">
            <Text className="text-4xl font-bold text-gray-900">{summary.average.toFixed(1)}</Text>
            <Text className="text-yellow-500 text-lg">{renderStars(Math.round(summary.average))}</Text>
            <Text className="text-xs text-gray-500 mt-1">{summary.total} ratings</Text>
          </View>
          <View className="flex-1">
            {[5, 4, 3, 2, 1].map(star => {
              const count = summary.breakdown[star] || 0;
              const pct = summary.total > 0 ? (count / summary.total) * 100 : 0;
              return (
                <View key={star} className="flex-row items-center mb-1">
                  <Text className="text-xs text-gray-500 w-4">{star}</Text>
                  <View className="flex-1 h-2 bg-gray-100 rounded-full mx-2 overflow-hidden">
                    <View className="h-full bg-yellow-400 rounded-full" style={{ width: `${pct}%` }} />
                  </View>
                  <Text className="text-xs text-gray-400 w-8">{count}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      {/* Recent ratings */}
      <FlatList
        data={ratings}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        contentContainerClassName="p-4"
        ListHeaderComponent={<Text className="font-semibold text-gray-700 mb-3">Recent Feedback</Text>}
        ListEmptyComponent={<Text className="text-center text-gray-400 mt-6">No ratings yet</Text>}
        renderItem={({ item }) => (
          <View className="bg-white rounded-xl p-4 mb-3">
            <View className="flex-row justify-between items-center mb-1">
              <Text className="font-medium text-gray-800">{item.rider?.fullName || 'Rider'}</Text>
              <Text className="text-yellow-500">{renderStars(item.stars)}</Text>
            </View>
            <Text className="text-xs text-gray-400 mb-2">
              {item.trip?.pickupAddress} → {item.trip?.destinationAddress}
            </Text>
            {item.comment ? (
              <Text className="text-sm text-gray-600 italic">"{item.comment}"</Text>
            ) : (
              <Text className="text-sm text-gray-300 italic">No comment</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}
