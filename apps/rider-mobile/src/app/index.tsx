/**
 * index.tsx — Splash / redirect screen for UberCole Rider.
 *
 * R-001 Splash: If logged in → tabs home, else → auth login.
 *
 * First-launch onboarding (template R4) is gated in the root _layout.tsx
 * before this screen is ever mounted, so no onboarding check is needed here.
 */

import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useAuthStore } from '../lib/auth';

export default function IndexScreen() {
  const { user, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#0EA5E9" />
      </View>
    );
  }

  if (user) {
    return <Redirect href="/(tabs)/home" />;
  }

  return <Redirect href="/(auth)/login" />;
}
