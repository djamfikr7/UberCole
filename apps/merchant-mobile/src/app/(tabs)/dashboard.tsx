/**
 * (tabs)/dashboard.tsx — Merchant Dashboard.
 *
 * - Onboarding card when the account has no Merchant row (POST /merchants).
 * - Stats row: today's orders, today's revenue (DZD), pending count.
 * - Order inbox: status filter chips (ALL/CREATED/CONFIRMED/DELIVERED/CANCELLED)
 *   with itemized lines, totals, pickup window and COD note (5s polling).
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface MerchantOrder {
  id: string;
  status: string;
  items: Array<{ itemId: string; name: string; qty: number; price: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  pickupWindow?: { start?: string; end?: string } | null;
  deliveryId?: string | null;
  createdAt: string;
}

interface Merchant {
  id: string;
  name: string;
  kind: string;
  status: string;
}

const STATUSES = ['ALL', 'CREATED', 'CONFIRMED', 'READY', 'DELIVERED', 'CANCELLED'];
const STATUS_COLORS: Record<string, string> = {
  CREATED: '#F59E0B',
  CONFIRMED: '#0EA5E9',
  READY: '#8B5CF6',
  DELIVERED: '#10B981',
  CANCELLED: '#EF4444',
};

export default function MerchantDashboard() {
  const { t, formatCurrency, formatDate, formatTime } = useI18n();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [onboarding, setOnboarding] = useState<{ name: string; kind: 'RESTAURANT' | 'GROCERY' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [fulfilId, setFulfilId] = useState<string | null>(null);

  // ── Merchant profile (404 → show onboarding) ──────────────────────
  const merchantQuery = useQuery({
    queryKey: ['merchant', 'profile'],
    queryFn: async () => {
      const res = await apiRequest<{ merchant: Merchant }>('/merchants/me');
      return res.ok ? res.data.merchant : null;
    },
    refetchInterval: 15000,
  });

  // ── Stats ─────────────────────────────────────────────────────────
  const statsQuery = useQuery({
    queryKey: ['merchant', 'stats'],
    queryFn: async () => {
      const res = await apiRequest<{ stats: { todayOrders: number; todayRevenue: number; todayNet?: number; pending: number; open: number } }>('/merchants/me/stats');
      return res.ok ? res.data.stats : null;
    },
    enabled: merchantQuery.data !== null,
    refetchInterval: 10000,
  });

  // ── Order inbox ───────────────────────────────────────────────────
  const ordersQuery = useQuery({
    queryKey: ['merchant', 'orders', statusFilter],
    queryFn: async () => {
      const q = statusFilter === 'ALL' ? '' : `?status=${statusFilter}`;
      const res = await apiRequest<{ orders: MerchantOrder[] }>(`/merchants/me/orders${q}`);
      return res.ok ? res.data.orders : [];
    },
    enabled: merchantQuery.data !== null,
    refetchInterval: 5000,
  });

  const registerMerchant = async () => {
    if (!onboarding?.name.trim()) return;
    setSaving(true);
    setError(null);
    const res = await apiRequest('/merchants', {
      method: 'POST',
      body: { name: onboarding.name.trim(), kind: onboarding.kind },
    });
    setSaving(false);
    if (res.ok) {
      setOnboarding(null);
      await merchantQuery.refetch();
    } else {
      setError(res.error ?? 'Registration failed');
    }
  };

  // ── Fulfillment: accept (CREATED→CONFIRMED) / ready (CONFIRMED→READY) ──
  const fulfilOrder = async (orderId: string, action: 'accept' | 'ready') => {
    setFulfilId(orderId);
    setError(null);
    try {
      const res = await apiRequest(`/merchants/me/orders/${orderId}/${action}`, { method: 'POST' });
      if (res.ok) void ordersQuery.refetch();
      else setError(res.error ?? `${action} failed`);
    } finally {
      setFulfilId(null);
    }
  };

  // ── Onboarding (no merchant account yet) ──────────────────────────
  if (merchantQuery.data === null && !merchantQuery.isLoading) {
    return (
      <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56 }}>
        <Text className="text-heading2 text-text-primary mb-md">{t('merchant.register')}</Text>
        <View className="bg-surface-card rounded-xl border border-border p-lg">
          <Text className="text-bodySmall text-text-secondary mb-md">
            {t('merchant.register')} — {t('common.dzd')}
          </Text>
          <TextInput
            className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-sm"
            placeholder="Nom du commerce / اسم المتجر / Store name"
            placeholderTextColor="#94A3B8"
            value={onboarding?.name ?? ''}
            onChangeText={(v) => setOnboarding((o) => ({ ...(o ?? { kind: 'RESTAURANT' }), name: v }))}
          />
          <View className="flex-row gap-sm mb-md">
            {(['RESTAURANT', 'GROCERY'] as const).map((kind) => (
              <TouchableOpacity
                key={kind}
                className={`flex-1 rounded-lg py-sm items-center border ${onboarding?.kind === kind ? 'bg-brand-primary border-brand-primary' : 'bg-surface-input border-border'}`}
                onPress={() => setOnboarding((o) => ({ ...(o ?? { name: '' }), kind }))}
              >
                <Text className={`text-button ${onboarding?.kind === kind ? 'text-text-inverse' : 'text-text-primary'}`}>
                  {t(`merchant.kind.${kind}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {error !== null && <Text className="text-bodySmall text-brand-danger mb-sm">{error}</Text>}
          <TouchableOpacity
            className="bg-brand-primary rounded-lg py-md items-center"
            disabled={saving}
            onPress={() => void registerMerchant()}
          >
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('merchant.register')}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  const merchant = merchantQuery.data;

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={ordersQuery.isFetching} onRefresh={() => void ordersQuery.refetch()} tintColor="#0EA5E9" />}
    >
      {/* Store header */}
      <View className="flex-row items-center mb-md">
        <View className="w-12 h-12 rounded-full bg-brand-primary items-center justify-center mr-md">
          <Ionicons name="storefront" size={22} color="#FFFFFF" />
        </View>
        <View className="flex-1">
          <Text className="text-heading2 text-text-primary">{merchant?.name ?? '...'}</Text>
          <Text className="text-caption text-text-tertiary">{t(`merchant.kind.${merchant?.kind ?? 'RESTAURANT'}`)}</Text>
        </View>
      </View>

      {/* Stats — labels say what the backend actually counts (audit C9):
          orders since midnight, net-of-commission take-home, open-order count */}
      <View className="flex-row gap-md mb-lg">
        <View className="flex-1 bg-surface-card rounded-xl border border-border p-md">
          <Text className="text-heading2 text-text-primary">{statsQuery.data?.todayOrders ?? '—'}</Text>
          <Text className="text-caption text-text-tertiary mt-xs">Orders today</Text>
        </View>
        <View className="flex-1 bg-surface-card rounded-xl border border-border p-md">
          <Text className="text-heading2 text-text-primary">{formatCurrency(statsQuery.data?.todayNet ?? statsQuery.data?.todayRevenue ?? 0)}</Text>
          <Text className="text-caption text-text-tertiary mt-xs">Net earnings</Text>
        </View>
        <View className="flex-1 bg-surface-card rounded-xl border border-border p-md">
          <Text className="text-heading2 text-text-primary">{statsQuery.data?.pending ?? '—'}</Text>
          <Text className="text-caption text-text-tertiary mt-xs">Open orders</Text>
        </View>
      </View>

      {/* Status filter chips */}
      {error !== null && <Text className="text-bodySmall text-brand-danger mb-sm">{error}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-md">
        <View className="flex-row gap-sm">
          {STATUSES.map((s) => (
            <TouchableOpacity
              key={s}
              onPress={() => setStatusFilter(s)}
              className={`rounded-full px-md py-xs border ${statusFilter === s ? 'bg-brand-primary border-brand-primary' : 'bg-surface-card border-border'}`}
            >
              <Text className={`text-caption ${statusFilter === s ? 'text-text-inverse' : 'text-text-primary'}`}>
                {s === 'ALL' ? 'ALL' : t(`order.status.${s}`)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Orders */}
      {ordersQuery.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#0EA5E9" />
      ) : (ordersQuery.data ?? []).length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('notif.empty')}</Text>
      ) : (
        (ordersQuery.data ?? []).map((o) => (
          <View key={o.id} className="bg-surface-card rounded-xl border border-border p-md mb-sm">
            <View className="flex-row items-center justify-between mb-xs">
              <Text className="text-caption text-text-tertiary">
                {formatDate(o.createdAt)} {formatTime(o.createdAt)}
              </Text>
              <Text className="text-caption font-semibold" style={{ color: STATUS_COLORS[o.status] ?? '#64748B' }}>
                {t(`order.status.${o.status}`, o.status)}
              </Text>
            </View>
            {o.items.map((it) => (
              <View key={it.itemId} className="flex-row justify-between">
                <Text className="text-bodySmall text-text-primary">{it.qty}× {it.name}</Text>
                <Text className="text-bodySmall text-text-secondary">{formatCurrency(Number(it.price) * it.qty)}</Text>
              </View>
            ))}
            <View className="flex-row justify-between mt-xs pt-xs border-t border-border">
              <Text className="text-bodySmall text-text-secondary">{t('order.deliveryFee')}</Text>
              <Text className="text-bodySmall text-text-secondary">{formatCurrency(Number(o.deliveryFee))}</Text>
            </View>
            <View className="flex-row justify-between mt-xs">
              <Text className="text-body font-semibold text-text-primary">{t('order.total')}</Text>
              <Text className="text-body font-semibold text-brand-primary">{formatCurrency(Number(o.total))}</Text>
            </View>
            {(o.status === 'CREATED' || o.status === 'CONFIRMED') && (
              <View className="flex-row gap-sm mt-sm">
                {o.status === 'CREATED' && (
                  <TouchableOpacity
                    className="flex-1 rounded-lg bg-brand-primary py-sm items-center"
                    disabled={fulfilId === o.id}
                    onPress={() => void fulfilOrder(o.id, 'accept')}
                  >
                    {fulfilId === o.id ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text className="text-bodySmall font-semibold text-text-inverse">{t('merchant.accept', 'Accept')}</Text>
                    )}
                  </TouchableOpacity>
                )}
                {o.status === 'CONFIRMED' && (
                  <TouchableOpacity
                    className="flex-1 rounded-lg bg-brand-secondary py-sm items-center"
                    disabled={fulfilId === o.id}
                    onPress={() => void fulfilOrder(o.id, 'ready')}
                  >
                    {fulfilId === o.id ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text className="text-bodySmall font-semibold text-text-inverse">{t('merchant.markReady', 'Mark ready')}</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            )}
            {(o.status === 'CREATED' || o.status === 'CONFIRMED') && (
              <TouchableOpacity
                className="mt-sm rounded-lg border border-border py-sm items-center"
                disabled={cancellingId === o.id}
                onPress={() => {
                  Alert.alert(
                    t('common.confirm'),
                    `#${o.id.slice(-8)} · ${formatCurrency(Number(o.total))}`,
                    [
                      { text: t('common.cancel'), style: 'cancel' },
                      {
                        text: t('common.confirm'),
                        style: 'destructive',
                        onPress: () => {
                          void (async () => {
                            setCancellingId(o.id);
                            setError(null);
                            try {
                              const res = await apiRequest(`/merchants/me/orders/${o.id}/cancel`, { method: 'POST' });
                              if (res.ok) void ordersQuery.refetch();
                              else setError(res.error ?? 'Cancel failed');
                            } finally {
                              setCancellingId(null);
                            }
                          })();
                        },
                      },
                    ],
                  );
                }}
              >
                {cancellingId === o.id ? (
                  <ActivityIndicator color="#EF4444" />
                ) : (
                  <Text className="text-bodySmall text-brand-danger">{t('common.cancel')}</Text>
                )}
              </TouchableOpacity>
            )}
            {o.pickupWindow && (
              <Text className="text-caption text-text-tertiary mt-xs">
                {t('order.pickupWindow')}: {formatTime(o.pickupWindow.start ?? '')}
              </Text>
            )}
            <Text className="text-caption text-text-tertiary mt-xs">{o.id.slice(-8)} · {t('payment.cash')}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}
