/**
 * (tabs)/call-history.tsx — Call history (P06).
 *
 * Lists the rider's in-app calls (GET /calls/history) with trip context,
 * duration and recording indicator. Localized (AR/EN/FR).
 */

import { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface CallRecord {
  id: string;
  tripId: string | null;
  status: string;
  startedAt: string;
  endedAt?: string | null;
  durationSec?: number | null;
  hasRecording?: boolean;
  direction?: string;
  trip?: { pickupAddress?: string; destinationAddress?: string; status?: string } | null;
}

export default function CallHistoryScreen() {
  const router = useRouter();
  const { t, formatDate, formatTime } = useI18n();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (asRefresh = false) => {
    if (asRefresh) setRefreshing(true);
    const res = await apiRequest<{ calls: CallRecord[] }>('/calls/history');
    if (res.ok) {
      setCalls(res.data.calls ?? []);
      setError(null);
    } else {
      setError(res.error ?? 'Failed to load call history');
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const statusIcon = (s: string, direction?: string) => {
    if (s === 'ACTIVE' || s === 'ENDED') return direction === 'OUTGOING' ? 'call' : 'call-outline';
    if (s === 'MISSED') return 'call-outline';
    return 'call';
  };
  const statusColor = (s: string) => (s === 'MISSED' || s === 'REJECTED' ? '#EF4444' : '#10B981');

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
    >
      <View className="flex-row items-center mb-md">
        <TouchableOpacity onPress={() => router.back()} className="mr-sm p-xs">
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('call.history')}</Text>
      </View>

      {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

      {loading ? (
        <ActivityIndicator className="mt-xl" color="#0EA5E9" />
      ) : calls.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('chat.empty')}</Text>
      ) : (
        calls.map((c) => (
          <View key={c.id} className="bg-surface-card rounded-xl border border-border p-md mb-sm flex-row items-center">
            <View className="w-10 h-10 rounded-full items-center justify-center bg-surface-input mr-md">
              <Ionicons name={statusIcon(c.status, c.direction)} size={18} color={statusColor(c.status)} />
            </View>
            <View className="flex-1">
              <Text className="text-body text-text-primary">
                {c.direction === 'OUTGOING' ? t('call.outgoing') : t('call.incoming')} ·{' '}
                {c.status === 'ACTIVE' ? t('call.active') : c.status === 'RINGING' ? t('call.ringing') : c.status === 'MISSED' ? t('call.missed') : t('call.ended')}
              </Text>
              <Text className="text-caption text-text-tertiary mt-xs">
                {formatDate(c.startedAt)} {formatTime(c.startedAt)}
                {c.durationSec != null && c.durationSec > 0 ? ` · ${c.durationSec}s` : ''}
                {c.hasRecording ? ` · 🎙 ${t('call.record')}` : ''}
              </Text>
              {c.trip != null && (
                <Text className="text-caption text-text-secondary mt-xs" numberOfLines={1}>
                  {c.trip.pickupAddress} → {c.trip.destinationAddress}
                </Text>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}
