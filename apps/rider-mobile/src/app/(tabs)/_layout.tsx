/**
 * (tabs)/_layout.tsx — Tab navigator for UberCole Rider.
 *
 * Primary tabs: Home (map/booking hub), Trips, Orders, Wallet, Profile.
 * Secondary flow screens stay routable but hidden from the bar.
 */

import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useTheme } from '@ubercole/ui';

type TabIconProps = { color: string; size: number; focused: boolean };

function icon(focusedName: keyof typeof Ionicons.glyphMap, name: keyof typeof Ionicons.glyphMap) {
  return function TabIcon({ color, size, focused }: TabIconProps) {
    return <Ionicons name={focused ? focusedName : name} size={size} color={color} />;
  };
}

const HomeIcon = icon('home', 'home-outline');
const TripsIcon = icon('time', 'time-outline');
const OrdersIcon = icon('receipt', 'receipt-outline');
const WalletIcon = icon('wallet', 'wallet-outline');
const SettingsIcon = icon('person', 'person-outline');
const DemoIcon = icon('flash', 'flash-outline');

export default function TabsLayout() {
  // Localized tab labels (P05) — re-renders on locale change via the store.
  const { t } = useI18n();
  const { isDark } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#FB2576',
        tabBarInactiveTintColor: isDark ? '#918397' : '#8C8294',
        tabBarStyle: {
          backgroundColor: isDark ? '#15101D' : '#FFFFFF',
          borderTopColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(23,18,28,0.12)',
          borderTopWidth: 1,
          height: Platform.OS === 'ios' ? 88 : 64,
          paddingBottom: Platform.OS === 'ios' ? 28 : 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      {/* Primary tabs */}
      <Tabs.Screen
        name="home"
        options={{
          title: t('nav.home'),
          tabBarIcon: ({ color, size, focused }) => <HomeIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="trip-history"
        options={{
          title: t('nav.trips'),
          tabBarIcon: ({ color, size, focused }) => <TripsIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: t('nav.orders'),
          tabBarIcon: ({ color, size, focused }) => <OrdersIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: t('nav.wallet'),
          tabBarIcon: ({ color, size, focused }) => <WalletIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav.settings'),
          tabBarIcon: ({ color, size, focused }) => <SettingsIcon color={color} size={size} focused={focused} />,
        }}
      />
      {/* Demo Control — dev-only panel for triggering real platform actions. */}
      {__DEV__ ? (
        <Tabs.Screen
          name="demo-control"
          options={{
            title: 'Demo',
            tabBarIcon: ({ color, size, focused }) => <DemoIcon color={color} size={size} focused={focused} />,
          }}
        />
      ) : (
        <Tabs.Screen name="demo-control" options={{ href: null }} />
      )}
      {/* Secondary / flow screens — routable via router.push()/Link, hidden here. */}
      <Tabs.Screen name="fare-estimate" options={{ href: null }} />
      <Tabs.Screen name="request-ride" options={{ href: null }} />
      <Tabs.Screen name="negotiate" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="promotions" options={{ href: null }} />
      <Tabs.Screen name="saved-places" options={{ href: null }} />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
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
