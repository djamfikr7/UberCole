import { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api-client';

interface Notification {
  id: string;
  title: string;
  body: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await api.get<{ notifications: Notification[] }>('/api/v1/notifications');
      setItems(res.notifications || []);
    } catch { /* silent */ } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const markRead = async (id: string) => {
    try {
      await api.post(`/api/v1/notifications/${id}/read`);
      setItems(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    } catch { /* silent */ }
  };

  const markAllRead = async () => {
    try {
      await api.post('/api/v1/notifications/read-all');
      setItems(prev => prev.map(n => ({ ...n, read: true })));
    } catch { /* silent */ }
  };

  const typeIcon: Record<string, string> = {
    trip: '🚗', payment: '💰', system: '⚙️', promotion: '🎉', support: '💬',
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <Text className="text-gray-400">Loading...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <View className="flex-row items-center justify-between px-4 pt-14 pb-3 bg-white border-b border-gray-100">
        <Text className="text-xl font-bold text-gray-900">Notifications</Text>
        <TouchableOpacity onPress={markAllRead}>
          <Text className="text-blue-600 text-sm font-medium">Mark all read</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchNotifications(); }} />}
        contentContainerClassName="p-4"
        ListEmptyComponent={<Text className="text-center text-gray-400 mt-10">No notifications yet</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => markRead(item.id)}
            className={`bg-white rounded-xl p-4 mb-3 border ${item.read ? 'border-gray-100' : 'border-blue-200 bg-blue-50'}`}
          >
            <View className="flex-row items-start">
              <Text className="text-2xl mr-3">{typeIcon[item.type] || '🔔'}</Text>
              <View className="flex-1">
                <View className="flex-row justify-between items-center">
                  <Text className={`text-sm ${item.read ? 'text-gray-700' : 'text-gray-900 font-bold'}`}>{item.title}</Text>
                  {!item.read && <View className="w-2 h-2 rounded-full bg-blue-500" />}
                </View>
                <Text className="text-sm text-gray-500 mt-1">{item.body}</Text>
                <Text className="text-xs text-gray-400 mt-2">{new Date(item.createdAt).toLocaleString()}</Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}
