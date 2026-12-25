/**
 * (tabs)/quests.tsx — Driver Quests / Gamification (G5).
 *
 * Lists active quests with live progress (completedTrips / targetTrips),
 * claimable bonuses credit the driver wallet once (QUEST_BONUS ledger row).
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

interface DriverQuest {
  id: string;
  title: string;
  description: string | null;
  targetTrips: number;
  bonusAmount: number;
  validTo: string;
  completedTrips: number;
  isCompleted: boolean;
  bonusPaid: boolean;
}

export default function DriverQuestsScreen() {
  const qc = useQueryClient();
  const { t, formatCurrency, formatDate } = useI18n();
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { data, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['driver-quests'],
    queryFn: () => api.get<{ quests: DriverQuest[] }>('/api/v1/quests/me'),
  });

  const claim = useMutation({
    mutationFn: async (questId: string) => {
      setClaimingId(questId);
      setMessage(null);
      try {
        const res = await api.post<{ claimed: boolean; bonusAmount?: number }>(`/api/v1/quests/${questId}/claim`);
        setMessage(`${t('quests.claimed')} — ${formatCurrency(res.bonusAmount ?? 0)}`);
      } finally {
        setClaimingId(null);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['driver-quests'] }),
  });

  const quests = data?.quests ?? [];

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
    >
      <Text className="text-2xl font-bold text-slate-800 mb-1">{t('nav.quests')}</Text>
      <Text className="text-sm text-slate-500 mb-4">{t('quests.progress')}</Text>

      {message && (
        <Text className="mb-3 text-sm font-medium text-green-600 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
          {message}
        </Text>
      )}

      {isLoading ? (
        <ActivityIndicator size="large" color="#FB2576" className="mt-10" />
      ) : quests.length === 0 ? (
        <View className="items-center py-16">
          <Ionicons name="trophy-outline" size={40} color="#8C8294" />
          <Text className="text-slate-400 mt-3">{t('quests.noActive')}</Text>
        </View>
      ) : (
        quests.map((q: DriverQuest) => {
          const pct = Math.min(100, Math.round((q.completedTrips / q.targetTrips) * 100));
          const done = q.isCompleted && !q.bonusPaid;
          return (
            <View key={q.id} className="bg-white rounded-2xl border border-slate-200 p-4 mb-3">
              <View className="flex-row items-start justify-between">
                <View className="flex-1 mr-3">
                  <Text className="font-semibold text-slate-800">{q.title}</Text>
                  {q.description && <Text className="text-xs text-slate-500 mt-0.5">{q.description}</Text>}
                </View>
                <Text className="font-bold text-sky-600">{formatCurrency(q.bonusAmount)}</Text>
              </View>

              {/* Progress bar */}
              <View className="mt-3">
                <View className="flex-row justify-between text-xs mb-1">
                  <Text className="text-slate-500">
                    {q.completedTrips}/{q.targetTrips} {t('quests.trips')}
                  </Text>
                  <Text className="text-slate-400">
                    {t('quests.expires')} {formatDate(q.validTo)}
                  </Text>
                </View>
                <View className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <View className="h-2 rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                </View>
              </View>

              {q.bonusPaid ? (
                <View className="mt-3 rounded-lg bg-green-50 border border-green-200 py-2 items-center">
                  <Text className="text-green-700 text-sm font-medium">✓ {t('quests.claimed')}</Text>
                </View>
              ) : (
                <TouchableOpacity
                  className={`mt-3 rounded-lg py-2.5 items-center ${done ? 'bg-slate-900' : 'bg-slate-200'}`}
                  disabled={!done || claimingId === q.id}
                  onPress={() => claim.mutate(q.id)}
                >
                  {claimingId === q.id ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text className={`font-semibold ${done ? 'text-white' : 'text-slate-400'}`}>
                      {done ? t('quests.claim') : `${q.completedTrips}/${q.targetTrips}`}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
