/**
 * (tabs)/notifications.tsx — Driver Notifications
 *
 * List notifications, tap to mark one read, mark-all-read.
 *
 * Endpoints:
 *   GET  /api/v1/notifications
 *   POST /api/v1/notifications/:id/read
 *   POST /api/v1/notifications/mark-all-read
 */

import { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api-client';

interface Notification {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
}

function typeIcon(type: string): keyof typeof Ionicons.glyphMap {
  const t = type.toUpperCase();
  if (t.includes('TRIP')) return 'car-outline';
  if (t.includes('PAYMENT') || t.includes('WALLET')) return 'cash-outline';
  if (t.includes('PROMO')) return 'gift-outline';
  if (t.includes('SUPPORT')) return 'chatbubble-outline';
  if (t.includes('SYSTEM')) return 'settings-outline';
  return 'notifications-outline';
}

export default function NotificationsScreen() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get<{ notifications: Notification[] }>('/api/v1/notifications?limit=50');
      setItems(res.notifications ?? []);
    } catch {
      /* silent */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void fetchNotifications(); }, [fetchNotifications]));

  const markRead = async (id: string) => {
    try {
      await api.post(`/api/v1/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    } catch {
      /* silent */
    }
  };

  const markAllRead = async () => {
    try {
      await api.post('/api/v1/notifications/mark-all-read');
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    } catch {
      /* silent */
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface-background">
      <View className="flex-row items-center justify-between px-lg border-b border-border" style={{ paddingTop: 56, paddingBottom: 12 }}>
        <Text className="text-heading1 text-text-primary">Notifications</Text>
        <TouchableOpacity onPress={markAllRead}>
          <Text className="text-bodySmall text-brand-secondary">Mark all read</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchNotifications(); }} tintColor="#10B981" />}
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        ListEmptyComponent={
          <View className="items-center py-3xl">
            <Ionicons name="notifications-off-outline" size={40} color="#CBD5E1" />
            <Text className="text-body text-text-tertiary mt-md">No notifications yet</Text>
          </View>
        }
        renderItem={({ item }) => {
          const unread = item.readAt === null;
          return (
            <TouchableOpacity
              onPress={() => void markRead(item.id)}
              className={`bg-surface-card rounded-xl p-lg mb-md border ${unread ? 'border-brand-secondary/40' : 'border-border'}`}
            >
              <View className="flex-row items-start">
                <View className={`w-10 h-10 rounded-full items-center justify-center mr-md ${unread ? 'bg-brand-secondary/15' : 'bg-surface-input'}`}>
                  <Ionicons name={typeIcon(item.type)} size={18} color={unread ? '#10B981' : '#94A3B8'} />
                </View>
                <View className="flex-1">
                  <View className="flex-row justify-between items-center">
                    <Text className={`text-bodySmall flex-1 ${unread ? 'text-text-primary' : 'text-text-secondary'}`}>{item.title}</Text>
                    {unread && <View className="w-2 h-2 rounded-full bg-brand-secondary ml-sm" />}
                  </View>
                  <Text className="text-caption text-text-secondary mt-xs">{item.body}</Text>
                  <Text className="text-caption text-text-tertiary mt-xs">{new Date(item.createdAt).toLocaleString()}</Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}
