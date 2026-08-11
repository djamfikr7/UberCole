import { Tabs } from 'expo-router';
import { useI18n } from '@ubercole/shared';

export default function TabsLayout() {
  // Localized tab labels (P05) — re-renders on locale change via the store.
  const { t } = useI18n();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#0ea5e9' }}>
      {/* Primary tabs — a clean 5-tab bar: Dashboard, Earnings, Trips, Quests, Settings. */}
      <Tabs.Screen name="dashboard" options={{ title: t('nav.home'), tabBarIcon: () => null }} />
      <Tabs.Screen name="earnings" options={{ title: t('nav.earnings'), tabBarIcon: () => null }} />
      <Tabs.Screen name="trips" options={{ title: t('nav.trips'), tabBarIcon: () => null }} />
      <Tabs.Screen name="quests" options={{ title: t('nav.quests'), tabBarIcon: () => null }} />
      <Tabs.Screen name="settings" options={{ title: t('nav.settings'), tabBarIcon: () => null }} />
      {/* Secondary / flow screens — still routable via router.push()/socket flow,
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
      <Tabs.Screen name="wallet" options={{ href: null }} />
    </Tabs>
  );
}
