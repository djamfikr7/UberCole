/**
 * (tabs)/settings.tsx — R-025 Settings & Profile (Rider).
 *
 * Profile header (avatar initial + name + email) and grouped menu:
 * Profile / Saved Places / Notifications / Privacy / Language / Promotions /
 * Help Center / Safety, plus Logout. Routes that have no dedicated screen yet
 * show an inline "coming soon" note instead of navigating nowhere.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n, type Locale } from '@ubercole/shared';
import { useAuthStore } from '../../lib/auth';

interface Item {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route?: string;
}

const SECTIONS: { title: string; items: Item[] }[] = [
  {
    title: 'Account',
    items: [
      { label: 'Edit profile', icon: 'person-outline' },
      { label: 'Saved places', icon: 'location-outline', route: '/(tabs)/home' },
      { label: 'Payment methods', icon: 'card-outline', route: '/(tabs)/wallet' },
    ],
  },
  {
    title: 'Preferences',
    items: [
      { label: 'Notifications', icon: 'notifications-outline', route: '/(tabs)/notifications' },
      { label: 'Promotions', icon: 'gift-outline', route: '/(tabs)/promotions' },
    ],
  },
  {
    title: 'Support & Safety',
    items: [
      { label: 'Help Center', icon: 'help-circle-outline', route: '/(tabs)/support' },
      { label: 'Chat with Support', icon: 'chatbubbles-outline', route: '/(tabs)/chat-support' },
      { label: 'Safety', icon: 'shield-checkmark-outline', route: '/(tabs)/safety' },
      { label: 'Privacy', icon: 'lock-closed-outline' },
    ],
  },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function SettingsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { t, locale, setLocale } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const onItem = (item: Item) => {
    setNote(null);
    if (item.route) {
      router.push(item.route as never);
    } else {
      setNote(`${item.label} is coming soon`);
    }
  };

  const onLogout = () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    void logout();
  };

  const name = user?.fullName ?? 'Rider';
  const email = user?.email ?? user?.phone ?? '';

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
    >
      <Text className="text-heading2 text-text-primary mb-md">{t('nav.settings')}</Text>

      {/* Profile header */}
      <View className="flex-row items-center bg-surface-card rounded-xl p-lg border border-border mb-lg">
        <View className="w-14 h-14 rounded-full items-center justify-center bg-brand-primary mr-md">
          <Text className="text-heading2 text-text-inverse font-bold">{initials(name)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{name}</Text>
          {email.length > 0 && <Text className="text-bodySmall text-text-tertiary mt-xs">{email}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </View>

      {/* Language switcher (P05) — FR / AR / EN with DZD + unit formatting */}
      <View className="mb-lg">
        <Text className="text-caption text-text-tertiary uppercase mb-sm">{t('auth.language')}</Text>
        <View className="bg-surface-card rounded-xl border border-border p-md">
          <Text className="text-bodySmall text-text-secondary mb-sm">{t('auth.language.hint')}</Text>
          <View className="flex-row gap-sm">
            {SUPPORTED_LOCALES.map((l) => (
              <TouchableOpacity
                key={l}
                activeOpacity={0.7}
                onPress={() => setLocale(l as Locale)}
                className={`flex-1 rounded-lg py-sm items-center border ${
                  locale === l ? 'bg-brand-primary border-brand-primary' : 'bg-surface-input border-border'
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

      {SECTIONS.map((section) => (
        <View key={section.title} className="mb-lg">
          <Text className="text-caption text-text-tertiary uppercase mb-sm">{section.title}</Text>
          <View className="bg-surface-card rounded-xl border border-border overflow-hidden">
            {section.items.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                className={`flex-row items-center px-md py-md ${i > 0 ? 'border-t border-border' : ''}`}
                activeOpacity={0.7}
                onPress={() => onItem(item)}
              >
                <View className="w-8 h-8 rounded-full items-center justify-center bg-surface-input mr-md">
                  <Ionicons name={item.icon} size={16} color="#475569" />
                </View>
                <Text className="flex-1 text-body text-text-primary">{item.label}</Text>
                <Ionicons name="chevron-forward" size={16} color="#94A3B8" />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}

      {note !== null && (
        <Text className="text-bodySmall text-text-secondary text-center mb-md">{note}</Text>
      )}

      {/* Logout */}
      <TouchableOpacity
        className={`rounded-lg py-md items-center ${confirming ? 'bg-brand-danger' : 'bg-surface-card border border-brand-danger'}`}
        activeOpacity={0.85}
        onPress={onLogout}
      >
        <Text className={`text-button ${confirming ? 'text-text-inverse' : 'text-brand-danger'}`}>
          {confirming ? 'Tap again to confirm' : 'Logout'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
