/**
 * (tabs)/ratings.tsx — Driver Ratings & Feedback
 *
 * Average rating, star histogram, and recent rider feedback.
 *
 * Endpoint: GET /api/v1/ratings/me → { avgRating, totalRatings, ratings[] }
 *   each rating: { score, comment, createdAt, trip: { pickupAddress, destinationAddress } }
 */

import { useCallback, useMemo, useState } from 'react';
import { View, Text, FlatList, RefreshControl, ActivityIndicator } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

interface Rating {
  id: string;
  score: number;
  comment: string | null;
  createdAt: string;
  trip?: { pickupAddress: string; destinationAddress: string } | null;
}

interface RatingsResponse {
  avgRating: number;
  totalRatings: number;
  ratings: Rating[];
}

function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <View className="flex-row">
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= n ? 'star' : 'star-outline'} size={size} color="#F59E0B" />
      ))}
    </View>
  );
}

export default function RatingsScreen() {
  const { t } = useI18n();
  const [data, setData] = useState<RatingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get<RatingsResponse>('/api/v1/ratings/me');
      setData(res);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void fetchData(); }, [fetchData]));

  const breakdown = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of data?.ratings ?? []) {
      const s = Math.round(r.score);
      if (s >= 1 && s <= 5) counts[s] = (counts[s] ?? 0) + 1;
    }
    return counts;
  }, [data]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  const avg = data?.avgRating ?? 0;
  const total = data?.totalRatings ?? 0;
  const ratings = data?.ratings ?? [];

  return (
    <View className="flex-1 bg-surface-background">
      <View style={{ paddingTop: 56, paddingHorizontal: 16, paddingBottom: 12 }}>
        <Text className="text-heading1 text-text-primary mb-lg">Ratings &amp; Feedback</Text>

        {/* Summary */}
        <View className="bg-surface-card rounded-xl p-lg border border-border flex-row items-center">
          <View className="items-center pr-lg mr-lg border-r border-border">
            <Text className="text-display text-text-primary">{avg.toFixed(1)}</Text>
            <Stars n={Math.round(avg)} size={16} />
            <Text className="text-caption text-text-tertiary mt-xs">{total} ratings</Text>
          </View>
          <View className="flex-1">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = breakdown[star] ?? 0;
              const pct = total > 0 ? (count / total) * 100 : 0;
              return (
                <View key={star} className="flex-row items-center mb-xs">
                  <Text className="text-caption text-text-tertiary w-4">{star}</Text>
                  <View className="flex-1 h-2 bg-surface-input rounded-full mx-sm overflow-hidden">
                    <View className="h-full bg-status-warning rounded-full" style={{ width: `${pct}%` }} />
                  </View>
                  <Text className="text-caption text-text-tertiary w-6">{count}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </View>

      <FlatList
        data={ratings}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchData(); }} tintColor="#10B981" />}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
        ListHeaderComponent={<Text className="text-heading3 text-text-primary mb-md">{t('driver.recentFeedback')}</Text>}
        ListEmptyComponent={
          <View className="items-center py-3xl">
            <Ionicons name="star-outline" size={40} color="#CBD5E1" />
            <Text className="text-body text-text-tertiary mt-md">{t('driver.noRatings')}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row justify-between items-center mb-sm">
              <Stars n={Math.round(item.score)} />
              <Text className="text-caption text-text-tertiary">{new Date(item.createdAt).toLocaleDateString()}</Text>
            </View>
            {item.trip != null && (
              <Text className="text-caption text-text-tertiary mb-sm" numberOfLines={1}>
                {item.trip.pickupAddress} → {item.trip.destinationAddress}
              </Text>
            )}
            {item.comment != null && item.comment.length > 0 ? (
              <Text className="text-bodySmall text-text-secondary italic">“{item.comment}”</Text>
            ) : (
              <Text className="text-bodySmall text-text-disabled italic">{t('driver.noComment')}</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}
