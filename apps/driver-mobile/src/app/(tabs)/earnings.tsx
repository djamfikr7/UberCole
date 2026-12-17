/**
 * (tabs)/earnings.tsx — Driver Earnings & Wallet (D3 Panel 1 + Panel 3)
 *
 * Green financial hub: period earnings breakdown ({t('driver.faresEarnings')}), available
 * balance with payout/withdraw, and the wallet ledger.
 *
 * Endpoints:
 *   GET  /api/v1/drivers/me/earnings?period=daily|weekly|monthly
 *   GET  /api/v1/wallet            — balance + recent transactions
 *   POST /api/v1/wallet/withdraw   — driver-only withdrawal
 */

import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

interface Earnings {
  period: string;
  totalEarnings: number;
  totalTrips: number;
  totalDistanceMeters: number;
  avgEarningPerTrip: number;
}

interface WalletTransaction {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
}

interface Wallet {
  balance: number | string;
  currency: string;
  transactions: WalletTransaction[];
}

type Period = 'daily' | 'weekly' | 'monthly';

const PERIODS: Period[] = ['daily', 'weekly', 'monthly'];

const PERIOD_LABEL: Record<Period, string> = { daily: 'common.today', weekly: 'driver.week', monthly: 'driver.month' };

// Honest English fallback for ledger types with no wallet.tx.* i18n key yet
// (backend records TIP_RECEIVED/TIP_SENT — they must stay visible, not blank).
const TIP_TX_LABELS: Record<string, string> = {
  TIP_RECEIVED: 'Tip received',
  TIP_SENT: 'Tip sent',
};

const walletTxLabel = (t: (k: string) => string, type: string): string => {
  const key = `wallet.tx.${type}`;
  const mapped = t(key);
  if (mapped !== key) return mapped;
  return TIP_TX_LABELS[type] ?? type.replace(/_/g, ' ');
};

// Money-out ledger types (money leaving this wallet).
function isDebitType(type: string): boolean {
  return type === 'WITHDRAWAL' || type === 'TIP_SENT' || type === 'TRIP_PAYMENT';
}

/** Honest direction: negative stored amounts (e.g. REFUND reversals) are money-out. */
function isDebit(tx: { type: string; amount: number | string }): boolean {
  return Number(tx.amount) < 0 || isDebitType(tx.type);
}

