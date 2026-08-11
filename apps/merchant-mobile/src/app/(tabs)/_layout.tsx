/**
 * (tabs)/_layout.tsx — Tab navigator for UberCole Merchant.
 *
 * Five tabs: Dashboard (orders), Menu (items), Slots (pickup windows), Wallet (G1 settlements), Settings.
 * Localized labels via @ubercole/shared i18n.
 */

import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';

type TabIconProps = { color: string; size: number };

function OrdersIcon({ color, size }: TabIconProps) {
  return <Ionicons name="receipt-outline" size={size} color={color} />;
}
function MenuIcon({ color, size }: TabIconProps) {
  return <Ionicons name="restaurant-outline" size={size} color={color} />;
}
function SlotsIcon({ color, size }: TabIconProps) {
  return <Ionicons name="calendar-outline" size={size} color={color} />;
}
function SettingsIcon({ color, size }: TabIconProps) {
  return <Ionicons name="person-outline" size={size} color={color} />;
}
function WalletIcon({ color, size }: TabIconProps) {
  return <Ionicons name="wallet-outline" size={size} color={color} />;
}

export default function TabsLayout() {
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#0EA5E9',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: '#E2E8F0', borderTopWidth: 1 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('merchant.orders'),
          tabBarIcon: ({ color, size }) => <OrdersIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: t('merchant.menu'),
          tabBarIcon: ({ color, size }) => <MenuIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="slots"
        options={{
          title: t('merchant.slots'),
          tabBarIcon: ({ color, size }) => <SlotsIcon color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: t('merchant.wallet'),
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
    </Tabs>
  );
}
