/**
 * (tabs)/settings.tsx — Driver Settings hub
 *
 * Profile header + grouped menu linking to the driver management screens
 * (earnings, vehicle, schedule, ratings, notifications, support) and logout.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n, type Locale } from '@ubercole/shared';
import { useAuth } from '../../lib/auth';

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
  const [confirming, setConfirming] = useState(false);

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
    { label: 'Earnings & wallet', icon: 'cash-outline', onPress: () => router.push('/(tabs)/earnings') },
    { label: 'Vehicle', icon: 'car-outline', onPress: () => router.push('/(tabs)/vehicle') },
    { label: 'Schedule', icon: 'calendar-outline', onPress: () => router.push('/(tabs)/schedule') },
  ];

  const insights: Item[] = [
    { label: 'Ratings & feedback', icon: 'star-outline', onPress: () => router.push('/(tabs)/ratings') },
    { label: 'Notifications', icon: 'notifications-outline', onPress: () => router.push('/(tabs)/notifications') },
  ];

  const support: Item[] = [
    { label: 'Help & support', icon: 'chatbubbles-outline', onPress: () => router.push('/(tabs)/support') },
    { label: 'Emergency call', icon: 'warning-outline', onPress: () => void Linking.openURL('tel:911'), danger: true },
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
          <Text className="text-caption text-status-success mt-xs">Driver account</Text>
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

      <Section title="Account" items={account} />
      <Section title="Insights" items={insights} />
      <Section title="Support & safety" items={support} />

      {/* Logout */}
      <TouchableOpacity
        className={`rounded-xl py-lg items-center mt-md ${confirming ? 'bg-brand-danger' : 'bg-surface-card border border-border'}`}
        onPress={handleLogout}
      >
        <Text className={`text-button ${confirming ? 'text-text-inverse' : 'text-brand-danger'}`}>
          {confirming ? 'Tap again to confirm' : 'Sign out'}
        </Text>
      </TouchableOpacity>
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
          >
            <Ionicons name={item.icon} size={20} color={item.danger ? '#EF4444' : '#10B981'} />
            <Text className={`flex-1 text-body ml-md ${item.danger ? 'text-brand-danger' : 'text-text-primary'}`}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
