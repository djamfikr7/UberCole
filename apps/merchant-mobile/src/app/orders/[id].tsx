/**
 * orders/[id].tsx — Merchant order detail.
 *
 * Opened from the order inbox. Shows the itemized order, totals, status
 * timeline, the linked courier delivery (dropoff address + courier status)
 * and only the transitions the backend allows:
 *   accept  CREATED   → CONFIRMED
 *   ready   CONFIRMED → READY
 *   cancel  CREATED | CONFIRMED → CANCELLED (blocked once picked up)
 *
 * APIs (apps/backend/src/routes/food.routes.ts + delivery.routes.ts):
 *  - GET  /merchants/me/orders        (no single-order endpoint: resolved here)
 *  - POST /merchants/me/orders/:id/accept|ready|cancel
 *  - GET  /deliveries/:id           (the merchant is the delivery sender)
 */

import { useState } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import {
  fetchDelivery,
  fetchMerchantOrder,
  isMerchantCancelable,
  orderShortId,
  runOrderAction,
  type MerchantOrderAction,
} from '../../lib/merchant-api';
import {
  ErrorState,
  IconButton,
  InfoNote,
  LoadingState,
  PrimaryButton,
  ScreenHeader,
  StatusPill,
  useAuroraColors,
} from '../../components/ui';

/** Order lifecycle used by the timeline (CANCELLED is handled separately). */
const TIMELINE_STEPS = [
  {
    status: 'CREATED',
    icon: 'receipt-outline',
    hintKey: 'merchant.timeline.placed',
    hint: 'Order placed by the customer',
  },
  {
    status: 'CONFIRMED',
    icon: 'checkmark-circle-outline',
    hintKey: 'merchant.timeline.confirmed',
    hint: 'Accepted by the store',
  },
  {
    status: 'READY',
    icon: 'bag-check-outline',
    hintKey: 'merchant.timeline.ready',
    hint: 'Packed and waiting for the courier',
  },
  {
    status: 'DELIVERED',
    icon: 'checkmark-done-outline',
    hintKey: 'merchant.timeline.delivered',
    hint: 'Handed to the customer',
  },
] as const;

const DELIVERY_LABELS: Record<string, string> = {
  REQUESTED: 'Waiting for a courier',
  ASSIGNED: 'Courier assigned',
  PICKED_UP: 'Picked up by the courier',
  DELIVERED: 'Delivered to the customer',
  CANCELLED: 'Delivery cancelled',
};

function AmountRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between py-xs">
      <Text
        className={
          strong ? 'text-body font-semibold text-text-primary' : 'text-bodySmall text-text-secondary'
        }
      >
        {label}
      </Text>
      <Text
        className={
          strong ? 'text-body font-semibold text-brand-primary' : 'text-bodySmall text-text-secondary'
        }
      >
        {value}
      </Text>
    </View>
  );
}

