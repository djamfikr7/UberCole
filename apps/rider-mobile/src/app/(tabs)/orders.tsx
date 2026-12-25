/**
 * (tabs)/orders.tsx — Unified Orders hub (super-app activity feed, P-M05).
 *
 * One place for every vertical's activity: merchant orders (food/grocery)
 * from GET /merchants/orders/me with status chips, plus a shortcut to the
 * ride history tab. Localized AR/EN/FR.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface Order {
  id: string;
  status: string;
  total: number;
  createdAt: string;
  pickupWindow?: { start?: string } | null;
  merchant?: { id: string; name: string; kind?: string } | null;
}

const STATUSES = ['ALL', 'CREATED', 'CONFIRMED', 'READY', 'DELIVERED', 'CANCELLED'];
const STATUS_COLORS: Record<string, string> = {
  CREATED: '#FFB020',
  CONFIRMED: '#FB2576',
  READY: '#770653',
  DELIVERED: '#0E9F7B',
  CANCELLED: '#FF5A6E',
};

export default function OrdersScreen() {
  const router = useRouter();
  const { t, formatCurrency, formatDate, formatTime } = useI18n();
  const [statusFilter, setStatusFilter] = useState('ALL');

  const ordersQuery = useQuery({
    queryKey: ['orders', 'me', statusFilter],
    queryFn: async () => {
      const q = statusFilter === 'ALL' ? '' : `?status=${statusFilter}`;
      const res = await apiRequest<{ orders: Order[] }>(`/merchants/orders/me${q}`);
      return res.ok ? res.data.orders ?? [] : [];
    },
    refetchInterval: 10000,
  });

  const orders = ordersQuery.data ?? [];

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={ordersQuery.isFetching} onRefresh={() => void ordersQuery.refetch()} tintColor="#FB2576" />}
    >
      <Text className="text-heading2 text-text-primary mb-md">{t('nav.orders')}</Text>

      {/* Status chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-md">
        <View className="flex-row gap-sm">
          {STATUSES.map((s) => (
            <TouchableOpacity
              key={s}
              onPress={() => setStatusFilter(s)}
              className={`rounded-full px-md py-xs border ${statusFilter === s ? 'bg-brand-primary border-brand-primary' : 'bg-surface-card border-border'}`}
            >
              <Text className={`text-caption ${statusFilter === s ? 'text-text-inverse' : 'text-text-primary'}`}>
                {s === 'ALL' ? t('orders.all') : t(`order.status.${s}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Ride history shortcut */}
      <TouchableOpacity
        className="bg-surface-card rounded-xl border border-border p-md mb-md flex-row items-center"
        onPress={() => router.push('/(tabs)/trip-history')}
      >
        <View className="w-9 h-9 rounded-full bg-brand-primary/10 items-center justify-center mr-md">
          <Ionicons name="car" size={18} color="#FB2576" />
        </View>
        <Text className="flex-1 text-body text-text-primary">{t('nav.trips')}</Text>
        <Ionicons name="chevron-forward" size={16} color="#8C8294" />
      </TouchableOpacity>

      {/* Orders feed */}
      {ordersQuery.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#FB2576" />
      ) : orders.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('notif.empty')}</Text>
      ) : (
        orders.map((o: Order) => (
          <TouchableOpacity
            key={o.id}
            className="bg-surface-card rounded-xl border border-border p-md mb-sm"
            onPress={() => router.push(o.merchant?.kind === 'GROCERY' ? '/(tabs)/grocery' : '/(tabs)/food')}
          >
            <View className="flex-row items-center justify-between mb-xs">
              <View className="flex-row items-center flex-1">
                <View className="w-8 h-8 rounded-full bg-brand-secondary/15 items-center justify-center mr-sm">
                  <Ionicons name={o.merchant?.kind === 'GROCERY' ? 'basket' : 'restaurant'} size={14} color="#0E9F7B" />
                </View>
                <Text className="text-body text-text-primary flex-1" numberOfLines={1}>
                  {o.merchant?.name ?? t('food.title')}
                </Text>
              </View>
              <Text className="text-caption font-semibold" style={{ color: STATUS_COLORS[o.status] ?? '#64748B' }}>
                {t(`order.status.${o.status}`, o.status)}
              </Text>
            </View>
            <View className="flex-row justify-between items-center mt-xs">
              <Text className="text-caption text-text-tertiary">
                {formatDate(o.createdAt)} {formatTime(o.createdAt)}
              </Text>
              <Text className="text-bodySmall font-semibold text-brand-primary">{formatCurrency(Number(o.total))}</Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
