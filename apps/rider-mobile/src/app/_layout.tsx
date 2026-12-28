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

import type { ReactNode } from 'react';
import { Component, useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, Text, View } from 'react-native';
import { Slot, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@ubercole/shared';
import { ThemeProvider, useTheme } from '@ubercole/ui';
import { useAuthStore } from '../lib/auth';
import { startNotificationSocket } from '../lib/notification-socket';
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

// Error boundary — catches render errors in descendants and shows a fallback
// instead of a blank screen.
class DiagBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error | null } {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    console.error('[DiagBoundary] render error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, padding: 20, justifyContent: 'center' }}>
          <Text>Something went wrong: {String(this.state.error)}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function RootLayout() {
  const [appReady, setAppReady] = useState(false);
  // null = still checking; boolean = resolved. Gates the first-launch
  // onboarding flow (template R4) before the normal app is mounted.
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    let stopNotifications: (() => void) | undefined;
    async function init() {
      await bootstrap();
      // RT-01 (client): foreground `notification:new` listener (Expo Push
      // handles background/closed app delivery).
      stopNotifications = startNotificationSocket(queryClient);
      setOnboarded(await hasOnboarded());
      setAppReady(true);
      await SplashScreen.hideAsync();
    }
    init();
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
          // RTL for Arabic (best-effort; full effect on native after reload)
          if (I18nManager.isRTL !== (locale === 'ar')) {
            I18nManager.forceRTL(locale === 'ar');
          }
        }}
      >
        <QueryClientProvider client={queryClient}>
          <DiagBoundary>
            <ThemedRoot>
              {onboarded === false ? (
                <OnboardingFlow onComplete={() => setOnboarded(true)} />
              ) : (
                <Slot />
              )}
            </ThemedRoot>
          </DiagBoundary>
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
    <View style={{ flex: 1 }}>
      <View className={isDark ? 'dark flex-1' : 'flex-1'} style={{ flex: 1 }}>
        <SystemUI.StatusBar style={isDark ? 'light' : 'dark'} />
        {children}
      </View>
    </View>
  );
}