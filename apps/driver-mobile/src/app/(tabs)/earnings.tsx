/**
 * (tabs)/earnings.tsx — Driver earnings & wallet.
 *
 * Shows the driver wallet balance (earnings accumulate here as 75% of each
 * confirmed cash fare), the ledger of transactions, and a withdrawal form.
 *
 * Endpoints (full paths — driver-mobile api client does not add a prefix):
 *   GET  /api/v1/wallet           — balance + recent transactions
 *   POST /api/v1/wallet/withdraw  — withdraw balance (driver-only)
 */

import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { api } from '../../lib/api-client';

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

export default function EarningsTab() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState('');
  const [destination, setDestination] = useState('');
  const [loading, setLoading] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ wallet: Wallet }>('/api/v1/wallet');
      setWallet(res.wallet);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load earnings');
    } finally {
      setLoading(false);
    }
  }, []);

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
      const res = await api.post<{ wallet: Wallet }>('/api/v1/wallet/withdraw', {
        amount: value,
        destination: destination.trim() || undefined,
      });
      setWallet(res.wallet);
      setNotice(`Withdrew $${value.toFixed(2)} successfully`);
      setAmount('');
      setDestination('');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Withdrawal failed');
    } finally {
      setWithdrawing(false);
    }
  }

  const balance = wallet !== null ? Number(wallet.balance) : 0;
  const currency = wallet?.currency ?? 'USD';
  // Earnings to date = sum of all TRIP_EARNING ledger rows.
  const totalEarnings = (wallet?.transactions ?? [])
    .filter((tx) => tx.type === 'TRIP_EARNING')
    .reduce((sum, tx) => sum + Number(tx.amount), 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor="#94a3b8" />}
    >
      <Text style={styles.title}>Earnings</Text>

      {/* Balance card */}
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Available balance</Text>
        <Text style={styles.balanceAmount}>
          ${balance.toFixed(2)} <Text style={styles.balanceCurrency}>{currency}</Text>
        </Text>
        <Text style={styles.earningsMeta}>Earned to date: ${totalEarnings.toFixed(2)}</Text>
      </View>

      {/* Withdrawal */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Withdraw</Text>
        <Text style={styles.label}>Amount</Text>
        <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="0.00" placeholderTextColor="#64748b" />
        <Text style={styles.label}>Destination (optional)</Text>
        <TextInput style={styles.input} value={destination} onChangeText={setDestination} placeholder="e.g. bank / CCP account" placeholderTextColor="#64748b" />
        <TouchableOpacity style={styles.button} onPress={withdraw} disabled={withdrawing}>
          {withdrawing ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Withdraw</Text>}
        </TouchableOpacity>
      </View>

      {error !== null && <Text style={styles.error}>{error}</Text>}
      {notice !== null && <Text style={styles.notice}>{notice}</Text>}

      {/* Ledger */}
      <Text style={styles.sectionTitle}>Transaction history</Text>
      {(wallet === null || wallet.transactions.length === 0) && <Text style={styles.empty}>No transactions yet.</Text>}
      {wallet?.transactions.slice(0, 20).map((tx) => (
        <View key={tx.id} style={styles.row}>
          <View style={styles.rowLeft}>
            <Text style={styles.rowType}>{tx.type.replace(/_/g, ' ')}</Text>
            <Text style={styles.rowMeta}>{tx.description ?? new Date(tx.createdAt).toLocaleString()}</Text>
          </View>
          <Text style={[styles.rowAmount, tx.type === 'WITHDRAWAL' ? styles.rowDebit : styles.rowCredit]}>
            {tx.type === 'WITHDRAWAL' ? '-' : '+'}${Number(tx.amount).toFixed(2)}
          </Text>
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
  earningsMeta: { color: '#6ee7b7', fontSize: 13, marginTop: 8 },
  card: { backgroundColor: '#1e293b', borderRadius: 12, padding: 16, marginBottom: 12 },
  cardTitle: { color: '#f1f5f9', fontSize: 16, fontWeight: '700', marginBottom: 6 },
  label: { fontSize: 12, color: '#94a3b8', marginBottom: 4, marginTop: 8 },
  input: { backgroundColor: '#0f172a', color: '#f1f5f9', borderRadius: 8, padding: 12, fontSize: 14 },
  button: { backgroundColor: '#10b981', borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 14 },
  buttonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  error: { color: '#ef4444', fontSize: 14, marginTop: 8, textAlign: 'center' },
  notice: { color: '#10b981', fontSize: 13, marginTop: 8, textAlign: 'center' },
  sectionTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  empty: { color: '#64748b', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 10, padding: 12, marginBottom: 8 },
  rowLeft: { flex: 1, paddingRight: 8 },
  rowType: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },
  rowMeta: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '600' },
  rowCredit: { color: '#10b981' },
  rowDebit: { color: '#f59e0b' },
});
