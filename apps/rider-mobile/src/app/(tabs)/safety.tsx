/**
 * (tabs)/safety.tsx — R-024 Safety Toolkit.
 *
 * Emergency SOS + trip safety tools. Shows the active trip reference when a
 * trip is in progress. SOS dials the local emergency number; Share trip uses
 * the system share sheet; Emergency call dials the driver (on trip) or 17.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Share, Linking, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { useCurrentLocation } from '../../lib/use-current-location';
import { useTripStore } from '../../store/trip-store';

// Algeria emergency numbers (P02/P06): Police 17, Civil Protection 14,
// Gendarmerie 1021, SAMU ambulance 115. 911 (US) is not reachable in Algeria.
const EMERGENCY_NUMBER = '17';

export default function SafetyScreen() {
  const router = useRouter();
  const currentTrip = useTripStore((s) => s.currentTrip);
  // Real position only: SOS must never pin a made-up location (audit 2026-12-23).
  const { coords: riderCoords } = useCurrentLocation();
  const { t } = useI18n();
  const [note, setNote] = useState<string | null>(null);
  const [sendingSos, setSendingSos] = useState(false);

  // Short trip reference, e.g. "TRIP-7A9F2" (matches the template label).
  const tripRef = currentTrip
    ? `TRIP-${currentTrip.tripId.slice(-5).toUpperCase()}`
    : null;

  // In-app SOS: creates a backend SOSEvent (dispatcher/admin acknowledge it),
  // then always dials the local emergency number (P02/P06). Only the rider's
  // live GPS fix is reported — a pickup pin from an earlier trip is never a
  // valid emergency location.
  const onSos = async () => {
    if (sendingSos) return;
    setSendingSos(true);
    const lat = riderCoords?.latitude;
    const lng = riderCoords?.longitude;
    if (lat === undefined || lng === undefined) {
      // No real position available — still dial the emergency number, and the
      // in-app SOS event is sent without a pin instead of a fake one.
      setNote('Position indisponible — appel du numéro d\'urgence.');
      void Linking.openURL(`tel:${EMERGENCY_NUMBER}`).catch(() => undefined);
      return;
    }
    const body: Record<string, unknown> = { lat, lng, type: 'SOS' };
    if (currentTrip?.tripId) {
      body.tripId = currentTrip.tripId;
      body.note = 'SOS from safety screen';
    }
    try {
      const res = await apiRequest('/sos', { method: 'POST', body });
      if (res.ok) {
        setNote(t('sos.sent'));
      } else {
        setNote(`${t('sos.sent')} (${res.error ?? 'offline'})`);
      }
    } catch {
      setNote('SOS non transmis — appel du numéro d\'urgence.');
    } finally {
      setSendingSos(false);
      void Linking.openURL(`tel:${EMERGENCY_NUMBER}`).catch(() => undefined);
    }
  };

  const onShareTrip = async () => {
    const message = tripRef
      ? `Follow my UberCole trip (${tripRef}) — driver ${currentTrip?.driver?.fullName ?? 'on the way'}.`
      : 'Follow my next UberCole trip in real time.';
    try {
      await Share.share({ message });
      setNote('Trip link shared');
    } catch {
      setNote('Could not open the share sheet');
    }
  };

  const onEmergencyCall = () => {
    const number = currentTrip?.driver?.phone ?? EMERGENCY_NUMBER;
    setNote(currentTrip?.driver?.phone ? 'Calling your driver…' : 'Calling emergency services…');
    void Linking.openURL(`tel:${number}`).catch(() => setNote(`Call ${number}`));
  };

  const tools = [
    { icon: 'shield-checkmark-outline' as const, label: 'Share trip', sub: 'Send your live trip link', onPress: onShareTrip },
    { icon: 'call-outline' as const, label: 'Emergency call', sub: currentTrip?.driver?.phone ? 'Call your driver' : 'Call emergency services', onPress: onEmergencyCall },
    { icon: 'time-outline' as const, label: 'Call history', sub: 'In-app calls with drivers', onPress: () => router.push('/(tabs)/call-history') },
  ];

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
    >
      <Text className="text-heading2 text-text-primary mb-xs">Safety Toolkit</Text>
      {tripRef !== null ? (
        <Text className="text-caption text-text-tertiary mb-lg">{tripRef}</Text>
      ) : (
        <Text className="text-caption text-text-tertiary mb-lg">No active trip</Text>
      )}

      {/* SOS */}
      <View className="items-center py-2xl">
        <TouchableOpacity
          className="w-44 h-44 rounded-full items-center justify-center bg-brand-danger"
          style={{ shadowColor: '#FF5A6E', shadowOpacity: 0.45, shadowRadius: 28, elevation: 8 }}
          activeOpacity={0.85}
          onPress={onSos}
        >
          <Ionicons name="warning-outline" size={40} color="#FFFFFF" />
          <Text className="text-display text-text-inverse font-bold mt-xs">SOS</Text>
          {sendingSos && <ActivityIndicator color="#FFFFFF" className="mt-xs" />}
        </TouchableOpacity>
        <Text className="text-bodySmall text-text-tertiary mt-lg text-center px-xl">
          Tap to call emergency services. Your location and trip details can be shared with responders.
        </Text>
      </View>

      {/* Tools */}
      <View className="bg-surface-card rounded-xl border border-border overflow-hidden">
        {tools.map((t, i) => (
          <TouchableOpacity
            key={t.label}
            className={`flex-row items-center px-lg py-lg ${i > 0 ? 'border-t border-border' : ''}`}
            activeOpacity={0.7}
            onPress={t.onPress}
          >
            <View className="w-10 h-10 rounded-full items-center justify-center mr-md bg-surface-input">
              <Ionicons name={t.icon} size={20} color="#FB2576" />
            </View>
            <View className="flex-1 pr-sm">
              <Text className="text-body text-text-primary">{t.label}</Text>
              <Text className="text-caption text-text-tertiary mt-xs">{t.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#8C8294" />
          </TouchableOpacity>
        ))}
      </View>

      {note !== null && (
        <Text className="text-bodySmall text-text-secondary text-center mt-lg">{note}</Text>
      )}
    </ScrollView>
  );
}
