/**
 * (tabs)/slots.tsx — Pickup slot manager.
 *
 * Lists the store's MerchantSlots (GET /merchants/me) and adds new ones
 * (POST /merchants/:id/slots, owner-scoped).
 *
 * Editing/deactivating an existing slot is NOT possible from the app: the
 * backend exposes no PATCH/DELETE for MerchantSlot (only create). The screen
 * shows the active flag read-only and says so instead of calling an invented
 * endpoint. "Reuse" copies a slot into the add form so a merchant can quickly
 * create a similar window with the one endpoint that exists.
 */

import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, type Locale } from '@ubercole/shared';
import { addMerchantSlot, fetchMerchantMe, type MerchantSlot } from '../../lib/merchant-api';
import {
  EmptyState,
  ErrorState,
  InfoNote,
  LoadingState,
  useAuroraColors,
} from '../../components/ui';

const DAY_NAMES: Record<Locale, string[]> = {
  fr: ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
};

function dayLabel(locale: Locale, day: number): string {
  return DAY_NAMES[locale][day] ?? String(day);
}

function fmt(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

function toMin(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  return parseInt(match[1] ?? '0', 10) * 60 + parseInt(match[2] ?? '0', 10);
}

export default function MerchantSlots() {
  const { t, locale } = useI18n();
  const colors = useAuroraColors();
  const [day, setDay] = useState(1);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [capacity, setCapacity] = useState('10');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const merchantQuery = useQuery({
    queryKey: ['merchant', 'store'],
    queryFn: fetchMerchantMe,
    refetchInterval: 10_000,
  });

  const merchant = merchantQuery.data;
  const slots = [...(merchant?.slots ?? [])].sort(
    (a, b) => a.day - b.day || a.startMin - b.startMin,
  );

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await merchantQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const addSlot = async () => {
    if (!merchant) return;
    const startMin = toMin(start);
    const endMin = toMin(end);
    const cap = parseInt(capacity, 10);
    if (
      startMin === null ||
      endMin === null ||
      endMin <= startMin ||
      Number.isNaN(cap) ||
      cap < 1 ||
      cap > 500
    ) {
      setError(
        t('merchant.slot.invalid', 'Invalid slot: use HH:MM, end after start, capacity 1–500.'),
      );
      return;
    }
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      await addMerchantSlot(merchant.id, { day, startMin, endMin, capacity: cap });
      setNotice(t('merchant.slot.added', 'Slot added.'));
      await merchantQuery.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setAdding(false);
    }
  };

  const reuseSlot = (slot: MerchantSlot) => {
    setDay(slot.day);
    setStart(fmt(slot.startMin));
    setEnd(fmt(slot.endMin));
    setCapacity(String(slot.capacity));
    setError(null);
    setNotice(t('merchant.slot.reused', 'Slot copied into the form below. Adjust and save.'));
  };

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.signal}
        />
      }
    >
      <Text accessibilityRole="header" className="mb-md text-heading2 text-text-primary">
        {t('merchant.slots')}
      </Text>

      {error !== null && (
        <Text className="mb-md text-bodySmall text-brand-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      {notice !== null && (
        <Text className="mb-md text-bodySmall text-status-success" accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}

      {/* Add form */}
      <View className="mb-lg rounded-xl border border-border bg-surface-card p-md">
        <Text className="mb-sm text-overline uppercase text-text-tertiary">
          {t('merchant.slot.new', 'New pickup slot')}
        </Text>

        {/* Day picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-sm">
          <View className="flex-row gap-sm">
            {DAY_NAMES[locale].map((name, index) => (
              <TouchableOpacity
                key={name}
                onPress={() => setDay(index)}
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityState={{ selected: day === index }}
                className={`rounded-full border px-md py-xs ${
                  day === index
                    ? 'border-brand-primary bg-brand-primary'
                    : 'border-border bg-surface-input'
                }`}
              >
                <Text
                  className={`text-caption ${
                    day === index ? 'text-text-inverse' : 'text-text-primary'
                  }`}
                >
                  {name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <View className="mb-sm flex-row gap-sm">
          <TextInput
            className="flex-1 rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
            value={start}
            onChangeText={setStart}
            placeholder="09:00"
            placeholderTextColor="#8a7c95"
            accessibilityLabel={t('merchant.slot.start', 'Start time (HH:MM)')}
          />
          <TextInput
            className="flex-1 rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
            value={end}
            onChangeText={setEnd}
            placeholder="10:00"
            placeholderTextColor="#8a7c95"
            accessibilityLabel={t('merchant.slot.end', 'End time (HH:MM)')}
          />
          <TextInput
            className="flex-1 rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
            value={capacity}
            onChangeText={setCapacity}
            keyboardType="numeric"
            placeholder="10"
            placeholderTextColor="#8a7c95"
            accessibilityLabel={t('merchant.slot.capacity')}
          />
        </View>

        <TouchableOpacity
          className="items-center rounded-lg bg-brand-primary py-sm"
          style={{ minHeight: 44, justifyContent: 'center' }}
          disabled={adding || !merchant}
          accessibilityRole="button"
          accessibilityLabel={t('merchant.slot.add', 'Add slot')}
          accessibilityState={{ disabled: adding || !merchant, busy: adding }}
          onPress={() => void addSlot()}
        >
          {adding ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text className="text-button text-text-inverse">
              {t('merchant.slot.add', 'Add slot')}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Existing slots */}
      {merchantQuery.isLoading ? (
        <LoadingState />
      ) : merchantQuery.isError ? (
        <ErrorState
          message={
            merchantQuery.error instanceof Error ? merchantQuery.error.message : t('common.error')
          }
          onRetry={() => void merchantQuery.refetch()}
        />
      ) : slots.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title={t('merchant.slot.none', 'No pickup slots yet')}
          hint={t('merchant.slot.noneHint', 'Add your first window above for customers to pick up orders.')}
        />
      ) : (
        <>
          <InfoNote
            tone="warning"
            text={t(
              'merchant.slot.locked',
              'Editing or deactivating a slot is not available yet: the server only supports adding slots.',
            )}
          />
          <View className="mt-md">
            {slots.map((slot) => (
              <View
                key={slot.id}
                className="mb-sm flex-row items-center rounded-xl border border-border bg-surface-card p-md"
              >
                <View className="mr-md h-10 w-10 items-center justify-center rounded-full bg-surface-input">
                  <Ionicons name="time-outline" size={18} color={colors.muted} />
                </View>
                <View className="flex-1">
                  <Text className="text-body text-text-primary">
                    {dayLabel(locale, slot.day)} {fmt(slot.startMin)} – {fmt(slot.endMin)}
                  </Text>
                  <Text className="text-caption text-text-tertiary">
                    {slot.capacity} {t('merchant.slot.capacity')} ·{' '}
                    {slot.isActive
                      ? t('merchant.slot.active', 'Active')
                      : t('merchant.slot.inactive', 'Inactive')}
                  </Text>
                </View>
                <TouchableOpacity
                  className="mr-sm h-9 w-9 items-center justify-center rounded-full border border-border"
                  accessibilityRole="button"
                  accessibilityLabel={t('merchant.slot.reuse', 'Reuse slot in the form')}
                  onPress={() => reuseSlot(slot)}
                >
                  <Ionicons name="copy-outline" size={16} color={colors.muted} />
                </TouchableOpacity>
                <Switch
                  value={slot.isActive}
                  disabled
                  accessibilityLabel={`${dayLabel(locale, slot.day)} ${fmt(slot.startMin)}–${fmt(slot.endMin)}`}
                  accessibilityHint={t(
                    'merchant.slot.lockedHint',
                    'Slot activation cannot be changed: the backend has no update endpoint',
                  )}
                  trackColor={{ false: '#c9bfc9', true: '#0e9f7b' }}
                  thumbColor="#ffffff"
                />
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
