/**
 * (tabs)/settings.tsx — Driver Settings hub
 *
 * Profile header + grouped menu linking to the driver management screens
 * (earnings, vehicle, schedule, ratings, notifications, support) and logout.
 */

import { useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n, type Locale } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';
import { useAuth } from '../../lib/auth';
import { api } from '../../lib/api-client';
import { aurora } from '../../lib/aurora';

interface Item {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  danger?: boolean;
}

function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');
}

export default function DriverSettings() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { t, locale, setLocale } = useI18n();
  // Design System v2 — appearance mode (light/dark/system)
  const { mode, setMode } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);

  async function handleLogout() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    await logout();
    router.replace('/(auth)/login');
  }

  const name = user?.fullName || user?.email || 'Driver';

  const account: Item[] = [
    { label: t('driver.earningWallet'), icon: 'cash-outline', onPress: () => router.push('/(tabs)/earnings') },
    { label: t('nav.vehicle'), icon: 'car-outline', onPress: () => router.push('/(tabs)/vehicle') },
    { label: t('driver.verification'), icon: 'shield-checkmark-outline', onPress: () => router.push('/(tabs)/documents') },
    { label: t('nav.schedule'), icon: 'calendar-outline', onPress: () => router.push('/(tabs)/schedule') },
  ];

  const insights: Item[] = [
    { label: t('driver.ratingsFeedback'), icon: 'star-outline', onPress: () => router.push('/(tabs)/ratings') },
    { label: t('notif.title'), icon: 'notifications-outline', onPress: () => router.push('/(tabs)/notifications') },
  ];

  const support: Item[] = [
    { label: t('support.title'), icon: 'chatbubbles-outline', onPress: () => router.push('/(tabs)/support') },
    { label: 'Emergency & safety', icon: 'warning-outline', onPress: () => setSafetyOpen(true), danger: true },
  ];

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading1 text-text-primary mb-lg">{t('nav.settings')}</Text>

      {/* Profile header */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border flex-row items-center">
        <View className="w-14 h-14 rounded-full bg-brand-secondary items-center justify-center mr-md">
          <Text className="text-heading2 text-text-inverse">{initials(name)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{name}</Text>
          {user?.email != null && <Text className="text-caption text-text-tertiary">{user.email}</Text>}
          <Text className="text-caption text-status-success mt-xs">{t('merchant.my')}</Text>
        </View>
      </View>

      {/* Language switcher (P05) — FR / AR / EN, DZD + unit formatting */}
      <View className="mb-lg">
        <Text className="text-caption text-text-tertiary mb-sm ml-xs">{t('auth.language').toUpperCase()}</Text>
        <View className="bg-surface-card rounded-xl border border-border p-lg">
          <Text className="text-caption text-text-tertiary mb-md">{t('auth.language.hint')}</Text>
          <View className="flex-row gap-sm">
            {SUPPORTED_LOCALES.map((l) => (
              <TouchableOpacity
                key={l}
                activeOpacity={0.7}
                onPress={() => setLocale(l as Locale)}
                className={`flex-1 rounded-lg py-sm items-center border ${
                  locale === l ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'
                }`}
              >
                <Text className={`text-button ${locale === l ? 'text-text-inverse' : 'text-text-primary'}`}>
                  {LOCALE_NAMES[l]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      {/* Design System v2: appearance — light / dark / system */}
      <View className="mb-lg">
        <Text className="text-caption text-text-tertiary mb-sm ml-xs">{t('theme.title').toUpperCase()}</Text>
        <View className="bg-surface-card rounded-xl border border-border p-lg">
          <View className="flex-row gap-sm">
            {(['light', 'dark', 'system'] as const).map((m) => (
              <TouchableOpacity
                key={m}
                activeOpacity={0.7}
                onPress={() => setMode(m)}
                className={`flex-1 rounded-lg py-sm items-center border ${
                  mode === m ? 'bg-brand-primary border-brand-primary' : 'bg-surface-input border-border'
                }`}
              >
                <Text className={`text-button text-xs ${mode === m ? 'text-text-inverse' : 'text-text-primary'}`}>
                  {t(`theme.${m}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <Section title={t('settings.account')} items={account} />
      <Section title={t('settings.preferences')} items={insights} />
      <Section title={t('settings.supportSafety')} items={support} />

      {/* Logout */}
      <TouchableOpacity
        className={`rounded-xl py-lg items-center mt-md ${confirming ? 'bg-brand-danger' : 'bg-surface-card border border-border'}`}
        onPress={handleLogout}
        accessibilityRole="button"
        accessibilityLabel={confirming ? 'Confirm sign out' : 'Sign out'}
      >
        <Text className={`text-button ${confirming ? 'text-text-inverse' : 'text-brand-danger'}`}>
          {confirming ? t('settings.confirmTap') : t('driver.signOut')}
        </Text>
      </TouchableOpacity>

      {safetyOpen && <EmergencySheet onClose={() => setSafetyOpen(false)} />}
    </ScrollView>
  );
}

function Section({ title, items }: { title: string; items: Item[] }) {
  return (
    <View className="mb-lg">
      <Text className="text-caption text-text-tertiary mb-sm ml-xs">{title.toUpperCase()}</Text>
      <View className="bg-surface-card rounded-xl border border-border">
        {items.map((item, i) => (
          <TouchableOpacity
            key={item.label}
            className={`flex-row items-center px-lg py-lg ${i < items.length - 1 ? 'border-b border-border' : ''}`}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <Ionicons name={item.icon} size={20} color={item.danger ? '#FF5A6E' : '#FB2576'} />
            <Text className={`flex-1 text-body ml-md ${item.danger ? 'text-brand-danger' : 'text-text-primary'}`}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color="#8A7C95" />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

/**
 * EmergencySheet — confirms and sends a driver emergency alert
 * (POST /drivers-ext/emergency with the device's current position), keeping
 * the direct emergency-services call (17) as a secondary action.
 */
function EmergencySheet({ onClose }: { onClose: () => void }) {
  const { isDark } = useTheme();
  const c = aurora(isDark);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  async function sendAlert() {
    setSending(true);
    setError(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setError('Location permission is required to send an emergency alert.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const trimmed = note.trim();
      const res = await api.post<{ ticket: { id: string }; message: string }>('/api/v1/drivers-ext/emergency', {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        ...(trimmed.length > 0 ? { note: trimmed } : {}),
      });
      setSentMessage(res.message ?? 'Emergency alert sent. Help is being notified.');
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the emergency alert.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-surface-overlay">
        <View className="bg-surface-card rounded-t-xl p-lg" accessibilityViewIsModal>
          <View className="flex-row items-center justify-between mb-md">
            <View className="flex-row items-center">
              <Ionicons name="warning" size={20} color={c.danger} />
              <Text className="text-heading3 text-text-primary ml-sm">Emergency &amp; safety</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close emergency panel"
              hitSlop={8}
            >
              <Ionicons name="close" size={22} color={c.muted} />
            </TouchableOpacity>
          </View>

          {sentMessage !== null ? (
            <>
              <View className="items-center py-lg">
                <View className="w-14 h-14 rounded-full bg-status-success/15 items-center justify-center mb-md">
                  <Ionicons name="checkmark" size={28} color={c.mint} />
                </View>
                <Text className="text-body text-text-primary text-center">{sentMessage}</Text>
                <Text className="text-caption text-text-tertiary text-center mt-xs">
                  UberCole safety staff have been notified. If you are in immediate danger, call 17.
                </Text>
              </View>
              <TouchableOpacity
                className="bg-brand-danger rounded-lg py-md items-center mb-sm"
                onPress={() => void Linking.openURL('tel:17')}
                accessibilityRole="button"
                accessibilityLabel="Call 17 emergency services"
              >
                <Text className="text-button text-text-inverse">Call 17 now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                className="bg-surface-input rounded-lg py-md items-center"
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Done"
              >
                <Text className="text-button text-text-primary">Done</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text className="text-bodySmall text-text-secondary mb-md">
                Sends your current location to UberCole safety staff. This does not contact the police.
              </Text>
              <TextInput
                className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-md"
                value={note}
                onChangeText={setNote}
                placeholder="Optional note (what is happening?)"
                placeholderTextColor={c.muted}
                multiline
                maxLength={500}
                accessibilityLabel="Emergency note"
              />

              {error !== null && <Text className="text-bodySmall text-status-error mb-md">{error}</Text>}

              {confirming ? (
                <>
                  <Text className="text-bodySmall text-text-primary mb-md">
                    Send an emergency alert with your current location?
                  </Text>
                  <View className="flex-row gap-md">
                    <TouchableOpacity
                      className="flex-1 bg-surface-input rounded-lg py-md items-center"
                      onPress={() => setConfirming(false)}
                      disabled={sending}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel emergency alert"
                    >
                      <Text className="text-button text-text-primary">Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      className="flex-1 bg-brand-danger rounded-lg py-md items-center"
                      onPress={() => void sendAlert()}
                      disabled={sending}
                      accessibilityRole="button"
                      accessibilityLabel="Confirm send emergency alert"
                      accessibilityState={{ disabled: sending, busy: sending }}
                    >
                      {sending ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text className="text-button text-text-inverse">Yes, send alert</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <View className="flex-row gap-md">
                  <TouchableOpacity
                    className="flex-1 bg-surface-input rounded-lg py-md items-center"
                    onPress={() => void Linking.openURL('tel:17')}
                    accessibilityRole="button"
                    accessibilityLabel="Call 17 emergency services"
                  >
                    <Text className="text-button text-text-primary">Call 17</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    className="flex-[2] bg-brand-danger rounded-lg py-md items-center"
                    onPress={() => setConfirming(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Send emergency alert"
                  >
                    <Text className="text-button text-text-inverse">Send emergency alert</Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
