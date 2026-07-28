/**
 * (tabs)/wallet.tsx — Rider wallet.
 *
 * Cash-only economy: shows the wallet balance + recent ledger transactions and
 * lets the rider request a cash top-up. A top-up creates a PENDING request; the
 * balance is credited only after an admin/agent confirms the cash was received.
 *
 * Endpoints (relative to /api/v1):
 *   GET  /wallet          — balance + recent transactions
 *   POST /wallet/topup    — request a cash top-up (PENDING)
 *   GET  /wallet/topups   — my top-up requests
 */

import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { apiRequest } from '../../lib/api-client';

interface WalletTransaction {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string | null;
  createdAt: string;
}

interface Wallet {
  balance: number;
  currency: string;
  transactions: WalletTransaction[];
}

interface TopUp {
  id: string;
  amount: number;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  reference: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

const STATUS_COLOR: Record<TopUp['status'], string> = {
  PENDING: '#f59e0b',
  CONFIRMED: '#10b981',
  REJECTED: '#ef4444',
};

export default function WalletScreen() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [topUps, setTopUps] = useState<TopUp[]>([]);
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
      setError('Maximum top-up is $500 per request');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ topUp: TopUp; message: string }>('/wallet/topup', {
        method: 'POST',
        body: { amount: value, paymentMethod: 'CASH', reference: reference.trim() || undefined },
      });
      if (res.ok) {
        setNotice(res.data.message);
        setAmount('');
        setReference('');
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
  const currency = wallet?.currency ?? 'USD';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#94a3b8" />}
    >
      <Text style={styles.title}>Wallet</Text>

      {/* Balance card */}
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Available balance</Text>
        <Text style={styles.balanceAmount}>
          ${balance.toFixed(2)} <Text style={styles.balanceCurrency}>{currency}</Text>
        </Text>
      </View>

      {/* Cash top-up request */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Top up with cash</Text>
        <Text style={styles.hint}>
          Request an amount, then pay it in cash to an agent. Your balance is credited once the payment is confirmed.
        </Text>
        <Text style={styles.label}>Amount</Text>
        <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="0.00" placeholderTextColor="#64748b" />
        <Text style={styles.label}>Reference (optional)</Text>
        <TextInput style={styles.input} value={reference} onChangeText={setReference} placeholder="e.g. agent name" placeholderTextColor="#64748b" />
        <TouchableOpacity style={styles.button} onPress={requestTopUp} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Request top-up</Text>}
        </TouchableOpacity>
      </View>

      {error !== null && <Text style={styles.error}>{error}</Text>}
      {notice !== null && <Text style={styles.notice}>{notice}</Text>}

      {/* Top-up requests */}
      <Text style={styles.sectionTitle}>Top-up requests</Text>
      {topUps.length === 0 && <Text style={styles.empty}>No top-up requests yet.</Text>}
      {topUps.map((t) => (
        <View key={t.id} style={styles.row}>
          <View style={styles.rowLeft}>
            <Text style={styles.rowAmount}>${Number(t.amount).toFixed(2)}</Text>
            <Text style={styles.rowMeta}>
              {t.reference ? `${t.reference} · ` : ''}{new Date(t.createdAt).toLocaleDateString()}
            </Text>
            {t.status === 'REJECTED' && t.rejectionReason !== null && (
              <Text style={styles.rowReason}>{t.rejectionReason}</Text>
            )}
          </View>
          <Text style={[styles.badge, { color: STATUS_COLOR[t.status] }]}>{t.status}</Text>
        </View>
      ))}

      {/* Recent transactions */}
      <Text style={styles.sectionTitle}>Recent transactions</Text>
      {(wallet === null || wallet.transactions.length === 0) && <Text style={styles.empty}>No transactions yet.</Text>}
      {wallet?.transactions.slice(0, 15).map((tx) => (
        <View key={tx.id} style={styles.row}>
          <View style={styles.rowLeft}>
            <Text style={styles.rowType}>{tx.type.replace(/_/g, ' ')}</Text>
            <Text style={styles.rowMeta}>{tx.description ?? ''}</Text>
          </View>
          <Text style={styles.rowAmount}>${Number(tx.amount).toFixed(2)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 16 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#f1f5f9', marginBottom: 16 },
  balanceCard: { backgroundColor: '#064e3b', borderRadius: 12, padding: 20, marginBottom: 16 },
  balanceLabel: { color: '#34d399', fontSize: 13 },
  balanceAmount: { color: '#10b981', fontSize: 36, fontWeight: 'bold', marginTop: 6 },
  balanceCurrency: { color: '#6ee7b7', fontSize: 16 },
  card: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { color: '#f1f5f9', fontSize: 16, fontWeight: '700', marginBottom: 6 },
  hint: { color: '#94a3b8', fontSize: 12, marginBottom: 8 },
  label: { fontSize: 12, color: '#94a3b8', marginBottom: 4, marginTop: 8 },
  input: { backgroundColor: '#0f172a', color: '#f1f5f9', borderRadius: 8, padding: 12, fontSize: 14 },
  button: { backgroundColor: '#3b82f6', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 14 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  error: { color: '#ef4444', fontSize: 14, marginTop: 8, textAlign: 'center' },
  notice: { color: '#10b981', fontSize: 13, marginTop: 8, textAlign: 'center' },
  sectionTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  empty: { color: '#64748b', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 10, padding: 12, marginBottom: 8 },
  rowLeft: { flex: 1, paddingRight: 8 },
  rowAmount: { color: '#e2e8f0', fontSize: 14, fontWeight: '600' },
  rowType: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  rowMeta: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  rowReason: { color: '#ef4444', fontSize: 12, marginTop: 2 },
  badge: { fontSize: 12, fontWeight: '700' },
});
