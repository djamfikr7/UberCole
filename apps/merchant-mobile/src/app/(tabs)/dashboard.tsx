/**
 * (tabs)/dashboard.tsx — Merchant Dashboard.
 *
 * - Onboarding card when the account has no Merchant row (POST /merchants).
 * - Stats row: today's orders, net take-home (DZD), open orders.
 * - Order inbox: status filter chips with itemized lines, totals, pickup
 *   window and COD note (5s polling). Tapping an order opens its detail screen
 *   where the full timeline lives; accept/ready/cancel stay one tap away here.
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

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
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import {
  fetchMerchantMe,
  fetchMerchantOrders,
  fetchMerchantStats,
  orderShortId,
  runOrderAction,
  type MerchantOrder,
  type MerchantOrderAction,
} from '../../lib/merchant-api';
import {
  EmptyState,
  ErrorState,
  InfoNote,
  LoadingState,
  StatusPill,
  useAuroraColors,
} from '../../components/ui';

const STATUSES = ['ALL', 'CREATED', 'CONFIRMED', 'READY', 'DELIVERED', 'CANCELLED'];

export default function MerchantDashboard() {
  const router = useRouter();
  const { t, formatCurrency, formatDate, formatTime } = useI18n();
  const colors = useAuroraColors();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [onboarding, setOnboarding] = useState<{
    name: string;
    kind: 'RESTAURANT' | 'GROCERY';
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // ── Merchant profile (404 → onboarding) ───────────────────────────────
  const merchantQuery = useQuery({
    queryKey: ['merchant', 'store'],
    queryFn: fetchMerchantMe,
    refetchInterval: 15_000,
  });

  // ── Stats ─────────────────────────────────────────────────────────────
  const statsQuery = useQuery({
    queryKey: ['merchant', 'stats'],
    queryFn: fetchMerchantStats,
    enabled: merchantQuery.data != null,
    refetchInterval: 10_000,
  });

  // ── Order inbox ───────────────────────────────────────────────────────
  const ordersQuery = useQuery({
    queryKey: ['merchant', 'orders', statusFilter],
    queryFn: () => fetchMerchantOrders(statusFilter),
    enabled: merchantQuery.data != null,
    refetchInterval: 5_000,
  });

  const refreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        merchantQuery.refetch(),
        statsQuery.refetch(),
        ordersQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const registerMerchant = async () => {
    const name = onboarding?.name.trim() ?? '';
    if (!name) {
      setFormError(t('merchant.nameRequired', 'Enter your store name.'));
      return;
    }
    setSaving(true);
    setFormError(null);
    const res = await apiRequest('/merchants', {
      method: 'POST',
      body: { name, kind: onboarding?.kind ?? 'RESTAURANT' },
    });
    setSaving(false);
    if (res.ok) {
      setOnboarding(null);
      await merchantQuery.refetch();
    } else {
      setFormError(res.error ?? 'Registration failed');
    }
  };

  // ── Fulfillment: accept (CREATED→CONFIRMED) / ready (CONFIRMED→READY) ──
  const runAction = async (orderId: string, action: MerchantOrderAction) => {
    setBusyOrderId(orderId);
    setActionError(null);
    try {
      await runOrderAction(orderId, action);
      await Promise.all([ordersQuery.refetch(), statsQuery.refetch()]);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('common.error'));
    } finally {
      setBusyOrderId(null);
    }
  };

  const confirmCancel = (order: MerchantOrder) => {
    Alert.alert(
      t('merchant.cancel.title', 'Cancel this order?'),
      `${orderShortId(order.id)} · ${formatCurrency(Number(order.total))}`,
      [
        { text: t('common.back'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: () => void runAction(order.id, 'cancel'),
        },
      ],
    );
  };

  // ── Loading / error / onboarding gates ─────────────────────────────────
  const padded = { paddingHorizontal: 16, paddingTop: 56 } as const;

  if (merchantQuery.isLoading) {
    return (
      <View className="flex-1 bg-surface-background" style={padded}>
        <Text accessibilityRole="header" className="mb-md text-heading2 text-text-primary">
          {t('merchant.orders')}
        </Text>
        <LoadingState />
      </View>
    );
  }

  if (merchantQuery.isError) {
    return (
      <View className="flex-1 bg-surface-background" style={padded}>
        <Text accessibilityRole="header" className="mb-md text-heading2 text-text-primary">
          {t('merchant.orders')}
        </Text>
        <ErrorState
          message={
            merchantQuery.error instanceof Error ? merchantQuery.error.message : t('common.error')
          }
          onRetry={() => void merchantQuery.refetch()}
        />
      </View>
    );
  }

  const merchant = merchantQuery.data;

  // ── Onboarding (no merchant account yet) ──────────────────────────────
  if (!merchant) {
    return (
      <ScrollView
        className="flex-1 bg-surface-background"
        contentContainerStyle={{ padding: 16, paddingTop: 56 }}
      >
        <Text accessibilityRole="header" className="mb-md text-heading2 text-text-primary">
          {t('merchant.register')}
        </Text>
        <View className="rounded-xl border border-border bg-surface-card p-lg">
          <Text className="mb-md text-bodySmall text-text-secondary">
            {t('merchant.registerHint', 'Create your store to start receiving orders.')}
          </Text>
          <TextInput
            className="mb-sm rounded-lg bg-surface-input px-md py-md text-body text-text-primary"
            placeholder="Nom du commerce / اسم المتجر / Store name"
            placeholderTextColor="#8a7c95"
            accessibilityLabel={t('merchant.storeName', 'Store name')}
            value={onboarding?.name ?? ''}
            onChangeText={(value) =>
              setOnboarding((current) => ({ ...(current ?? { kind: 'RESTAURANT' }), name: value }))
            }
          />
          <View className="mb-md flex-row gap-sm">
            {(['RESTAURANT', 'GROCERY'] as const).map((kind) => (
              <TouchableOpacity
                key={kind}
                className={`flex-1 items-center rounded-lg border py-sm ${
                  onboarding?.kind === kind
                    ? 'border-brand-primary bg-brand-primary'
                    : 'border-border bg-surface-input'
                }`}
                accessibilityRole="button"
                accessibilityState={{ selected: onboarding?.kind === kind }}
                onPress={() => setOnboarding((current) => ({ ...(current ?? { name: '' }), kind }))}
              >
                <Text
                  className={`text-button ${
                    onboarding?.kind === kind ? 'text-brand-ink' : 'text-text-primary'
                  }`}
                >
                  {t(`merchant.kind.${kind}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {formError !== null && (
            <Text className="mb-sm text-bodySmall text-brand-danger">{formError}</Text>
          )}
          <TouchableOpacity
            className="items-center rounded-lg bg-brand-primary py-md"
            style={{ minHeight: 44, justifyContent: 'center' }}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel={t('merchant.register')}
            accessibilityState={{ disabled: saving, busy: saving }}
            onPress={() => void registerMerchant()}
          >
            {saving ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text className="text-button text-brand-ink">{t('merchant.register')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  const orders = ordersQuery.data ?? [];

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refreshAll()}
          tintColor={colors.signal}
        />
      }
    >
      {/* Store header → profile */}
      <TouchableOpacity
        className="mb-lg flex-row items-center rounded-xl border border-border bg-surface-card p-md"
        accessibilityRole="button"
        accessibilityLabel={`${t('merchant.storeProfile', 'Store profile')}: ${merchant.name}`}
        onPress={() => router.push('/store-profile')}
        activeOpacity={0.85}
      >
        <View className="mr-md h-12 w-12 items-center justify-center rounded-2xl bg-brand-primary">
          <Ionicons name="storefront" size={22} color="#190610" />
        </View>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{merchant.name}</Text>
          <Text className="text-caption text-text-tertiary">
            {t(`merchant.kind.${merchant.kind}`, merchant.kind)}
          </Text>
        </View>
        <StatusPill status={merchant.status} />
        <Ionicons name="chevron-forward" size={18} color={colors.muted} style={{ marginLeft: 8 }} />
      </TouchableOpacity>

      {merchant.status !== 'ACTIVE' && (
        <View className="mb-md">
          <InfoNote
            tone="warning"
            text={t(
              'merchant.statusBanner',
              'Your store is not active. Orders may be limited until an admin activates it.',
            )}
          />
        </View>
      )}

      {/* Stats */}
      <View className="mb-lg flex-row gap-md">
        <View className="flex-1 rounded-xl border border-border bg-surface-card p-md">
          <View className="mb-xs h-8 w-8 items-center justify-center rounded-full bg-brand-primary/15">
            <Ionicons name="receipt-outline" size={16} color={colors.signal} />
          </View>
          <Text className="text-heading2 text-text-primary">
            {statsQuery.data?.todayOrders ?? '—'}
          </Text>
          <Text className="mt-xs text-caption text-text-tertiary">
            {t('merchant.stats.ordersToday', 'Orders today')}
          </Text>
        </View>
        <View className="flex-1 rounded-xl border border-border bg-surface-card p-md">
          <View className="mb-xs h-8 w-8 items-center justify-center rounded-full bg-brand-secondary/15">
            <Ionicons name="cash-outline" size={16} color={colors.success} />
          </View>
          <Text className="text-heading2 text-text-primary">
            {formatCurrency(statsQuery.data?.todayNet ?? statsQuery.data?.todayRevenue ?? 0)}
          </Text>
          <Text className="mt-xs text-caption text-text-tertiary">
            {t('merchant.stats.net', 'Net earnings')}
          </Text>
        </View>
        <View className="flex-1 rounded-xl border border-border bg-surface-card p-md">
          <View className="mb-xs h-8 w-8 items-center justify-center rounded-full bg-brand-accent/15">
            <Ionicons name="time-outline" size={16} color={colors.warning} />
          </View>
          <Text className="text-heading2 text-text-primary">
            {statsQuery.data?.open ?? '—'}
          </Text>
          <Text className="mt-xs text-caption text-text-tertiary">
            {t('merchant.stats.open', 'Open orders')}
          </Text>
        </View>
      </View>

      {actionError !== null && (
        <Text
          className="mb-sm text-bodySmall text-brand-danger"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {actionError}
        </Text>
      )}

      {/* Status filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-md">
        <View className="flex-row gap-sm">
          {STATUSES.map((status) => (
            <TouchableOpacity
              key={status}
              onPress={() => setStatusFilter(status)}
              accessibilityRole="button"
              accessibilityState={{ selected: statusFilter === status }}
              className={`rounded-full border px-md py-xs ${
                statusFilter === status
                  ? 'border-brand-primary bg-brand-primary'
                  : 'border-border bg-surface-card'
              }`}
            >
              <Text
                className={`text-caption font-semibold ${
                  statusFilter === status ? 'text-brand-ink' : 'text-text-primary'
                }`}
              >
                {status === 'ALL' ? t('common.all', 'ALL') : t(`order.status.${status}`, status)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Orders */}
      {ordersQuery.isLoading ? (
        <LoadingState />
      ) : ordersQuery.isError ? (
        <ErrorState
          message={
            ordersQuery.error instanceof Error ? ordersQuery.error.message : t('common.error')
          }
          onRetry={() => void ordersQuery.refetch()}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={t('merchant.noOrders', 'No orders here yet')}
          hint={t(
            'merchant.noOrdersHint',
            'New customer orders appear automatically in this inbox.',
          )}
        />
      ) : (
        orders.map((order) => {
          const busy = busyOrderId === order.id;
          const canAccept = order.status === 'CREATED';
          const canReady = order.status === 'CONFIRMED';
          const canCancel = order.status === 'CREATED' || order.status === 'CONFIRMED';
          return (
            <View
              key={order.id}
              className="mb-sm overflow-hidden rounded-xl border border-border bg-surface-card"
            >
              <TouchableOpacity
                activeOpacity={0.85}
                className="p-md"
                accessibilityRole="button"
                accessibilityLabel={`${t('merchant.order', 'Order')} ${orderShortId(order.id)} · ${t(
                  `order.status.${order.status}`,
                  order.status,
                )}`}
                accessibilityHint={t('merchant.openOrder', 'Open the order detail')}
                onPress={() =>
                  router.push({ pathname: '/orders/[id]', params: { id: order.id } })
                }
              >
                <View className="mb-xs flex-row items-center justify-between">
                  <Text className="text-caption text-text-tertiary">
                    {formatDate(order.createdAt)} {formatTime(order.createdAt)}
                  </Text>
                  <StatusPill status={order.status} />
                </View>

                {order.items.map((item, index) => (
                  <View key={`${item.itemId}-${index}`} className="flex-row justify-between">
                    <Text className="text-bodySmall text-text-primary">
                      {item.qty}× {item.name}
                    </Text>
                    <Text className="text-bodySmall text-text-secondary">
                      {formatCurrency(Number(item.price) * item.qty)}
                    </Text>
                  </View>
                ))}

                <View className="mt-xs flex-row justify-between border-t border-border pt-xs">
                  <Text className="text-bodySmall text-text-secondary">
                    {t('order.deliveryFee')}
                  </Text>
                  <Text className="text-bodySmall text-text-secondary">
                    {formatCurrency(Number(order.deliveryFee))}
                  </Text>
                </View>
                <View className="mt-xs flex-row justify-between">
                  <Text className="text-body font-semibold text-text-primary">
                    {t('order.total')}
                  </Text>
                  <Text className="text-body font-semibold text-brand-primary">
                    {formatCurrency(Number(order.total))}
                  </Text>
                </View>

                {order.pickupWindow?.start ? (
                  <Text className="mt-xs text-caption text-text-tertiary">
                    {t('order.pickupWindow')}: {formatTime(order.pickupWindow.start)}
                  </Text>
                ) : null}

                <View className="mt-xs flex-row items-center justify-between">
                  <Text className="text-caption text-text-tertiary">
                    {orderShortId(order.id)} · {t('payment.cash', 'Cash')} COD
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.muted} />
                </View>
              </TouchableOpacity>

              {(canAccept || canReady || canCancel) && (
                <View className="flex-row gap-sm px-md pb-md">
                  {canAccept && (
                    <TouchableOpacity
                      className="flex-1 items-center justify-center rounded-lg bg-brand-primary py-sm"
                      style={{ minHeight: 44 }}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={t('merchant.acceptOrder', 'Accept order')}
                      accessibilityState={{ disabled: busy, busy }}
                      onPress={() => void runAction(order.id, 'accept')}
                    >
                      {busy ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <Text className="text-bodySmall font-semibold text-brand-ink">
                          {t('merchant.accept', 'Accept')}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                  {canReady && (
                    <TouchableOpacity
                      className="flex-1 items-center justify-center rounded-lg bg-brand-secondary py-sm"
                      style={{ minHeight: 44 }}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={t('merchant.markReady', 'Mark ready')}
                      accessibilityState={{ disabled: busy, busy }}
                      onPress={() => void runAction(order.id, 'ready')}
                    >
                      {busy ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <Text className="text-bodySmall font-semibold text-brand-ink">
                          {t('merchant.markReady', 'Mark ready')}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}
                  {canCancel && (
                    <TouchableOpacity
                      className="items-center justify-center rounded-lg border border-brand-danger px-md py-sm"
                      style={{ minHeight: 44 }}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={t('merchant.cancelOrder', 'Cancel order')}
                      accessibilityState={{ disabled: busy }}
                      onPress={() => confirmCancel(order)}
                    >
                      <Text className="text-bodySmall text-brand-danger">
                        {t('common.cancel')}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
