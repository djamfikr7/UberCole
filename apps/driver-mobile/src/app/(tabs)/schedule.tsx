/**
 * (tabs)/schedule.tsx — D-022 Availability Schedule (D3 Panel 5)
 *
 * Weekly availability grid (day × time-slot), driver status toggle, and ride
 * preferences. The saved schedule is loaded on focus and enabled slots are
 * persisted to the backend.
 *
 * Endpoints:
 *   GET  /api/v1/drivers-ext/schedule
 *        → { schedule: { [dayOfWeek]: '{"startTime":"06:00","endTime":"12:00"}' } }
 *   POST /api/v1/drivers-ext/schedule { dayOfWeek, startTime, endTime }
 *
 * The backend stores the schedule as a Redis hash keyed by dayOfWeek, so it
 * holds one time slot per day: the grid is single-select per day and the
 * "Saved availability" card shows exactly what is stored.
 */

import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useTheme } from '@ubercole/ui';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';
import { aurora } from '../../lib/aurora';
import { startDriverTracking, stopDriverTracking } from '../../lib/background-location';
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

// backend dayOfWeek → label for the saved-schedule summary.
const DOW_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface ScheduleSlot {
  day: string;
  slot: string;
  enabled: boolean;
}

interface SavedSlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

/** Parse the Redis hash payload into typed entries, skipping malformed values. */
function parseSavedSchedule(raw: Record<string, string> | null | undefined): SavedSlot[] {
  if (!raw) return [];
  const entries: SavedSlot[] = [];
  for (const [key, value] of Object.entries(raw)) {
    const dayOfWeek = Number(key);
    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) continue;
    try {
      const parsed: unknown = JSON.parse(value);
      if (
        parsed !== null &&
        typeof parsed === 'object' &&
        typeof (parsed as { startTime?: unknown }).startTime === 'string' &&
        typeof (parsed as { endTime?: unknown }).endTime === 'string'
      ) {
        const { startTime, endTime } = parsed as { startTime: string; endTime: string };
        entries.push({ dayOfWeek, startTime, endTime });
      }
    } catch {
      // Ignore a malformed hash entry rather than failing the whole screen.
    }
  }
  return entries.sort((a, b) => a.dayOfWeek - b.dayOfWeek);
}

