/**
 * (tabs)/wallet.tsx — Merchant Wallet & Payouts (G1 Settlement Engine).
 *
 * - Balance card (GET /wallet) + settled-orders revenue (GET /merchants/me/settlements).
 * - Payout request form (POST /payouts) — CASH or BANK, amount capped by balance.
 * - Payout history (GET /payouts/me) + recent wallet transactions (GET /wallet/transactions).
 * Localized AR/EN/FR via @ubercole/shared i18n.
 */

import { useQuery } from '@tanstack/react-query';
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
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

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

const PAYOUT_STATUS_COLORS: Record<string, string> = {
  PENDING: '#F59E0B',
  CONFIRMED: '#10B981',
  REJECTED: '#EF4444',
};

const TX_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  MERCHANT_EARNING: 'cash-outline',
  WITHDRAWAL: 'arrow-down-circle-outline',
  COURIER_EARNING: 'bicycle-outline',
  COD_EARNING: 'cash-outline',
};

export default function MerchantWallet() {
  const { t, formatCurrency, formatDate } = useI18n();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'CASH' | 'BANK'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const walletQ = useQuery({
    queryKey: ['merchant-wallet'],
    queryFn: async () => (await apiRequest<{ wallet: Wallet }>('/wallet')).data.wallet,
  });
  const settlementsQ = useQuery({
    queryKey: ['merchant-settlements'],
    queryFn: async () =>
      (
        await apiRequest<{
          orders: SettledOrder[];
          totals: { subtotal: number; deliveryFees: number; merchantPayoutNet?: number };
        }>('/merchants/me/settlements')
      ).data,
    refetchInterval: 15000,
  });
  const payoutsQ = useQuery({
    queryKey: ['merchant-payouts'],
    queryFn: async () => (await apiRequest<{ payouts: Payout[] }>('/payouts/me')).data.payouts,
    refetchInterval: 15000,
  });
  const txsQ = useQuery({
    queryKey: ['merchant-wallet-txs'],
    queryFn: async () =>
      (
        await apiRequest<{ transactions: WalletTx[] }>(
          '/wallet/transactions?page=1&limit=10',
        )
      ).data.transactions,
  });

  const balance = Number(walletQ.data?.balance ?? 0);
  const totals = settlementsQ.data?.totals ?? { subtotal: 0, deliveryFees: 0 };
  // Merchant's realized revenue is the net-of-commission payout. Delivery fees
  // are passed through to the courier and do NOT belong to the merchant.
  // Falls back to gross subtotal when the backend field is absent (old API).
  const revenue = totals.merchantPayoutNet ?? totals.subtotal;
  const loading = walletQ.isLoading || settlementsQ.isLoading || payoutsQ.isLoading;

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
      payoutsQ.refetch();
      walletQ.refetch();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator size="large" color="#0EA5E9" />
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-slate-50"
      refreshControl={
        <RefreshControl
          refreshing={false}
          onRefresh={() => {
            walletQ.refetch();
            settlementsQ.refetch();
            payoutsQ.refetch();
            txsQ.refetch();
          }}
        />
      }
    >
      {/* Balance card */}
      <View className="m-4 p-5 rounded-2xl bg-slate-900">
        <Text className="text-slate-400 text-sm">{t('wallet.balance')}</Text>
        <Text className="text-white text-4xl font-bold mt-1">
          {formatCurrency(balance)}
        </Text>
        <View className="flex-row justify-between mt-4">
          <View>
            <Text className="text-slate-400 text-xs">{t('wallet.revenue')}</Text>
            <Text className="text-sky-400 font-semibold mt-0.5">
              {formatCurrency(revenue)}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-slate-400 text-xs">{t('wallet.settledCount')}</Text>
            <Text className="text-sky-400 font-semibold mt-0.5">
              {settlementsQ.data?.orders.length ?? 0}
            </Text>
          </View>
        </View>
      </View>

      {/* Payout request */}
      <View className="mx-4 p-4 bg-white rounded-2xl">
        <Text className="font-semibold text-base text-slate-800">
          {t('wallet.requestPayout')}
        </Text>
        <View className="flex-row gap-2 mt-3">
          <TextInput
            className="flex-1 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-800"
            placeholder={t('wallet.amount')}
            placeholderTextColor="#94A3B8"
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
          <TouchableOpacity
            className={`px-4 py-2.5 rounded-xl border ${method === 'CASH' ? 'bg-sky-500 border-sky-500' : 'border-slate-200'}`}
            onPress={() => setMethod('CASH')}
          >
            <Text className={method === 'CASH' ? 'text-white font-medium' : 'text-slate-600'}>
              {t('wallet.method.CASH')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            className={`px-4 py-2.5 rounded-xl border ${method === 'BANK' ? 'bg-sky-500 border-sky-500' : 'border-slate-200'}`}
            onPress={() => setMethod('BANK')}
          >
            <Text className={method === 'BANK' ? 'text-white font-medium' : 'text-slate-600'}>
              {t('wallet.method.BANK')}
            </Text>
          </TouchableOpacity>
        </View>
        {message && (
          <Text className={`mt-2 text-sm ${message.ok ? 'text-green-600' : 'text-red-600'}`}>
            {message.text}
          </Text>
        )}
        <TouchableOpacity
          className="mt-3 bg-slate-900 py-3 rounded-xl items-center"
          onPress={requestPayout}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white font-semibold">{t('wallet.requestPayout')}</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Settled orders history (existing GET /merchants/me/settlements) */}
      <View className="mx-4 mt-4 p-4 bg-white rounded-2xl">
        <Text className="font-semibold text-base text-slate-800 mb-2">
          {t('wallet.settledCount')}
        </Text>
        {settlementsQ.data?.orders.length === 0 && (
          <Text className="text-slate-400 text-sm">—</Text>
        )}
        {settlementsQ.data?.orders.map((o) => (
          <View
            key={o.id}
            className="flex-row items-center justify-between py-2.5 border-b border-slate-100"
          >
            <View className="flex-1">
              <Text className="text-slate-800 font-medium">
                {formatCurrency(Number(o.subtotal))}
              </Text>
              <Text className="text-slate-400 text-xs mt-0.5">{formatDate(o.createdAt)}</Text>
            </View>
            <Text className="text-xs font-semibold text-slate-500">{o.status}</Text>
          </View>
        ))}
      </View>

      {/* Payout history */}
      <View className="mx-4 mt-4 p-4 bg-white rounded-2xl">
        <Text className="font-semibold text-base text-slate-800 mb-2">
          {t('wallet.history')}
        </Text>
        {payoutsQ.data?.length === 0 && (
          <Text className="text-slate-400 text-sm">—</Text>
        )}
        {payoutsQ.data?.map((p) => (
          <View
            key={p.id}
            className="flex-row items-center justify-between py-2.5 border-b border-slate-100"
          >
            <View className="flex-1">
              <Text className="text-slate-800 font-medium">
                {formatCurrency(Number(p.amount))}
                <Text className="text-slate-400 text-xs"> · {p.method}</Text>
              </Text>
              <Text className="text-slate-400 text-xs mt-0.5">{formatDate(p.createdAt)}</Text>
              {p.rejectionReason && (
                <Text className="text-red-500 text-xs mt-0.5">{p.rejectionReason}</Text>
              )}
            </View>
            <Text style={{ color: PAYOUT_STATUS_COLORS[p.status] || '#64748B' }} className="text-xs font-semibold">
              {t(`wallet.status.${p.status}`)}
            </Text>
          </View>
        ))}
      </View>

      {/* Recent transactions */}
      <View className="mx-4 mt-4 mb-8 p-4 bg-white rounded-2xl">
        <Text className="font-semibold text-base text-slate-800 mb-2">
          {t('wallet.transactions')}
        </Text>
        {txsQ.data?.length === 0 && <Text className="text-slate-400 text-sm">—</Text>}
        {txsQ.data?.map((tx) => (
          <View
            key={tx.id}
            className="flex-row items-center gap-3 py-2.5 border-b border-slate-100"
          >
            <Ionicons
              name={TX_ICONS[tx.type] || 'swap-horizontal-outline'}
              size={18}
              color={Number(tx.amount) >= 0 ? '#10B981' : '#EF4444'}
            />
            <View className="flex-1">
              <Text className="text-slate-800 text-sm">{tx.description}</Text>
              <Text className="text-slate-400 text-xs mt-0.5">{formatDate(tx.createdAt)}</Text>
            </View>
            <Text className="font-semibold text-slate-800">
              {formatCurrency(Number(tx.amount))}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
