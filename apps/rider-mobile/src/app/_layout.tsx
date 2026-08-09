/**
 * _layout.tsx — Root layout for UberCole Rider Mobile.
 *
 * Wraps every screen with:
 *  - QueryClientProvider (@tanstack/react-query)
 *  - Auth bootstrap (reads stored tokens, fetches /auth/me)
 *  - SplashScreen hiding once bootstrap completes
 *
 * This is the first file Expo Router renders for every route.
 */

import '../global.css';

import { useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, View } from 'react-native';
import { Slot, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@ubercole/shared';
import { useAuthStore } from '../lib/auth';
import { hasOnboarded } from '../lib/onboarding';
import OnboardingFlow from '../components/onboarding/OnboardingFlow';

// Prevent splash from auto-hiding
SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // 30 s
      retry: 2,
    },
  },
});

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);
  // null = still checking; boolean = resolved. Gates the first-launch
  // onboarding flow (template R4) before the normal app is mounted.
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    async function init() {
      await bootstrap();
      setOnboarded(await hasOnboarded());
      setAppReady(true);
      await SplashScreen.hideAsync();
    }
    init();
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
        // RTL for Arabic (best-effort; full effect on native after reload)
        if (I18nManager.isRTL !== (locale === 'ar')) {
          I18nManager.forceRTL(locale === 'ar');
        }
      }}
    >
      <QueryClientProvider client={queryClient}>
        <SystemUI.StatusBar style="auto" />
        {onboarded === false ? (
          <OnboardingFlow onComplete={() => setOnboarded(true)} />
        ) : (
          <Slot />
        )}
      </QueryClientProvider>
    </I18nProvider>
  );
}