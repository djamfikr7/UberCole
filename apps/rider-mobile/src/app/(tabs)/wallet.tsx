/**
 * (tabs)/wallet.tsx — R-019 Wallet, Payments & Transactions.
 *
 * Cash-only economy. Shows the wallet balance (large blue figure) with a green
 * "Add money" action that reveals the cash top-up form, an All / Charges /
 * Refunds transaction ledger with icon rows + relative timestamps, and the
 * rider's pending top-up requests (balance is credited only once an agent
 * confirms the cash was received).
 *
 * Endpoints (relative to /api/v1):
 *   GET  /wallet          — balance + recent transactions
 *   POST /wallet/topup    — request a cash top-up (creates a PENDING request)
 *   GET  /wallet/topups   — my top-up requests
 */

import { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, useI18n } from '@ubercole/shared';
import type { Locale } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Backend shapes
// ---------------------------------------------------------------------------

interface WalletTransaction {
  id: string;
  type: string; // TOP_UP | TRIP_PAYMENT | TRIP_EARNING | REFUND | WITHDRAWAL | BONUS
  amount: string | number;
  balanceAfter: string | number;
  description: string | null;
  createdAt: string;
}

interface Wallet {
  balance: string | number;
  currency: string;
  transactions: WalletTransaction[];
}

