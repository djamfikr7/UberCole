/**
 * (tabs)/settings.tsx — R-025 Settings & Profile (Rider).
 *
 * Profile header (avatar initial + name + email) and grouped menu:
 * Profile / Saved Places / Notifications / Privacy / Language / Promotions /
 * Help Center / Safety, plus Logout. Routes that have no dedicated screen yet
 * show an inline "coming soon" note instead of navigating nowhere.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n, type Locale } from '@ubercole/shared';
import { useAuthStore } from '../../lib/auth';
import { apiRequest } from '../../lib/api-client';
import { useTheme } from '@ubercole/ui';

interface Item {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route?: string;
}

const buildSections = (t: (k: string) => string): { title: string; items: Item[] }[] => [
  {
    title: t('settings.account'),
    items: [
      { label: t('settings.editProfile'), icon: 'person-outline', route: '/(tabs)/edit-profile' },
      { label: t('settings.savedPlaces'), icon: 'location-outline', route: '/(tabs)/saved-places' },
      { label: 'Active sessions', icon: 'phone-portrait-outline', route: '/sessions' },
      { label: t('settings.paymentMethods'), icon: 'card-outline', route: '/(tabs)/wallet' },
    ],
  },
  {
    title: t('settings.preferences'),
    items: [
      { label: t('notif.title'), icon: 'notifications-outline', route: '/(tabs)/notifications' },
      { label: t('nav.promotions'), icon: 'gift-outline', route: '/(tabs)/promotions' },
    ],
  },
  {
    title: t('settings.supportSafety'),
    items: [
      { label: t('support.title'), icon: 'help-circle-outline', route: '/(tabs)/support' },
      { label: t('settings.chatSupport'), icon: 'chatbubbles-outline', route: '/(tabs)/chat-support' },
      { label: t('safety.title'), icon: 'shield-checkmark-outline', route: '/(tabs)/safety' },
      { label: t('settings.privacy'), icon: 'lock-closed-outline' },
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
  const qc = useQueryClient();
  // Design System v2 — appearance mode (light/dark/system)
  const { mode, setMode } = useTheme();

  // G2: notification channel preferences (push/sms/email)
  const { data: prefs } = useQuery({
    queryKey: ['notif-prefs'],
    queryFn: async () =>
      (
        await apiRequest<{ preferences: { pushEnabled: boolean; smsEnabled: boolean; emailEnabled: boolean } }>(
          '/notifications/preferences',
        )
      ).data.preferences,
  });
  const updatePrefs = useMutation({
    mutationFn: (patch: Partial<Record<'pushEnabled' | 'smsEnabled' | 'emailEnabled', boolean>>) =>
      apiRequest('/notifications/preferences', { method: 'PUT', body: patch }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notif-prefs'] }),
  });
  const channelRows = [
    { key: 'pushEnabled' as const, label: t('notif.push'), icon: 'notifications-outline' },
    { key: 'smsEnabled' as const, label: t('notif.sms'), icon: 'chatbubble-ellipses-outline' },
    { key: 'emailEnabled' as const, label: t('notif.email'), icon: 'mail-outline' },
  ];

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
      <TouchableOpacity
        className="flex-row items-center bg-surface-card rounded-xl p-lg border border-border mb-lg"
        activeOpacity={0.8}
        onPress={() => router.push('/(tabs)/edit-profile')}
        accessibilityRole="button"
        accessibilityLabel="Edit profile"
      >
        <View className="w-14 h-14 rounded-full items-center justify-center bg-brand-primary mr-md">
          <Text className="text-heading2 text-text-inverse font-bold">{initials(name)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{name}</Text>
          {email.length > 0 && <Text className="text-bodySmall text-text-tertiary mt-xs">{email}</Text>}
        </View>
        <Ionicons name="chevron-forward" size={18} color="#8C8294" />
      </TouchableOpacity>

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

      {/* Design System v2: appearance — light / dark / system */}
      <View className="mb-lg">
        <Text className="text-caption text-text-tertiary uppercase mb-sm">{t('theme.title')}</Text>
        <View className="bg-surface-card rounded-xl border border-border p-md">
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

      {/* G2: notification channel preferences */}
      <View className="mb-lg">
        <Text className="text-caption text-text-tertiary uppercase mb-sm">{t('notif.channels')}</Text>
        <View className="bg-surface-card rounded-xl border border-border overflow-hidden">
          {channelRows.map((c, i) => (
            <View key={c.key} className={`flex-row items-center px-md py-md ${i > 0 ? 'border-t border-border' : ''}`}>
              <View className="w-8 h-8 rounded-full items-center justify-center bg-surface-input mr-md">
                <Ionicons name={c.icon as keyof typeof Ionicons.glyphMap} size={16} color="#675D6D" />
              </View>
              <Text className="flex-1 text-body text-text-primary">{c.label}</Text>
              <Switch
                value={prefs?.[c.key] ?? true}
                onValueChange={(v) => updatePrefs.mutate({ [c.key]: v })}
                trackColor={{ false: '#C9BFC9', true: '#FB2576' }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#C9BFC9"
              />
            </View>
          ))}
        </View>
      </View>

      {buildSections(t).map((section) => (
        <View key={section.title} className="mb-lg">
          <Text className="text-caption text-text-tertiary uppercase mb-sm">{section.title}</Text>
          <View className="bg-surface-card rounded-xl border border-border overflow-hidden">
            {section.items.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                className={`flex-row items-center px-md py-md ${i > 0 ? 'border-t border-border' : ''}`}
                activeOpacity={0.7}
                onPress={() => onItem(item)}
                accessibilityState={item.route ? undefined : { disabled: true }}
              >
                <View className="w-8 h-8 rounded-full items-center justify-center bg-surface-input mr-md">
                  <Ionicons name={item.icon} size={16} color="#675D6D" />
                </View>
                <Text className="flex-1 text-body text-text-primary">{item.label}</Text>
                <Ionicons name="chevron-forward" size={16} color="#8C8294" />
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
          {confirming ? t('settings.confirmTap') : t('auth.logout')}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
