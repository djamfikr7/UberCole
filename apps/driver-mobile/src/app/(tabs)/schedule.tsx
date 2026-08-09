/**
 * (tabs)/schedule.tsx — D-022 Availability Schedule (D3 Panel 5)
 *
 * {t('driver.weeklyAvailability')} grid (day × time-slot), driver status toggle, and
 * ride preferences. Enabled slots are persisted to the backend.
 *
 * Endpoint: POST /api/v1/drivers-ext/schedule { dayOfWeek, startTime, endTime }
 *   (one entry per enabled slot; the backend stores them in a Redis hash).
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch, ActivityIndicator } from 'react-native';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';
import { useDriverStore } from '../../store/driver-store';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// slot label → [startTime, endTime] in HH:MM (24h). dayOfWeek: 0=Sun..6=Sat.
const SLOTS: { label: string; start: string; end: string }[] = [
  { label: 'Morning', start: '06:00', end: '12:00' },
  { label: 'Afternoon', start: '12:00', end: '18:00' },
  { label: 'Evening', start: '18:00', end: '24:00' },
  { label: 'Night', start: '00:00', end: '06:00' },
];

// DAYS index (Mon=0) → backend dayOfWeek (Sun=0): Mon=1,...,Sat=6,Sun=0.
const DAY_TO_DOW = [1, 2, 3, 4, 5, 6, 0];

interface ScheduleSlot {
  day: string;
  slot: string;
  enabled: boolean;
}

export default function ScheduleScreen() {
  const { t } = useI18n();
  const { status, setStatus } = useDriverStore();
  const isOnline = status === 'ONLINE';
  const [schedule, setSchedule] = useState<ScheduleSlot[]>(
    DAYS.flatMap((day) => SLOTS.map((s) => ({ day, slot: s.label, enabled: true }))),
  );
  const [autoAccept, setAutoAccept] = useState(false);
  const [maxDistance, setMaxDistance] = useState(5);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleSlot = (day: string, slot: string) => {
    setSchedule((prev) => prev.map((s) => (s.day === day && s.slot === slot ? { ...s, enabled: !s.enabled } : s)));
  };

  const saveSchedule = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const enabled = schedule.filter((s) => s.enabled);
      await Promise.all(
        enabled.map((s) => {
          const meta = SLOTS.find((x) => x.label === s.slot);
          const dow = DAY_TO_DOW[DAYS.indexOf(s.day)] ?? 0;
          return api.post('/api/v1/drivers-ext/schedule', {
            dayOfWeek: dow,
            startTime: meta?.start ?? '00:00',
            endTime: meta?.end ?? '23:59',
          });
        }),
      );
      setNotice('Availability schedule updated');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save schedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading1 text-text-primary mb-lg">Schedule</Text>

      {/* Driver status */}
      <View className={`rounded-xl p-lg mb-lg border ${isOnline ? 'bg-status-success/10 border-status-success/30' : 'bg-surface-card border-border'}`}>
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-heading3 text-text-primary">{isOnline ? 'Online' : 'Offline'}</Text>
            <Text className="text-caption text-text-secondary">
              {isOnline ? 'Receiving ride requests' : 'Not receiving requests'}
            </Text>
          </View>
          <Switch
            value={isOnline}
            onValueChange={() => void setStatus(isOnline ? 'OFFLINE' : 'ONLINE')}
            trackColor={{ true: '#10B981', false: '#CBD5E1' }}
          />
        </View>
      </View>

      {/* Preferences */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <View className="flex-row items-center justify-between mb-lg">
          <View className="flex-1">
            <Text className="text-body text-text-primary">{t('driver.autoAccept')}</Text>
            <Text className="text-caption text-text-tertiary">{t('driver.autoAcceptDesc')}</Text>
          </View>
          <Switch value={autoAccept} onValueChange={setAutoAccept} trackColor={{ true: '#10B981', false: '#CBD5E1' }} />
        </View>
        <Text className="text-body text-text-primary mb-sm">{t('driver.maxPickup')}</Text>
        <View className="flex-row">
          {[3, 5, 10, 15].map((d) => (
            <TouchableOpacity
              key={d}
              onPress={() => setMaxDistance(d)}
              className={`flex-1 py-sm rounded-lg mr-sm items-center ${maxDistance === d ? 'bg-brand-secondary' : 'bg-surface-input'}`}
            >
              <Text className={`text-bodySmall ${maxDistance === d ? 'text-text-inverse' : 'text-text-secondary'}`}>{d}km</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Weekly grid */}
      <View className="bg-surface-card rounded-xl p-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('driver.weeklyAvailability')}</Text>
        <View className="flex-row mb-sm">
          <View className="w-20" />
          {DAYS.map((d) => (
            <Text key={d} className="flex-1 text-center text-caption text-text-tertiary">
              {d}
            </Text>
          ))}
        </View>
        {SLOTS.map((slot) => (
          <View key={slot.label} className="flex-row items-center mb-xs">
            <Text className="w-20 text-caption text-text-secondary">{slot.label}</Text>
            {DAYS.map((day) => {
              const s = schedule.find((x) => x.day === day && x.slot === slot.label);
              const on = s?.enabled ?? false;
              return (
                <TouchableOpacity
                  key={`${day}-${slot.label}`}
                  onPress={() => toggleSlot(day, slot.label)}
                  className={`flex-1 h-9 mx-0.5 rounded-md items-center justify-center ${on ? 'bg-brand-secondary' : 'bg-surface-input'}`}
                >
                  <View className={`w-2.5 h-2.5 rounded-full ${on ? 'bg-text-inverse' : 'bg-text-disabled'}`} />
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </View>

      {error !== null && <Text className="text-bodySmall text-status-error mt-md text-center">{error}</Text>}
      {notice !== null && <Text className="text-bodySmall text-status-success mt-md text-center">{notice}</Text>}

      <TouchableOpacity className="bg-brand-secondary rounded-xl py-lg items-center mt-lg" onPress={saveSchedule} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text className="text-button text-text-inverse">{t('driver.saveSchedule')}</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}
