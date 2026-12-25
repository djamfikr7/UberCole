/**
 * (tabs)/settings.tsx — Merchant settings: language switcher + logout.
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { LOCALE_NAMES, SUPPORTED_LOCALES, useI18n, type Locale } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';
import { useAuthStore } from '../../lib/auth';
import { useAuroraColors } from '../../components/ui';

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

export default function MerchantSettings() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { t, locale, setLocale } = useI18n();
  // Design System v2 — appearance mode (light/dark/system)
  const { mode, setMode } = useTheme();
  const colors = useAuroraColors();
  const [confirming, setConfirming] = useState(false);

  const name = user?.fullName ?? 'Merchant';

  const onLogout = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    await logout();
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading2 text-text-primary mb-md">{t('nav.settings')}</Text>

      {/* Profile header */}
      <View className="flex-row items-center bg-surface-card rounded-xl p-lg border border-border mb-lg">
        <View className="w-14 h-14 rounded-full items-center justify-center bg-brand-primary mr-md">
          <Text className="text-heading2 text-text-inverse font-bold">{initials(name)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{name}</Text>
          <Text className="text-bodySmall text-text-tertiary mt-xs">{user?.email ?? user?.phone ?? ''}</Text>
        </View>
      </View>

      {/* Store profile (name, kind, status, commission) */}
      <TouchableOpacity
        className="mb-lg flex-row items-center rounded-xl border border-border bg-surface-card p-md"
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={t('merchant.storeProfile', 'Store profile')}
        onPress={() => router.push('/store-profile')}
      >
        <View className="mr-sm h-10 w-10 items-center justify-center rounded-full bg-surface-input">
          <Ionicons name="storefront-outline" size={20} color={colors.signal} />
        </View>
        <View className="flex-1">
          <Text className="text-body text-text-primary">
            {t('merchant.storeProfile', 'Store profile')}
          </Text>
          <Text className="mt-xs text-caption text-text-tertiary">
            {t('merchant.storeProfileHint', 'Name, status and commission')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </TouchableOpacity>

      {/* Language switcher */}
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

      {/* Logout */}
      <TouchableOpacity
        className={`rounded-lg py-md items-center ${confirming ? 'bg-brand-danger' : 'bg-surface-card border border-brand-danger'}`}
        activeOpacity={0.85}
        onPress={() => void onLogout()}
      >
        <Text className={`text-button ${confirming ? 'text-text-inverse' : 'text-brand-danger'}`}>
          {confirming ? t('common.confirm') : t('auth.logout')}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
