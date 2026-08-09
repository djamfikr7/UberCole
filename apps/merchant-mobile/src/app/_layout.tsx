/**
 * _layout.tsx — Root layout for UberCole Merchant Mobile.
 *
 * Wraps every screen with:
 *  - I18nProvider (@ubercole/shared — AR/EN/FR + DZD formatting)
 *  - QueryClientProvider (@tanstack/react-query)
 *  - Auth bootstrap (reads stored tokens, fetches /auth/me)
 */

import '../global.css';

import { useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, View } from 'react-native';
import { Slot, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@ubercole/shared';
import { useAuthStore } from '../lib/auth';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 2 },
  },
});

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    (async () => {
      await bootstrap();
      setAppReady(true);
      await SplashScreen.hideAsync();
    })();
  }, [bootstrap]);

  if (!appReady) {
    return (
      <View className="flex-1 items-center justify-center bg-brand-primary">
        <ActivityIndicator size="large" color="#FFFFFF" />
      </View>
    );
  }

  return (
    <I18nProvider
      onLocaleChange={(locale) => {
        if (I18nManager.isRTL !== (locale === 'ar')) {
          I18nManager.forceRTL(locale === 'ar');
        }
      }}
    >
      <QueryClientProvider client={queryClient}>
        <SystemUI.StatusBar style="auto" />
        <Slot />
      </QueryClientProvider>
    </I18nProvider>
  );
}
