/**
 * (tabs)/_layout.tsx — Driver tab navigator.
 *
 * Primary tabs: Home (dashboard), Earnings, Trips, Quests, Profile.
 * Flow screens (active trip, offers, chat, …) stay routable but hidden.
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

const HomeIcon = icon('speedometer', 'speedometer-outline');
const EarningsIcon = icon('cash', 'cash-outline');
const TripsIcon = icon('car', 'car-outline');
const QuestsIcon = icon('trophy', 'trophy-outline');
const SettingsIcon = icon('person', 'person-outline');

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
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      {/* Primary tabs */}
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('nav.home'),
          tabBarIcon: ({ color, size, focused }) => <HomeIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: t('nav.earnings'),
          tabBarIcon: ({ color, size, focused }) => <EarningsIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="trips"
        options={{
          title: t('nav.trips'),
          tabBarIcon: ({ color, size, focused }) => <TripsIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="quests"
        options={{
          title: t('nav.quests'),
          tabBarIcon: ({ color, size, focused }) => <QuestsIcon color={color} size={size} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav.settings'),
          tabBarIcon: ({ color, size, focused }) => <SettingsIcon color={color} size={size} focused={focused} />,
        }}
      />
      {/* Secondary / flow screens — routable via router.push()/socket flow,
          but hidden from the tab bar (href: null) so navigation stays logical. */}
      <Tabs.Screen name="active-trip" options={{ href: null }} />
      <Tabs.Screen name="trip-chat" options={{ href: null }} />
      <Tabs.Screen name="incoming-request" options={{ href: null }} />
      <Tabs.Screen name="negotiation-offer" options={{ href: null }} />
      <Tabs.Screen name="shared-rides" options={{ href: null }} />
      <Tabs.Screen name="jobs" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="ratings" options={{ href: null }} />
      <Tabs.Screen name="schedule" options={{ href: null }} />
      <Tabs.Screen name="support" options={{ href: null }} />
      <Tabs.Screen name="vehicle" options={{ href: null }} />
      <Tabs.Screen name="documents" options={{ href: null }} />
    </Tabs>
  );
}
