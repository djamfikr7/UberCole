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
import type { ReactNode } from 'react';
import { ActivityIndicator, I18nManager, View } from 'react-native';
import { Slot, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@ubercole/shared';
import { ThemeProvider, useTheme } from '@ubercole/ui';
import { useAuthStore } from '../lib/auth';
import { startNotificationSocket } from '../lib/notification-socket';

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
    let stopNotifications: (() => void) | undefined;
    (async () => {
      await bootstrap();
      stopNotifications = startNotificationSocket(queryClient);
      setAppReady(true);
      await SplashScreen.hideAsync();
    })();
    return () => stopNotifications?.();
  }, [bootstrap]);

  if (!appReady) {
    return (
      <ThemeProvider>
        <View className="flex-1 items-center justify-center bg-brand-primary">
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <I18nProvider
        onLocaleChange={(locale) => {
          if (I18nManager.isRTL !== (locale === 'ar')) {
            I18nManager.forceRTL(locale === 'ar');
          }
        }}
      >
        <QueryClientProvider client={queryClient}>
          <ThemedRoot>
            <Slot />
          </ThemedRoot>
        </QueryClientProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

/**
 * Design System v2 — applies the `dark` class on the native root so the CSS
 * variable tokens flip; syncs the status bar. On web the ThemeProvider toggles
 * documentElement directly (NativeWind web runtime observes the class).
 */
function ThemedRoot({ children }: { children: ReactNode }) {
  const { isDark } = useTheme();
  return (
    <View className={isDark ? 'dark flex-1' : 'flex-1'} style={{ flex: 1 }}>
      <SystemUI.StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
    </View>
  );
}
