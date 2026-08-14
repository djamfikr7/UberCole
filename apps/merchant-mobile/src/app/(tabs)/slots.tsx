/**
 * (tabs)/slots.tsx — Grocery pickup slots manager.
 *
 * List existing slots (GET /merchants/me) and add new ones
 * (POST /merchants/:id/slots — owner-scoped). Localized AR/EN/FR.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface Slot {
  id: string;
  day: number;
  startMin: number;
  endMin: number;
  capacity: number;
  isActive: boolean;
}

interface MerchantMe {
  merchant: { id: string; slots: Slot[] };
}

const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

function fmt(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export default function MerchantSlots() {
  const { t } = useI18n();
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [capacity, setCapacity] = useState('10');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const merchantQuery = useQuery({
    queryKey: ['merchant', 'slots'],
    queryFn: async () => {
      const res = await apiRequest<MerchantMe>('/merchants/me');
      return res.ok ? res.data.merchant : null;
    },
    refetchInterval: 10000,
  });

  const toMin = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!m) return null;
    return parseInt(m[1] ?? '0', 10) * 60 + parseInt(m[2] ?? '0', 10);
  };

  const addSlot = async () => {
    const merchant = merchantQuery.data;
    const startMin = toMin(start);
    const endMin = toMin(end);
    const cap = parseInt(capacity, 10);
    if (!merchant || startMin === null || endMin === null || endMin <= startMin || Number.isNaN(cap) || cap < 1) {
      setError('Invalid slot (HH:MM, end > start, capacity ≥ 1)');
      return;
    }
    setAdding(true);
    setError(null);
    const res = await apiRequest(`/merchants/${merchant.id}/slots`, {
      method: 'POST',
      body: { day, startMin, endMin, capacity: cap },
    });
    setAdding(false);
    if (res.ok) {
      await merchantQuery.refetch();
    } else {
      setError(res.error ?? 'Failed to add slot');
    }
  };

  const slots = merchantQuery.data?.slots ?? [];

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading2 text-text-primary mb-md">{t('merchant.slots')}</Text>

      {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

      {/* Day picker */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-sm">
        <View className="flex-row gap-sm">
          {DAYS.map((d, i) => (
            <TouchableOpacity
              key={d}
              onPress={() => setDay(i)}
              className={`rounded-full px-md py-xs border ${day === i ? 'bg-brand-primary border-brand-primary' : 'bg-surface-card border-border'}`}
            >
              <Text className={`text-caption ${day === i ? 'text-text-inverse' : 'text-text-primary'}`}>{d}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View className="bg-surface-card rounded-xl border border-border p-md mb-lg">
        <View className="flex-row gap-sm mb-sm">
          <TextInput
            className="flex-1 bg-surface-input rounded-lg px-md py-sm text-body text-text-primary"
            value={start}
            onChangeText={setStart}
            placeholder="09:00"
            placeholderTextColor="#94A3B8"
          />
          <TextInput
            className="flex-1 bg-surface-input rounded-lg px-md py-sm text-body text-text-primary"
            value={end}
            onChangeText={setEnd}
            placeholder="10:00"
            placeholderTextColor="#94A3B8"
          />
          <TextInput
            className="flex-1 bg-surface-input rounded-lg px-md py-sm text-body text-text-primary"
            value={capacity}
            onChangeText={setCapacity}
            keyboardType="numeric"
            placeholder="10"
            placeholderTextColor="#94A3B8"
          />
        </View>
        <TouchableOpacity className="bg-brand-primary rounded-lg py-sm items-center" disabled={adding} onPress={() => void addSlot()}>
          {adding ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('common.save')}</Text>}
        </TouchableOpacity>
      </View>

      {merchantQuery.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#0EA5E9" />
      ) : slots.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('common.notAvailable')}</Text>
      ) : (
        slots.map((s) => (
          <View key={s.id} className="bg-surface-card rounded-xl border border-border p-md mb-sm flex-row items-center">
            <View className="w-10 h-10 rounded-full bg-brand-secondary/15 items-center justify-center mr-md">
              <Ionicons name="time-outline" size={18} color="#10B981" />
            </View>
            <View className="flex-1">
              <Text className="text-body text-text-primary">
                {DAYS[s.day]} {fmt(s.startMin)} – {fmt(s.endMin)}
              </Text>
              <Text className="text-caption text-text-tertiary">{s.capacity} {t('merchant.slot.capacity')}</Text>
            </View>
            {s.isActive && <Ionicons name="checkmark-circle" size={18} color="#10B981" />}
          </View>
        ))
      )}
    </ScrollView>
  );
}
