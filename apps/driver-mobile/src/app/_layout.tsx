import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { I18nManager, View, Text } from 'react-native';
import { I18nProvider } from '@ubercole/shared';
import { initDriverSocket } from '../store/driver-store';
import '../global.css';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [qClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));

  useEffect(() => {
    // Restore token & connect socket (auth'd handshake) if a token exists.
    // initDriverSocket attaches trip:offer / negotiation:offer / status listeners.
    (async () => {
      await initDriverSocket();
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text>UberCole Driver</Text>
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
      <QueryClientProvider client={qClient}>
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
        <StatusBar style="auto" />
      </QueryClientProvider>
    </I18nProvider>
  );
}
