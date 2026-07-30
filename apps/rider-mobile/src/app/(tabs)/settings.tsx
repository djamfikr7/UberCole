/**
 * (tabs)/settings.tsx — R-025 Settings (Rider)
 * 
 * Grouped list: Edit Profile, Saved Places, Notification Preferences,
 * Privacy, Language, Help, Logout.
 */

import { View, Text, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../lib/auth';

const SECTIONS = [
  { title: 'Account', items: [
    { label: 'Edit Profile', icon: '👤', route: '/profile' },
    { label: 'Saved Places', icon: '📍', route: '/saved-places' },
    { label: 'Payment Methods', icon: '💳', route: '/wallet' },
  ]},
  { title: 'Preferences', items: [
    { label: 'Notifications', icon: '🔔', route: '/notifications' },
    { label: 'Language', icon: '🌐', route: null },
    { label: 'Promotions', icon: '🎁', route: '/promotions' },
  ]},
  { title: 'Support', items: [
    { label: 'Help Center', icon: '❓', route: '/support' },
    { label: 'Safety', icon: '🛡️', route: null },
  ]},
];

export default function SettingsScreen() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() },
    ]);
  };

  return (
    <ScrollView className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-lg">Settings</Text>

      {SECTIONS.map(section => (
        <View key={section.title} className="mb-lg">
          <Text className="text-bodySmall text-text-tertiary uppercase mb-sm">{section.title}</Text>
          <View className="bg-surface-card rounded-lg border border-border overflow-hidden">
            {section.items.map((item, i) => (
              <TouchableOpacity
                key={item.label}
                className={`flex-row items-center px-md py-md ${i > 0 ? 'border-t border-border' : ''}`}
                onPress={() => item.route && router.push(item.route as any)}
              >
                <Text className="text-lg mr-md">{item.icon}</Text>
                <Text className="flex-1 text-body text-text-primary">{item.label}</Text>
                <Text className="text-text-tertiary">›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}

      <TouchableOpacity
        className="bg-status-error/10 rounded-lg py-md items-center mb-20"
        onPress={handleLogout}
      >
        <Text className="text-button text-status-error">Log Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
