/**
 * (tabs)/_layout.tsx — Tab navigator for UberCole Rider.
 *
 * Four tabs: Home (map/request), Trips (history), Wallet, Settings.
 * Uses @react-navigation/bottom-tabs with Expo Router integration.
 */

import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

// Tab icon components — placeholder empty circles until Lucide icons are wired.
// Kept as actual components (not <Platform />) because Platform is a module,
// not a JSX element. Platform.OS is still used below for iOS sizing.
type TabIconProps = { color: string; size: number };

function HomeIcon({ color, size }: TabIconProps) {
  void color;
  void size;
  return null;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0EA5E9',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2E8F0',
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 60,
          paddingBottom: Platform.OS === 'ios' ? 28 : 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <HomeIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="fare-estimate"
        options={{
          title: 'Fare',
        }}
      />
      <Tabs.Screen
        name="request-ride"
        options={{
          title: 'Request',
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: 'Trips',
          // Placeholder until full screen is built
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: 'Wallet',
          // Placeholder
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          // Placeholder
        }}
      />
    </Tabs>
  );
}