export default function MerchantOrderDetail() {
  const router = useRouter();
  const { t, formatCurrency, formatDate, formatTime } = useI18n();
  const colors = useAuroraColors();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = typeof params.id === 'string' ? params.id : undefined;
  const [pendingAction, setPendingAction] = useState<MerchantOrderAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const orderQuery = useQuery({
    queryKey: ['merchant', 'order', orderId ?? 'missing'],
    queryFn: () => fetchMerchantOrder(orderId ?? ''),
    enabled: orderId !== undefined,
    refetchInterval: 15_000,
  });

  const deliveryId = orderQuery.data?.deliveryId ?? undefined;
  const deliveryQuery = useQuery({
    queryKey: ['delivery', deliveryId ?? 'none'],
    queryFn: () => fetchDelivery(deliveryId ?? ''),
    enabled: deliveryId !== undefined,
    refetchInterval: 15_000,
    retry: 1,
  });

  const refreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await orderQuery.refetch();
      if (deliveryId !== undefined) await deliveryQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const runAction = async (action: MerchantOrderAction) => {
    const order = orderQuery.data;
    if (!order) return;
    setPendingAction(action);
    setActionError(null);
    try {
      await runOrderAction(order.id, action);
      await Promise.all([orderQuery.refetch(), deliveryQuery.refetch()]);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('common.error'));
    } finally {
      setPendingAction(null);
    }
  };

  const confirmCancel = () => {
    const order = orderQuery.data;
    if (!order) return;
    Alert.alert(
      t('merchant.cancel.title', 'Cancel this order?'),
      t(
        'merchant.cancel.body',
        'The linked courier delivery is cancelled too if it has not been picked up yet.',
      ),
      [
        { text: t('common.back'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: () => void runAction('cancel'),
        },
      ],
    );
  };

  const header = (
    <ScreenHeader
      title={orderQuery.data ? orderShortId(orderQuery.data.id) : t('merchant.orders')}
      subtitle={
        orderQuery.data
          ? `${formatDate(orderQuery.data.createdAt)} · ${formatTime(orderQuery.data.createdAt)}`
          : undefined
      }
      onBack={() => router.back()}
      right={
        <IconButton
          icon="refresh"
          label={t('common.refresh')}
          onPress={() => void refreshAll()}
        />
      }
    />
  );

  const padded = { paddingHorizontal: 16, paddingTop: 56 } as const;

  if (!orderId) {
    return (
      <View className="flex-1 bg-surface-background" style={padded}>
        {header}
        <ErrorState
          message={t('merchant.order.notFound', 'Order not found')}
          onRetry={() => router.back()}
          retryLabel={t('common.back')}
        />
      </View>
    );
  }

  if (orderQuery.isLoading) {
    return (
      <View className="flex-1 bg-surface-background" style={padded}>
        {header}
        <LoadingState />
      </View>
    );
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <View className="flex-1 bg-surface-background" style={padded}>
        {header}
        <ErrorState
          message={
            orderQuery.error instanceof Error
              ? orderQuery.error.message
              : t('merchant.order.notFound', 'Order not found')
          }
          onRetry={() => void orderQuery.refetch()}
        />
      </View>
    );
  }

  const order = orderQuery.data;
  const delivery = deliveryQuery.data;
  const currentIndex = TIMELINE_STEPS.findIndex((step) => step.status === order.status);
  const cancelled = order.status === 'CANCELLED';
  const canAccept = order.status === 'CREATED';
  const canReady = order.status === 'CONFIRMED';
  const canCancel = isMerchantCancelable(order.status);
  const busy = pendingAction !== null;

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
      {header}

      {/* Status + total */}
      <View className="mb-md rounded-xl border border-border bg-surface-card p-lg">
        <View className="flex-row items-center justify-between">
          <StatusPill status={order.status} />
          <Text className="text-heading3 text-brand-primary">
            {formatCurrency(Number(order.total))}
          </Text>
        </View>
        <Text className="mt-sm text-caption text-text-tertiary">
          {t('merchant.order', 'Order')} {orderShortId(order.id)}
        </Text>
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

      {/* Status timeline */}
      <View className="mb-md rounded-xl border border-border bg-surface-card p-md">
        <Text className="mb-md text-overline uppercase text-text-tertiary">
          {t('merchant.timeline', 'Order timeline')}
        </Text>
        {cancelled ? (
          <View className="flex-row items-center">
            <Ionicons name="close-circle" size={20} color={colors.danger} />
            <Text className="ml-sm text-body text-brand-danger">
              {t('order.status.CANCELLED')}
            </Text>
          </View>
        ) : (
          TIMELINE_STEPS.map((step, index) => {
            const reached = currentIndex >= 0 && index <= currentIndex;
            const isCurrent = index === currentIndex;
            const isLast = index === TIMELINE_STEPS.length - 1;
            return (
              <View key={step.status} className="flex-row">
                <View className="mr-md items-center" style={{ width: 32 }}>
                  <View
                    className={`h-8 w-8 items-center justify-center rounded-full border ${
                      reached
                        ? 'border-brand-primary bg-brand-primary'
                        : 'border-border bg-surface-input'
                    }`}
                  >
                    <Ionicons
                      name={reached ? 'checkmark' : step.icon}
                      size={16}
                      color={reached ? '#ffffff' : colors.muted}
                    />
                  </View>
                  {!isLast && (
                    <View
                      className={`my-xs w-0.5 flex-1 ${
                        index < currentIndex ? 'bg-brand-primary' : 'bg-border'
                      }`}
                      style={{ minHeight: 20 }}
                    />
                  )}
                </View>
                <View className={`flex-1 ${isLast ? '' : 'pb-md'}`}>
                  <Text
                    className={`text-body ${
                      isCurrent
                        ? 'font-semibold text-text-primary'
                        : reached
                          ? 'text-text-primary'
                          : 'text-text-tertiary'
                    }`}
                  >
                    {t(`order.status.${step.status}`, step.status)}
                  </Text>
                  <Text className="mt-xs text-caption text-text-tertiary">
                    {t(step.hintKey, step.hint)}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Items */}
      <View className="mb-md rounded-xl border border-border bg-surface-card p-md">
        <Text className="mb-sm text-overline uppercase text-text-tertiary">
          {t('merchant.items', 'Items')}
        </Text>
        {order.items.map((item, index) => (
          <View key={`${item.itemId}-${index}`} className="flex-row justify-between py-xs">
            <Text className="flex-1 pr-sm text-bodySmall text-text-primary">
              {item.qty}× {item.name}
            </Text>
            <Text className="text-bodySmall text-text-secondary">
              {formatCurrency(Number(item.price) * item.qty)}
            </Text>
          </View>
        ))}
      </View>

      {/* Amounts */}
      <View className="mb-md rounded-xl border border-border bg-surface-card p-md">
        <AmountRow label={t('merchant.subtotal', 'Subtotal')} value={formatCurrency(Number(order.subtotal))} />
        <AmountRow label={t('order.deliveryFee')} value={formatCurrency(Number(order.deliveryFee))} />
        <View className="my-xs h-px bg-border" />
        <AmountRow label={t('order.total')} value={formatCurrency(Number(order.total))} strong />
      </View>

      {/* Customer + delivery */}
      <View className="mb-md rounded-xl border border-border bg-surface-card p-md">
        <Text className="mb-sm text-overline uppercase text-text-tertiary">
          {t('merchant.customer', 'Customer & delivery')}
        </Text>

        <InfoLine
          icon="person-circle-outline"
          title={t('merchant.customer', 'Customer')}
          value={`${t('merchant.customerRef', 'Reference')} ${order.userId.slice(-6).toUpperCase()}`}
        />
        <InfoLine
          icon="location-outline"
          title={t('merchant.dropoff', 'Dropoff address')}
          value={
            delivery?.dropoffAddress ??
            t('merchant.dropoffUnknown', 'Shared through the linked courier delivery')
          }
        />
        {order.pickupWindow?.start ? (
          <InfoLine
            icon="time-outline"
            title={t('order.pickupWindow')}
            value={`${formatTime(order.pickupWindow.start)}${
              order.pickupWindow.end ? ` – ${formatTime(order.pickupWindow.end)}` : ''
            }`}
          />
        ) : null}
        <InfoLine
          icon="cash-outline"
          title={t('wallet.payment', 'Payment')}
          value={`${t('payment.cash', 'Cash on delivery')} · COD`}
        />

        {delivery ? (
          <View className="mt-md flex-row items-center border-t border-border pt-sm">
            <Ionicons name="bicycle-outline" size={16} color={colors.info} />
            <Text className="ml-sm text-bodySmall text-text-secondary">
              {t(
                `delivery.status.${delivery.status}`,
                DELIVERY_LABELS[delivery.status] ?? delivery.status,
              )}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Allowed actions */}
      {canAccept || canReady || canCancel ? (
        <View className="mt-sm">
          {canAccept && (
            <PrimaryButton
              label={t('merchant.acceptOrder', 'Accept order')}
              loading={pendingAction === 'accept'}
              disabled={busy}
              onPress={() => void runAction('accept')}
              accessibilityHint={t(
                'merchant.acceptHint',
                'Confirms the order so you can start preparing it',
              )}
            />
          )}
          {canReady && (
            <PrimaryButton
              label={t('merchant.markReady', 'Mark as ready')}
              variant="secondary"
              loading={pendingAction === 'ready'}
              disabled={busy}
              onPress={() => void runAction('ready')}
              accessibilityHint={t(
                'merchant.readyHint',
                'Tells the courier the order is packed and can be picked up',
              )}
            />
          )}
          {canCancel && (
            <View className="mt-sm">
              <PrimaryButton
                label={t('merchant.cancelOrder', 'Cancel order')}
                variant="dangerGhost"
                loading={pendingAction === 'cancel'}
                disabled={busy}
                onPress={confirmCancel}
              />
            </View>
          )}
        </View>
      ) : (
        <InfoNote
          text={
            order.status === 'READY'
              ? t('merchant.waitingCourier', 'Waiting for the courier to pick up the order.')
              : t('merchant.orderClosed', 'This order is closed. No further action is needed.')
          }
        />
      )}
    </ScrollView>
  );
}

function InfoLine({
  icon,
  title,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  value: string;
}) {
  const colors = useAuroraColors();
  return (
    <View className="mt-sm flex-row items-start">
      <Ionicons name={icon} size={18} color={colors.muted} />
      <View className="ml-sm flex-1">
        <Text className="text-bodySmall text-text-primary">{title}</Text>
        <Text className="text-caption text-text-tertiary">{value}</Text>
      </View>
    </View>
  );
}
