/**
 * (tabs)/wallet.tsx — Merchant Wallet & Payouts (G1 Settlement Engine).
 *
 * - Balance card (GET /wallet) + settled-orders revenue (GET /merchants/me/settlements).
 * - Payout request form (POST /payouts) — CASH or BANK, amount capped by balance.
 * - Payout history (GET /payouts/me) + recent wallet transactions (GET /wallet/transactions).
 * Localized AR/EN/FR via @ubercole/shared i18n, Aurora design tokens.
 */

import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { useAuroraColors } from '../../components/ui';

interface Wallet {
  balance: string | number;
}

interface SettledOrder {
  id: string;
  status: string;
  subtotal: number;
  deliveryFee: number;
  createdAt: string;
}

interface Payout {
  id: string;
  amount: string | number;
  method: 'CASH' | 'BANK';
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  reference?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
}

interface WalletTx {
  id: string;
  type: string;
  amount: string | number;
  balanceAfter: string | number;
  description: string;
  createdAt: string;
}

const TX_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  MERCHANT_EARNING: 'cash-outline',
  WITHDRAWAL: 'arrow-down-circle-outline',
  COURIER_EARNING: 'bicycle-outline',
  COD_EARNING: 'cash-outline',
};

export default function MerchantWallet() {
  const { t, formatCurrency, formatDate } = useI18n();
  const colors = useAuroraColors();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'BANK'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const walletQ = useQuery({
    queryKey: ['merchant-wallet'],
    queryFn: async () => {
      const res = await apiRequest<{ wallet: Wallet }>('/wallet');
      if (!res.ok) throw new Error(res.error ?? 'Could not load the wallet');
      return res.data.wallet;
    },
  });
  const settlementsQ = useQuery({
    queryKey: ['merchant-settlements'],
    queryFn: async () => {
      const res = await apiRequest<{
        orders: SettledOrder[];
        totals: { subtotal: number; deliveryFees: number; merchantPayoutNet?: number };
      }>('/merchants/me/settlements');
      if (!res.ok) throw new Error(res.error ?? 'Could not load settlements');
      return res.data;
    },
    refetchInterval: 15_000,
  });
  const payoutsQ = useQuery({
    queryKey: ['merchant-payouts'],
    queryFn: async () => {
      const res = await apiRequest<{ payouts: Payout[] }>('/payouts/me');
      if (!res.ok) throw new Error(res.error ?? 'Could not load payouts');
      return res.data.payouts;
    },
    refetchInterval: 15_000,
  });
  const txsQ = useQuery({
    queryKey: ['merchant-wallet-txs'],
    queryFn: async () => {
      const res = await apiRequest<{ transactions: WalletTx[] }>(
        '/wallet/transactions?page=1&limit=10',
      );
      if (!res.ok) throw new Error(res.error ?? 'Could not load transactions');
      return res.data.transactions;
    },
  });

  const balance = Number(walletQ.data?.balance ?? 0);
  const totals = settlementsQ.data?.totals ?? { subtotal: 0, deliveryFees: 0 };
  // Merchant's realized revenue is the net-of-commission payout. Delivery fees
  // are passed through to the courier and do NOT belong to the merchant.
  // Falls back to gross subtotal when the backend field is absent (old API).
  const revenue = totals.merchantPayoutNet ?? totals.subtotal;
  const loading = walletQ.isLoading || settlementsQ.isLoading || payoutsQ.isLoading;
  const hasError = walletQ.isError || settlementsQ.isError || payoutsQ.isError || txsQ.isError;

  const refreshAll = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        walletQ.refetch(),
        settlementsQ.refetch(),
        payoutsQ.refetch(),
        txsQ.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const payoutColor = (status: Payout['status']): string =>
    status === 'CONFIRMED' ? colors.success : status === 'REJECTED' ? colors.danger : colors.warning;

  const requestPayout = async () => {
    setMessage(null);
    const value = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(value) || value <= 0) {
      setMessage({ ok: false, text: t('wallet.error.amount') });
      return;
    }
    if (value > balance) {
      setMessage({ ok: false, text: t('wallet.error.insufficient') });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ payout: Payout }>('/payouts', {
        method: 'POST',
        body: { amount: value, method },
      });
      if (!res.ok) {
        setMessage({
          ok: false,
          text: res.status === 422 ? t('wallet.error.insufficient') : res.error || 'Error',
        });
        return;
      }
      setAmount('');
      setMessage({ ok: true, text: t('wallet.requested') });
      void payoutsQ.refetch();
      void walletQ.refetch();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color={colors.signal} />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refreshAll()}
          tintColor={colors.signal}
        />
      }
    >
      {/* Balance card */}
      <View className="m-4 rounded-2xl border border-border bg-surface-card p-5">
        <View className="flex-row items-center justify-between">
          <Text className="text-sm text-text-secondary">{t('wallet.balance')}</Text>
          <Ionicons name="wallet-outline" size={18} color={colors.signal} />
        </View>
        <Text className="mt-1 text-4xl font-bold text-text-primary">
          {formatCurrency(balance)}
        </Text>
        <View className="mt-4 flex-row justify-between">
          <View>
            <Text className="text-xs text-text-tertiary">{t('wallet.revenue')}</Text>
            <Text className="mt-0.5 font-semibold text-brand-primary">
              {formatCurrency(revenue)}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-xs text-text-tertiary">{t('wallet.settledCount')}</Text>
            <Text className="mt-0.5 font-semibold text-brand-primary">
              {settlementsQ.data?.orders.length ?? 0}
            </Text>
          </View>
        </View>
      </View>

      {hasError && (
        <View className="mx-4 mb-2 rounded-xl border border-border bg-surface-card p-3">
          <Text className="text-sm text-brand-danger" accessibilityLiveRegion="polite">
            {t('common.error')}
          </Text>
          <TouchableOpacity
            className="mt-2 items-center rounded-lg border border-border py-2"
            style={{ minHeight: 44, justifyContent: 'center' }}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            onPress={() => void refreshAll()}
          >
            <Text className="text-button text-text-primary">{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Payout request */}
      <View className="mx-4 rounded-2xl border border-border bg-surface-card p-4">
        <Text className="text-base font-semibold text-text-primary">
          {t('wallet.requestPayout')}
        </Text>
        <View className="mt-3 flex-row gap-2">
          <TextInput
            className="flex-1 rounded-xl border border-border bg-surface-input px-3 py-2.5 text-text-primary"
            placeholder={t('wallet.amount')}
            placeholderTextColor="#8a7c95"
            keyboardType="numeric"
            accessibilityLabel={t('wallet.amount')}
            value={amount}
            onChangeText={setAmount}
          />
          <TouchableOpacity
            className={`rounded-xl border px-4 py-2.5 ${
              method === 'CASH'
                ? 'border-brand-primary bg-brand-primary'
                : 'border-border bg-surface-input'
            }`}
            accessibilityRole="button"
            accessibilityState={{ selected: method === 'CASH' }}
            accessibilityLabel={t('wallet.method.CASH')}
            onPress={() => setMethod('CASH')}
          >
            <Text
              className={method === 'CASH' ? 'font-medium text-text-inverse' : 'text-text-secondary'}
            >
              {t('wallet.method.CASH')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`rounded-xl border px-4 py-2.5 ${
              method === 'BANK'
                ? 'border-brand-primary bg-brand-primary'
                : 'border-border bg-surface-input'
            }`}
            accessibilityRole="button"
            accessibilityState={{ selected: method === 'BANK' }}
            accessibilityLabel={t('wallet.method.BANK')}
            onPress={() => setMethod('BANK')}
          >
            <Text
              className={method === 'BANK' ? 'font-medium text-text-inverse' : 'text-text-secondary'}
            >
              {t('wallet.method.BANK')}
            </Text>
          </TouchableOpacity>
        </View>
        {message && (
          <Text
            className={`mt-2 text-sm ${message.ok ? 'text-status-success' : 'text-brand-danger'}`}
            accessibilityLiveRegion="polite"
          >
            {message.text}
          </Text>
        )}
        <TouchableOpacity
          className="mt-3 items-center rounded-xl bg-brand-primary py-3"
          style={{ minHeight: 44, justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel={t('wallet.requestPayout')}
          accessibilityState={{ disabled: submitting, busy: submitting }}
          onPress={() => void requestPayout()}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text className="font-semibold text-text-inverse">{t('wallet.requestPayout')}</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Settled orders history (existing GET /merchants/me/settlements) */}
      <View className="mx-4 mt-4 rounded-2xl border border-border bg-surface-card p-4">
        <Text className="mb-2 text-base font-semibold text-text-primary">
          {t('wallet.settledCount')}
        </Text>
        {settlementsQ.data?.orders.length === 0 && (
          <Text className="text-sm text-text-tertiary">—</Text>
        )}
        {settlementsQ.data?.orders.map((order) => (
          <View
            key={order.id}
            className="flex-row items-center justify-between border-b border-border py-2.5"
          >
            <View className="flex-1">
              <Text className="font-medium text-text-primary">
                {formatCurrency(Number(order.subtotal))}
              </Text>
              <Text className="mt-0.5 text-xs text-text-tertiary">
                {formatDate(order.createdAt)}
              </Text>
            </View>
            <Text className="text-xs font-semibold text-text-secondary">{order.status}</Text>
          </View>
        ))}
      </View>

      {/* Payout history */}
      <View className="mx-4 mt-4 rounded-2xl border border-border bg-surface-card p-4">
        <Text className="mb-2 text-base font-semibold text-text-primary">
          {t('wallet.history')}
        </Text>
        {payoutsQ.data?.length === 0 && <Text className="text-sm text-text-tertiary">—</Text>}
        {payoutsQ.data?.map((payout) => (
          <View
            key={payout.id}
            className="flex-row items-center justify-between border-b border-border py-2.5"
          >
            <View className="flex-1">
              <Text className="font-medium text-text-primary">
                {formatCurrency(Number(payout.amount))}
                <Text className="text-xs text-text-tertiary"> · {payout.method}</Text>
              </Text>
              <Text className="mt-0.5 text-xs text-text-tertiary">
                {formatDate(payout.createdAt)}
              </Text>
              {payout.rejectionReason && (
                <Text className="mt-0.5 text-xs text-brand-danger">{payout.rejectionReason}</Text>
              )}
            </View>
            <Text style={{ color: payoutColor(payout.status) }} className="text-xs font-semibold">
              {t(`wallet.status.${payout.status}`)}
            </Text>
          </View>
        ))}
      </View>

      {/* Recent transactions */}
      <View className="mx-4 mb-8 mt-4 rounded-2xl border border-border bg-surface-card p-4">
        <Text className="mb-2 text-base font-semibold text-text-primary">
          {t('wallet.transactions')}
        </Text>
        {txsQ.data?.length === 0 && <Text className="text-sm text-text-tertiary">—</Text>}
        {txsQ.data?.map((tx) => (
          <View
            key={tx.id}
            className="flex-row items-center gap-3 border-b border-border py-2.5"
          >
            <Ionicons
              name={TX_ICONS[tx.type] || 'swap-horizontal-outline'}
              size={18}
              color={Number(tx.amount) >= 0 ? colors.success : colors.danger}
            />
            <View className="flex-1">
              <Text className="text-sm text-text-primary">{tx.description}</Text>
              <Text className="mt-0.5 text-xs text-text-tertiary">{formatDate(tx.createdAt)}</Text>
            </View>
            <Text className="font-semibold text-text-primary">
              {formatCurrency(Number(tx.amount))}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
