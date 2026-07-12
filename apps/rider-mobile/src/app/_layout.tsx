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
import { ActivityIndicator, View } from 'react-native';
import { Slot, SplashScreen } from 'expo-router';
import * as SystemUI from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '../lib/auth';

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
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    async function init() {
      await bootstrap();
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
    <QueryClientProvider client={queryClient}>
      <SystemUI.StatusBar style="auto" />
      <Slot />
    </QueryClientProvider>
  );
}