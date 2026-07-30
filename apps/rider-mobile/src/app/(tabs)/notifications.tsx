/**
 * (tabs)/notifications.tsx — R-021 Notifications
 * 
 * Grouped list, read/unread, deep-link rows, mark-all-read.
 * States: empty, loading.
 */

import { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { apiRequest } from '../../lib/api-client';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsScreen() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiRequest('/notifications');
      setNotifications(res.notifications || []);
    } catch { /* empty state */ } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const markAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) });
      setNotifications(prev => prev.map(n => ({ ...n, readAt: new Date().toISOString() })));
    } catch { /* ignore */ }
  };

  const typeIcon: Record<string, string> = {
    RIDE_MATCHED: '🚗', TRIP_COMPLETE: '✅', PROMO: '🎁', SYSTEM: '⚙️',
    NO_DRIVER_FOUND: '❌', TRIP_ASSIGNED: '📋',
  };

  const renderItem = ({ item }: { item: NotificationItem }) => (
    <View className={`flex-row p-md mb-xs rounded-lg border ${item.readAt ? 'bg-surface-card border-border' : 'bg-brand-primary/5 border-brand-primary/30'}`}>
      <Text className="text-xl mr-md">{typeIcon[item.type] || '🔔'}</Text>
      <View className="flex-1">
        <Text className={`text-body ${item.readAt ? 'text-text-secondary' : 'text-text-primary font-semibold'}`}>
          {item.title}
        </Text>
        <Text className="text-bodySmall text-text-tertiary mt-xs" numberOfLines={2}>{item.body}</Text>
        <Text className="text-caption text-text-tertiary mt-xs">
          {new Date(item.createdAt).toLocaleString()}
        </Text>
      </View>
      {!item.readAt && <View className="w-2 h-2 rounded-full bg-brand-primary mt-sm" />}
    </View>
  );

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-surface-background"><ActivityIndicator size="large" color="#0EA5E9" /></View>;
  }

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <View className="flex-row justify-between items-center mb-md">
        <Text className="text-heading2 text-text-primary">Notifications</Text>
        <TouchableOpacity onPress={markAllRead}>
          <Text className="text-bodySmall text-brand-primary">Mark all read</Text>
        </TouchableOpacity>
      </View>

      {notifications.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-body text-text-tertiary">No notifications yet</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchNotifications(); }} />}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}
    </View>
  );
}
