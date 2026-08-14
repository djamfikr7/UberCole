/**
 * (tabs)/wallet.tsx — redirect shim.
 *
 * The driver's wallet & payout experience lives in the Earnings hub
 * (earnings.tsx, D3 Panel 1 + Panel 3). This hidden route simply forwards
 * there so any legacy `router.push('/(tabs)/wallet')` still lands correctly.
 */

import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';

export default function WalletScreen() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/(tabs)/earnings');
  }, [router]);

  return (
    <View className="flex-1 items-center justify-center bg-surface-background">
      <ActivityIndicator size="large" color="#10B981" />
    </View>
  );
}