export default function ScheduleScreen() {
  const { t } = useI18n();
  const { isDark } = useTheme();
  const c = aurora(isDark);
  const { status, setStatus } = useDriverStore();
  const isOnline = status === 'ONLINE';
  const isOnTrip = status === 'ON_TRIP';
  const isBusy = status === 'BUSY';

  const [schedule, setSchedule] = useState<ScheduleSlot[]>(() =>
    DAYS.flatMap((day) => SLOTS.map((s) => ({ day, slot: s.label, enabled: false }))),
  );
  const [saved, setSaved] = useState<SavedSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoAccept, setAutoAccept] = useState(false);
  const [maxDistance, setMaxDistance] = useState(5);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await api.get<{ schedule: Record<string, string> | null }>('/api/v1/drivers-ext/schedule');
      const entries = parseSavedSchedule(res.schedule);
      setSaved(entries);
      setSchedule((prev) =>
        prev.map((s) => {
          const dow = DAY_TO_DOW[DAYS.indexOf(s.day)] ?? 0;
          const meta = SLOTS.find((x) => x.label === s.slot);
          const entry = entries.find((e) => e.dayOfWeek === dow);
          const enabled =
            entry !== undefined &&
            meta !== undefined &&
            entry.startTime === meta.start &&
            entry.endTime === meta.end;
          return { ...s, enabled };
        }),
      );
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load your saved schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSchedule();
    }, [loadSchedule]),
  );

  // One slot per day (the backend hash keeps a single entry per day).
  const toggleSlot = (day: string, slot: string) => {
    setSchedule((prev) =>
      prev.map((s) => (s.day === day ? { ...s, enabled: s.slot === slot ? !s.enabled : false } : s)),
    );
  };

  const saveSchedule = async () => {
    const enabled = schedule.filter((s) => s.enabled);
    if (enabled.length === 0) {
      setError('Select at least one availability slot.');
      setNotice(null);
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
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
      await loadSchedule();
      setNotice('Availability schedule updated');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save schedule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
    >
      <Text className="text-heading1 text-text-primary mb-lg">Schedule</Text>

      {/* Driver status */}
      <View
        className={`rounded-xl p-lg mb-lg border ${
          isOnline ? 'bg-status-success/10 border-status-success/30' : 'bg-surface-card border-border'
        }`}
      >
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-heading3 text-text-primary">{isOnTrip ? 'On trip' : isBusy ? 'Busy' : isOnline ? 'Online' : 'Offline'}</Text>
            <Text className="text-caption text-text-secondary">
              {isOnTrip ? 'Availability changes after your current ride' : isBusy ? 'Not receiving requests' : isOnline ? 'Receiving ride requests' : 'Not receiving requests'}
            </Text>
          </View>
          <Switch
            value={isOnline}
            disabled={isOnTrip || isBusy}
            onValueChange={() => {
              const next = isOnline ? 'OFFLINE' : 'ONLINE';
              void setStatus(next)
                .then(async () => {
                  if (next === 'ONLINE') await startDriverTracking();
                  else await stopDriverTracking();
                })
                .catch(() => Alert.alert('Could not update availability', 'Check your connection and try again.'));
            }}
            trackColor={{ true: c.mint, false: '#C9BFC9' }}
            accessibilityLabel="Go online or offline"
          />
        </View>
      </View>

      {/* Saved availability (read-back) */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <View className="flex-row items-center justify-between mb-sm">
          <Text className="text-heading3 text-text-primary">Saved availability</Text>
          {loading && <ActivityIndicator size="small" color={c.signal} accessibilityLabel="Loading saved schedule" />}
        </View>
        <Text className="text-caption text-text-tertiary mb-md">One time slot per day is stored by the backend.</Text>

        {loadError !== null ? (
          <View accessibilityRole="alert">
            <Text className="text-bodySmall text-status-error">{loadError}</Text>
            <TouchableOpacity
              className="mt-sm self-start"
              onPress={() => void loadSchedule()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading saved schedule"
            >
              <Text className="text-button text-brand-primary">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : saved.length === 0 ? (
          <Text className="text-bodySmall text-text-tertiary">
            {loading ? 'Loading…' : 'No availability saved yet.'}
          </Text>
        ) : (
          saved.map((entry) => (
            <View key={entry.dayOfWeek} className="flex-row justify-between py-xs">
              <Text className="text-bodySmall text-text-secondary">{DOW_LABEL[entry.dayOfWeek] ?? String(entry.dayOfWeek)}</Text>
              <Text className="text-bodySmall text-text-primary">
                {entry.startTime} – {entry.endTime}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* Preferences */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <View className="flex-row items-center justify-between mb-lg">
          <View className="flex-1">
            <Text className="text-body text-text-primary">{t('driver.autoAccept')}</Text>
            <Text className="text-caption text-text-tertiary">{t('driver.autoAcceptDesc')}</Text>
          </View>
          <Switch
            value={autoAccept}
            onValueChange={setAutoAccept}
            trackColor={{ true: c.mint, false: '#C9BFC9' }}
            accessibilityLabel="Auto accept nearby requests"
          />
        </View>
        <Text className="text-body text-text-primary mb-sm">{t('driver.maxPickup')}</Text>
        <View className="flex-row">
          {[3, 5, 10, 15].map((d) => (
            <TouchableOpacity
              key={d}
              onPress={() => setMaxDistance(d)}
              className={`flex-1 py-sm rounded-lg mr-sm items-center ${
                maxDistance === d ? 'bg-brand-secondary' : 'bg-surface-input'
              }`}
              accessibilityRole="button"
              accessibilityLabel={`Maximum pickup distance ${d} kilometres`}
              accessibilityState={{ selected: maxDistance === d }}
            >
              <Text className={`text-bodySmall ${maxDistance === d ? 'text-text-inverse' : 'text-text-secondary'}`}>
                {d}km
              </Text>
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
                  className={`flex-1 h-9 mx-0.5 rounded-md items-center justify-center ${
                    on ? 'bg-brand-secondary' : 'bg-surface-input'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel={`${day} ${slot.label} availability`}
                  accessibilityState={{ selected: on }}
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

      <TouchableOpacity
        className="bg-brand-secondary rounded-xl py-lg items-center mt-lg"
        onPress={() => void saveSchedule()}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel="Save availability schedule"
        accessibilityState={{ disabled: saving, busy: saving }}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text className="text-button text-text-inverse">{t('driver.saveSchedule')}</Text>}
      </TouchableOpacity>
    </ScrollView>
  );
}