export default function EarningsTab() {
  const { t, formatCurrency } = useI18n();
  const [period, setPeriod] = useState<Period>('daily');
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');
  const [loading, setLoading] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [earnRes, walletRes] = await Promise.all([
        api.get<Earnings>(`/api/v1/drivers/me/earnings?period=${period}`).catch(() => null),
        api.get<{ wallet: Wallet }>('/api/v1/wallet').catch(() => null),
      ]);
      if (earnRes) setEarnings(earnRes);
      if (walletRes) setWallet(walletRes.wallet);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function withdraw() {
    const value = parseFloat(amount);
    if (isNaN(value) || value <= 0) {
      setError('Enter a valid amount');
      return;
    }
    if (wallet !== null && value > Number(wallet.balance)) {
      setError('Amount exceeds available balance');
      return;
    }
    setWithdrawing(true);
    setError(null);
    setNotice(null);
    try {
      const trimmed = destination.trim();
      const res = await api.post<{ wallet: Wallet }>('/api/v1/wallet/withdraw', {
        amount: value,
        ...(trimmed.length > 0 ? { destination: trimmed } : {}),
      });
      setWallet(res.wallet);
      setNotice(`Withdrew $${value.toFixed(2)} successfully`);
      setAmount('');
      setDestination('');
      setShowWithdraw(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Withdrawal failed');
    } finally {
      setWithdrawing(false);
    }
  }

  const balance = wallet !== null ? Number(wallet.balance) : 0;
  const transactions = wallet?.transactions ?? [];

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#0E9F7B" />}
    >
      <Text className="text-heading1 text-text-primary mb-lg">{t('nav.earnings')}</Text>

      {/* Period selector (Day / Week / Month) */}
      <View className="flex-row bg-surface-input rounded-lg p-xs mb-lg">
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p}
            className={`flex-1 py-sm rounded-md items-center ${period === p ? 'bg-brand-secondary' : ''}`}
            onPress={() => setPeriod(p)}
          >
            <Text className={`text-button ${period === p ? 'text-text-inverse' : 'text-text-secondary'}`}>{t(PERIOD_LABEL[p])}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Available balance card */}
      <View className="bg-brand-secondary rounded-xl p-xl mb-lg">
        <Text className="text-caption text-text-inverse">{t('payment.balance')}</Text>
        <Text className="text-display text-text-inverse mt-xs">{formatCurrency(balance)}</Text>
        <TouchableOpacity
          className="bg-text-inverse rounded-lg py-md items-center mt-lg"
          onPress={() => setShowWithdraw((v) => !v)}
        >
          <Text className="text-button text-brand-secondary">{showWithdraw ? t('common.cancel') : t('driver.withdraw')}</Text>
        </TouchableOpacity>
      </View>

      {/* Withdraw form */}
      {showWithdraw && (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
          <Text className="text-heading3 text-text-primary mb-md">{t('driver.withdrawBank')}</Text>
          <Text className="text-caption text-text-secondary mb-xs">Amount</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-md"
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            placeholder="0.00"
            placeholderTextColor="#8C8294"
          />
          <Text className="text-caption text-text-secondary mb-xs">{t('driver.destination')}</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-md"
            value={destination}
            onChangeText={setDestination}
            placeholder="e.g. bank / CCP account"
            placeholderTextColor="#8C8294"
          />
          <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={withdraw} disabled={withdrawing}>
            {withdrawing ? <ActivityIndicator color="#fff" /> : <Text className="text-button text-text-inverse">Withdraw</Text>}
          </TouchableOpacity>
        </View>
      )}

      {error !== null && <Text className="text-bodySmall text-status-error mb-md text-center">{error}</Text>}
      {notice !== null && <Text className="text-bodySmall text-status-success mb-md text-center">{notice}</Text>}

      <Text className="text-heading3 text-text-primary mb-md">{t('driver.faresEarnings')}</Text>
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        {earnings === null ? (
          <ActivityIndicator color="#0E9F7B" />
        ) : (
          <>
            <BreakdownRow label={t('driver.totalEarnings')} value={formatCurrency(Number(earnings.totalEarnings))} bold />
            <BreakdownRow label={t('driver.completedTrips')} value={String(earnings.totalTrips)} />
            <BreakdownRow label={t('trip.distance')} value={`${(Number(earnings.totalDistanceMeters) / 1000).toFixed(1)} km`} />
            <BreakdownRow label={t('driver.avgPerTrip')} value={formatCurrency(Number(earnings.avgEarningPerTrip))} last />
          </>
        )}
      </View>

      {/* Ledger */}
      <Text className="text-heading3 text-text-primary mb-md">{t('driver.payoutHistory')}</Text>
      {transactions.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary">{t('driver.noTx')}</Text>
      ) : (
        transactions.slice(0, 20).map((tx) => (
          <View key={tx.id} className="bg-surface-card rounded-lg p-md mb-sm border border-border flex-row items-center">
            <View
              className={`w-9 h-9 rounded-full items-center justify-center mr-md ${isDebit(tx) ? 'bg-status-warning/15' : 'bg-status-success/15'}`}
            >
              <Ionicons name={isDebit(tx) ? 'arrow-up' : 'arrow-down'} size={16} color={isDebit(tx) ? '#FFB020' : '#0E9F7B'} />
            </View>
            <View className="flex-1">
              <Text className="text-bodySmall text-text-primary">{walletTxLabel(t, tx.type)}</Text>
              <Text className="text-caption text-text-tertiary" numberOfLines={1}>
                {tx.description ?? new Date(tx.createdAt).toLocaleDateString()}
              </Text>
            </View>
            <Text className={`text-body ${isDebit(tx) ? 'text-status-warning' : 'text-status-success'}`}>
              {isDebit(tx) ? '-' : '+'}{formatCurrency(Math.abs(Number(tx.amount)))}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function BreakdownRow({ label, value, bold, last }: { label: string; value: string; bold?: boolean; last?: boolean }) {
  return (
    <View className={`flex-row justify-between py-sm ${last ? '' : 'border-b border-border'}`}>
      <Text className={`${bold ? 'text-body text-text-primary' : 'text-bodySmall text-text-secondary'}`}>{label}</Text>
      <Text className={`${bold ? 'text-heading3 text-brand-secondary' : 'text-bodySmall text-text-primary'}`}>{value}</Text>
    </View>
  );
}