interface TopUp {
  id: string;
  amount: string | number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  reference: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

const TABS = ['All', 'Charges', 'Refunds'] as const;
type Tab = (typeof TABS)[number];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtMoney(v: string | number | null | undefined, locale: Locale): string {
  const n = Number(v ?? 0);
  return formatCurrency(Number.isFinite(n) ? n : 0, locale);
}

/** Relative timestamp — "2h ago", "1d ago", "3d ago" (matches the template). */
function fmtRel(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/**
 * Types that historically stored a POSITIVE amount even though the money left
 * the wallet (M-03: WalletTransaction.amount conventions are mixed — newer
 * writers store a signed delta, older rows are unsigned).
 */
const OUTFLOW_TYPES = new Set([
  'TRIP_PAYMENT',
  'WITHDRAWAL',
  'TIP_SENT',
  'FLEET_UNLOCK',
  'FLEET_RIDE',
  'CANCELLATION_FEE',
]);

/**
 * F-03: money leaving the wallet. Prefer the amount's own sign (new rows are
 * signed deltas); fall back to the type list for legacy unsigned rows. The
 * screen then prints `-150 DA` — never the old `+DZD -150` that showed a
 * negative amount next to a plus sign.
 */
function isCharge(tx: { type: string; amount: string | number }): boolean {
  const n = Number(tx.amount);
  if (Number.isFinite(n) && n !== 0) return n < 0;
  return OUTFLOW_TYPES.has(tx.type);
}

/** Absolute value for display (the sign is rendered separately). */
function absAmount(v: string | number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

function txIcon(type: string): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'TOP_UP':
      return 'add-circle-outline';
    case 'TRIP_PAYMENT':
      return 'car-outline';
    case 'REFUND':
      return 'return-up-back-outline';
    case 'WITHDRAWAL':
      return 'cash-outline';
    case 'BONUS':
      return 'gift-outline';
    case 'TIP_SENT':
      return 'heart-outline';
    case 'CASHBACK':
      return 'sparkles-outline';
    case 'CANCELLATION_FEE':
      return 'alert-circle-outline';
    case 'TRIP_EARNING':
      return 'cash-outline';
    default:
      return 'receipt-outline';
  }
}

function txLabel(type: string, description: string | null): string {
  if (description && description.trim().length > 0) return description;
  switch (type) {
    case 'TOP_UP':
      return 'Top-up';
    case 'TRIP_PAYMENT':
      return 'Trip payment';
    case 'REFUND':
      return 'Refund';
    case 'WITHDRAWAL':
      return 'Withdrawal';
    case 'BONUS':
      return 'Bonus';
    case 'TIP_SENT':
      return 'Tip';
    case 'CASHBACK':
      return 'Loyalty cashback';
    case 'CANCELLATION_FEE':
      return 'Cancellation fee';
    default:
      return type.replace(/_/g, ' ');
  }
}

const STATUS_COLOR: Record<TopUp['status'], string> = {
  PENDING: '#FFB020',
  CONFIRMED: '#0E9F7B',
  REJECTED: '#FF5A6E',
};

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function WalletScreen() {
  const { t, locale } = useI18n();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [topUps, setTopUps] = useState<TopUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('All');

  // Add-money (cash top-up) form.
  const [showForm, setShowForm] = useState(false);
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const formRef = useRef<View>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [walletRes, topUpsRes] = await Promise.all([
        apiRequest<{ wallet: Wallet }>('/wallet'),
        apiRequest<{ topUps: TopUp[] }>('/wallet/topups'),
      ]);
      if (walletRes.ok) setWallet(walletRes.data.wallet);
      if (topUpsRes.ok) setTopUps(topUpsRes.data.topUps);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load wallet');
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload whenever the tab gains focus.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function requestTopUp() {
    const value = parseFloat(amount);
    if (isNaN(value) || value <= 0) {
      setError('Enter a valid amount');
      return;
    }
    if (value > 500) {
      setError('Maximum top-up is 50,000 DA per request');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const trimmed = reference.trim();
      const res = await apiRequest<{ topUp: TopUp; message: string }>('/wallet/topup', {
        method: 'POST',
        body: { amount: value, paymentMethod: 'CASH', reference: trimmed.length > 0 ? trimmed : undefined },
      });
      if (res.ok) {
        setNotice(res.data.message);
        setAmount('');
        setReference('');
        setShowForm(false);
        await load();
      } else {
        setError(res.error ?? 'Failed to create top-up request');
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create top-up request');
    } finally {
      setSubmitting(false);
    }
  }

  const balance = wallet !== null ? Number(wallet.balance) : 0;
  const transactions = wallet?.transactions ?? [];

  const filtered = transactions.filter((tx) => {
    if (tab === 'Charges') return isCharge(tx);
    if (tab === 'Refunds') return !isCharge(tx);
    return true;
  });

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#FB2576" />}
    >
      <Text className="text-heading2 text-text-primary mb-md">{t('nav.wallet')}</Text>

      {/* Balance card */}
      <View className="bg-surface-card rounded-xl p-xl border border-border shadow-sm mb-md">
        <Text className="text-bodySmall text-text-tertiary mb-xs">{t('payment.balance')}</Text>
        <Text className="text-display text-brand-primary font-bold">{fmtMoney(balance, locale)}</Text>

        <TouchableOpacity
          className="bg-brand-secondary rounded-lg py-md items-center mt-lg"
          activeOpacity={0.85}
          onPress={() => {
            setShowForm((s) => !s);
            setNotice(null);
            setError(null);
          }}
        >
          <Text className="text-button text-text-inverse">
            {showForm ? t('common.close') : t('wallet.addMoney')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Cash top-up form (Add money) */}
      <View ref={formRef}>
        {showForm && (
          <View className="bg-surface-card rounded-xl p-lg border border-border mb-md">
            <Text className="text-heading3 text-text-primary mb-xs">{t('wallet.topupCash')}</Text>
            <Text className="text-caption text-text-tertiary mb-md">
              Request an amount, then pay it in cash to an agent. Your balance is credited once the payment is confirmed.
            </Text>
            <Text className="text-caption text-text-secondary mb-xs">{t('wallet.amount')}</Text>
            <TextInput
              className="bg-surface-input rounded-md px-md py-sm text-body text-text-primary mb-md"
              value={amount}
              onChangeText={setAmount}
              keyboardType="numeric"
              placeholder="0.00"
              placeholderTextColor="#8C8294"
            />
            <Text className="text-caption text-text-secondary mb-xs">{t('wallet.ref')}</Text>
            <TextInput
              className="bg-surface-input rounded-md px-md py-sm text-body text-text-primary mb-md"
              value={reference}
              onChangeText={setReference}
              placeholder="e.g. agent name"
              placeholderTextColor="#8C8294"
            />
            <TouchableOpacity
              className={`rounded-lg py-md items-center ${submitting ? 'bg-border' : 'bg-brand-primary'}`}
              onPress={() => void requestTopUp()}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-button text-text-inverse">{t('wallet.requestTopup')}</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {error !== null && (
        <Text className="text-bodySmall text-brand-danger text-center mb-md">{error}</Text>
      )}
      {notice !== null && (
        <Text className="text-bodySmall text-brand-secondary text-center mb-md">{notice}</Text>
      )}

      {/* Transactions */}
      <View className="flex-row items-center justify-between mb-sm">
        <Text className="text-heading3 text-text-primary">{t('wallet.transactions')}</Text>
      </View>

      {/* Tabs: All / Charges / Refunds */}
      <View className="flex-row mb-md">
        {TABS.map((tabItem) => (
          <TouchableOpacity
            key={tabItem}
            className={`px-md py-sm rounded-full mr-sm ${
              tab === tabItem ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'
            }`}
            onPress={() => setTab(tabItem)}
          >
            <Text className={`text-bodySmall ${tab === tabItem ? 'text-text-inverse' : 'text-text-secondary'}`}>
              {tabItem === 'All' ? t('wallet.filterAll') : tabItem === 'Charges' ? t('wallet.filterCharges') : t('wallet.filterRefunds')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {filtered.length === 0 ? (
        <View className="items-center py-xl">
          <Ionicons name="receipt-outline" size={40} color="#8C8294" />
          <Text className="text-body text-text-tertiary mt-md">{t('wallet.noTx')}</Text>
        </View>
      ) : (
        filtered.slice(0, 20).map((tx) => {
          const charge = isCharge(tx);
          return (
            <View
              key={tx.id}
              className="flex-row items-center bg-surface-card rounded-lg p-md mb-sm border border-border"
            >
              <View
                className="w-10 h-10 rounded-full items-center justify-center mr-md"
                style={{ backgroundColor: charge ? '#FEE2E2' : '#D1FAE5' }}
              >
                <Ionicons name={txIcon(tx.type)} size={18} color={charge ? '#FF5A6E' : '#0E9F7B'} />
              </View>
              <View className="flex-1 pr-sm">
                <Text className="text-body text-text-primary" numberOfLines={1}>
                  {txLabel(tx.type, tx.description)}
                </Text>
                <Text className="text-caption text-text-tertiary mt-xs">{fmtRel(tx.createdAt)}</Text>
              </View>
              <Text className={`text-body font-bold ${charge ? 'text-brand-danger' : 'text-brand-secondary'}`}>
                {charge ? '-' : '+'}
                {fmtMoney(absAmount(tx.amount), locale)}
              </Text>
            </View>
          );
        })
      )}

      {/* Top-up requests */}
      {topUps.length > 0 && (
        <View className="mt-lg">
          <Text className="text-heading3 text-text-primary mb-sm">{t('wallet.topupRequests')}</Text>
          {topUps.map((topUp) => (
            <View
              key={topUp.id}
              className="flex-row items-center bg-surface-card rounded-lg p-md mb-sm border border-border"
            >
              <View className="flex-1 pr-sm">
                <Text className="text-body text-text-primary">{fmtMoney(topUp.amount, locale)}</Text>
                <Text className="text-caption text-text-tertiary mt-xs">
                  {topUp.reference ? `${topUp.reference} · ` : ''}
                  {fmtRel(topUp.createdAt)}
                </Text>
                {topUp.status === 'REJECTED' && topUp.rejectionReason !== null && (
                  <Text className="text-caption text-brand-danger mt-xs">{topUp.rejectionReason}</Text>
                )}
              </View>
              <View className="rounded-full px-sm py-xs" style={{ backgroundColor: `${STATUS_COLOR[topUp.status]}1A` }}>
                <Text className="text-caption" style={{ color: STATUS_COLOR[topUp.status] }}>
                  {t(`wallet.status.${topUp.status}`)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
