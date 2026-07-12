import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { View, Text } from 'react-native';
import { io } from 'socket.io-client';

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [qClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } }));

  useEffect(() => {
    // Restore token & connect socket if available
    (async () => {
      const token = await SecureStore.getItemAsync('driver_access_token');
      if (token) {
        io((process.env.EXPO_PUBLIC_SOCKET_URL as string) || 'http://localhost:3002', { auth: { token } });
      }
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
    <QueryClientProvider client={qClient}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}
