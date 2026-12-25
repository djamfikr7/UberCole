import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { I18nManager, View, Text } from 'react-native';
import { I18nProvider } from '@ubercole/shared';
import { ThemeProvider, useTheme } from '@ubercole/ui';
import { initDriverSocket, loadPendingPayments, startOfferExpiryWatcher } from '../store/driver-store';
import { useAuth } from '../lib/auth';
import '../global.css';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [qClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));
  const restore = useAuth((s) => s.restore);

  useEffect(() => {
    const stopExpiryWatcher = startOfferExpiryWatcher();
    const pendingTimer = setInterval(() => {
      if (useAuth.getState().user) void loadPendingPayments().catch(() => undefined);
    }, 15_000);
    let stopSocket: (() => void) | undefined;
    // Restore the persisted session FIRST so the socket handshake carries a
    // valid JWT (the backend rejects token-less connections). After restore,
    // connect the socket only when a user is actually signed in.
    (async () => {
      await restore();
      const { user: u } = useAuth.getState();
      if (u) {
        stopSocket = await initDriverSocket();
        void loadPendingPayments().catch(() => undefined);
      }
      setReady(true);
    })();
    return () => {
      stopExpiryWatcher();
      clearInterval(pendingTimer);
      stopSocket?.();
    };
  }, [restore]);

  if (!ready) {
    return (
      <ThemeProvider>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text>UberCole Driver</Text>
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
        <QueryClientProvider client={qClient}>
          <ThemedRoot>
            <Stack>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            </Stack>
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
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {children}
    </View>
  );
}
