/**
 * (tabs)/_layout.tsx — Tab navigator for UberCole Rider.
 *
 * Four tabs: Home (map/request), Trips (history), Wallet, Settings.
 * Uses @react-navigation/bottom-tabs with Expo Router integration.
 */

import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';

// Tab bar icons (template R1: Home / Activity / Wallet / Profile).
type TabIconProps = { color: string; size: number };

function HomeIcon({ color, size }: TabIconProps) {
  return <Ionicons name="home" size={size} color={color} />;
}
function TripsIcon({ color, size }: TabIconProps) {
  return <Ionicons name="time-outline" size={size} color={color} />;
}
function OrdersIcon({ color, size }: TabIconProps) {
  return <Ionicons name="receipt-outline" size={size} color={color} />;
}
function WalletIcon({ color, size }: TabIconProps) {
  return <Ionicons name="wallet-outline" size={size} color={color} />;
}
function SettingsIcon({ color, size }: TabIconProps) {
  return <Ionicons name="person-outline" size={size} color={color} />;
}
function DemoIcon({ color, size }: TabIconProps) {
  return <Ionicons name="flash-outline" size={size} color={color} />;
}

export default function TabsLayout() {
  // Localized tab labels (P05) — re-renders on locale change via the store.
  const { t } = useI18n();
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
      {/* Primary tabs — a clean 4-tab bar: Home, Trips, Wallet, Settings.
          `trip-history` is the real screen file (the old `trips` entry pointed
          at a nonexistent route). */}
      <Tabs.Screen
        name="home"
        options={{
          title: t('nav.home'),
          tabBarIcon: ({ color, size }) => <HomeIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="trip-history"
        options={{
          title: t('nav.trips'),
          tabBarIcon: ({ color, size }) => <TripsIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('nav.orders'),
          tabBarIcon: ({ color, size }) => <OrdersIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: t('nav.wallet'),
          tabBarIcon: ({ color, size }) => <WalletIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav.settings'),
          tabBarIcon: ({ color, size }) => <SettingsIcon color={color} size={size} />,
        }}
      />
      {/* Demo Control — on-press button panel for triggering real platform
          actions (rides, orders, admin stats, dispatcher rebalance) via the
          platform-orchestrator HTTP API. Dev-only: hidden in production. */}
      {__DEV__ ? (
        <Tabs.Screen
          name="demo-control"
          options={{
            title: 'Demo',
            tabBarIcon: ({ color, size }) => <DemoIcon color={color} size={size} />,
          }}
        />
      ) : (
        <Tabs.Screen name="demo-control" options={{ href: null }} />
      )}
      {/* Secondary / flow screens — still routable via router.push()/Link, but
          hidden from the tab bar (href: null) so navigation stays logical. */}
      <Tabs.Screen name="fare-estimate" options={{ href: null }} />
      <Tabs.Screen name="request-ride" options={{ href: null }} />
      <Tabs.Screen name="negotiate" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="promotions" options={{ href: null }} />
      <Tabs.Screen name="support" options={{ href: null }} />
      <Tabs.Screen name="chat-support" options={{ href: null }} />
      <Tabs.Screen name="safety" options={{ href: null }} />
      <Tabs.Screen name="trip-tracking" options={{ href: null }} />
      <Tabs.Screen name="trip-summary" options={{ href: null }} />
      <Tabs.Screen name="rate-driver" options={{ href: null }} />
      <Tabs.Screen name="trip-detail" options={{ href: null }} />
      <Tabs.Screen name="trip-chat" options={{ href: null }} />
      <Tabs.Screen name="call-history" options={{ href: null }} />
      <Tabs.Screen name="shared-rides" options={{ href: null }} />
      <Tabs.Screen name="courier" options={{ href: null }} />
      <Tabs.Screen name="food" options={{ href: null }} />
      <Tabs.Screen name="grocery" options={{ href: null }} />
      <Tabs.Screen name="loyalty" options={{ href: null }} />
      <Tabs.Screen name="roadside" options={{ href: null }} />
      <Tabs.Screen name="fleet" options={{ href: null }} />
    </Tabs>
  );
}