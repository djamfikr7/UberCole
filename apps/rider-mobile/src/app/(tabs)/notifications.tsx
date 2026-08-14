/**
 * (tabs)/notifications.tsx — R-021 Notifications.
 *
 * Grouped list with read/unread styling, tap-to-mark-read, and mark-all-read.
 *
 * Endpoints (relative to /api/v1):
 *   GET  /notifications               — { notifications, pagination }
 *   POST /notifications/:id/read      — mark one read
 *   POST /notifications/mark-all-read — mark all read
 */

import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

interface NotificationsResponse {
  notifications: NotificationItem[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

function typeIcon(type: string): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'RIDE_MATCHED':
    case 'TRIP_ASSIGNED':
      return 'car-outline';
    case 'TRIP_COMPLETE':
      return 'checkmark-circle-outline';
    case 'PROMO':
      return 'gift-outline';
    case 'PAYMENT_CONFIRMED':
      return 'cash-outline';
    case 'NO_DRIVER_FOUND':
      return 'alert-circle-outline';
    case 'SYSTEM':
      return 'settings-outline';
    default:
      return 'notifications-outline';
  }
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function NotificationsScreen() {
  const { t } = useI18n();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<NotificationsResponse>('/notifications?limit=50');
      if (res.ok) setNotifications(res.data.notifications ?? []);
    } catch {
      /* empty state */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  const markOneRead = async (item: NotificationItem) => {
    if (item.readAt !== null) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    try {
      await apiRequest(`/notifications/${item.id}/read`, { method: 'POST', body: {} });
    } catch {
      /* ignore */
    }
  };

  const markAllRead = async () => {
    setNotifications((prev) =>
      prev.map((n) => (n.readAt === null ? { ...n, readAt: new Date().toISOString() } : n)),
    );
    try {
      await apiRequest('/notifications/mark-all-read', { method: 'POST', body: {} });
    } catch {
      /* ignore */
    }
  };

  const renderItem = ({ item }: { item: NotificationItem }) => {
    const unread = item.readAt === null;
    return (
      <TouchableOpacity
        className={`flex-row p-md mb-xs rounded-lg border ${
          unread ? 'bg-brand-primary/5 border-brand-primary/30' : 'bg-surface-card border-border'
        }`}
        activeOpacity={0.8}
        onPress={() => void markOneRead(item)}
      >
        <View className="w-10 h-10 rounded-full items-center justify-center bg-surface-input mr-md">
          <Ionicons name={typeIcon(item.type)} size={18} color="#0EA5E9" />
        </View>
        <View className="flex-1 pr-sm">
          <Text className={`text-body ${unread ? 'text-text-primary font-semibold' : 'text-text-secondary'}`}>
            {item.title}
          </Text>
          <Text className="text-bodySmall text-text-tertiary mt-xs" numberOfLines={2}>
            {item.body}
          </Text>
          <Text className="text-caption text-text-tertiary mt-xs">{fmtTime(item.createdAt)}</Text>
        </View>
        {unread && <View className="w-2 h-2 rounded-full bg-brand-primary mt-sm" />}
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#0EA5E9" />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <View className="flex-row justify-between items-center mb-md">
        <Text className="text-heading2 text-text-primary">{t('notif.title')}</Text>
        <TouchableOpacity onPress={() => void markAllRead()}>
          <Text className="text-bodySmall text-brand-primary">{t('notif.markAll')}</Text>
        </TouchableOpacity>
      </View>

      {notifications.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <Ionicons name="notifications-off-outline" size={48} color="#94A3B8" />
          <Text className="text-body text-text-tertiary mt-md">{t('notif.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void fetchNotifications();
              }}
              tintColor="#0EA5E9"
            />
          }
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}
    </View>
  );
}
