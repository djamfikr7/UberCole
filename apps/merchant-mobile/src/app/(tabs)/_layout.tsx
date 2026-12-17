/**
 * (tabs)/_layout.tsx — Tab navigator for UberCole Merchant.
 *
 * Five tabs: Dashboard (orders), Menu (items), Slots (pickup windows), Wallet (G1 settlements), Settings.
 * Localized labels via @ubercole/shared i18n; Aurora token colors.
 */

import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@ubercole/ui';
import { useI18n } from '@ubercole/shared';

type TabIconProps = { color: string; size: number; focused: boolean };

function icon(focusedName: keyof typeof Ionicons.glyphMap, name: keyof typeof Ionicons.glyphMap) {
  return function TabIcon({ color, size, focused }: TabIconProps) {
    return <Ionicons name={focused ? focusedName : name} size={size} color={color} />;
  };
}

const OrdersIcon = icon('receipt', 'receipt-outline');
const MenuIcon = icon('restaurant', 'restaurant-outline');
const SlotsIcon = icon('calendar', 'calendar-outline');
const WalletIcon = icon('wallet', 'wallet-outline');
const SettingsIcon = icon('person', 'person-outline');

export default function TabsLayout() {
  const { t } = useI18n();
  const { isDark } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Aurora signal magenta (tokens.css --brand-primary).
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
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('merchant.orders'),
          tabBarIcon: ({ color, size, focused }) => <OrdersIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: t('merchant.menu'),
          tabBarIcon: ({ color, size, focused }) => <MenuIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="slots"
        options={{
          title: t('merchant.slots'),
          tabBarIcon: ({ color, size, focused }) => <SlotsIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: t('merchant.wallet'),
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
    </Tabs>
  );
}
