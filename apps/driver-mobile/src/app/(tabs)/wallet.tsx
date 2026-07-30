import { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { api } from '../../lib/api-client';

interface WalletInfo {
  balance: number;
  pendingAmount: number;
  totalEarned: number;
  currency: string;
}

interface Transaction {
  id: string;
  type: string;
  amount: number;
  description: string;
  createdAt: string;
}

export default function WalletScreen() {
  const [wallet, setWallet] = useState<WalletInfo>({ balance: 0, pendingAmount: 0, totalEarned: 0, currency: 'DZD' });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [w, t] = await Promise.all([
        api.get<WalletInfo>('/api/v1/driver/wallet'),
        api.get<{ transactions: Transaction[] }>('/api/v1/driver/wallet/transactions?limit=20'),
      ]);
      setWallet(w);
      setTransactions(t.transactions || []);
    } catch { /* silent */ } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const requestPayout = async () => {
    if (wallet.balance <= 0) {
      Alert.alert('No balance', 'Nothing to withdraw.');
      return;
    }
    setWithdrawing(true);
    try {
      await api.post('/api/v1/driver/wallet/payout', { amount: wallet.balance });
      Alert.alert('Requested', 'Payout request submitted. Funds will arrive in 1-3 business days.');
      fetchData();
    } catch {
      Alert.alert('Error', 'Payout request failed.');
    } finally {
      setWithdrawing(false);
    }
  };

  const txIcon: Record<string, string> = { EARNING: '📈', PAYOUT: '🏦', BONUS: '🎁', ADJUSTMENT: '⚖️' };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        <Text className="text-gray-400">Loading...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-gray-50">
      <View className="px-4 pt-14 pb-4 bg-white border-b border-gray-100">
        <Text className="text-xl font-bold text-gray-900 mb-4">Wallet & Payouts</Text>

        {/* Balance card */}
        <View className="bg-blue-600 rounded-2xl p-5 mb-4">
          <Text className="text-blue-200 text-sm">Available Balance</Text>
          <Text className="text-3xl font-bold text-white mt-1">{wallet.balance.toFixed(0)} {wallet.currency}</Text>
          <View className="flex-row mt-3">
            <View className="mr-6">
              <Text className="text-blue-200 text-xs">Pending</Text>
              <Text className="text-white font-semibold">{wallet.pendingAmount.toFixed(0)} {wallet.currency}</Text>
            </View>
            <View>
              <Text className="text-blue-200 text-xs">Total Earned</Text>
              <Text className="text-white font-semibold">{wallet.totalEarned.toFixed(0)} {wallet.currency}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={requestPayout}
          disabled={withdrawing}
          className={`py-4 rounded-xl items-center ${withdrawing ? 'bg-green-300' : 'bg-green-600'}`}
        >
          <Text className="text-white font-bold">{withdrawing ? 'Processing...' : 'Request Payout'}</Text>
        </TouchableOpacity>
      </View>

      {/* Transactions */}
      <FlatList
        data={transactions}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        contentContainerStyle={{ padding: 16 }}
        ListHeaderComponent={<Text className="font-semibold text-gray-700 mb-3">Recent Transactions</Text>}
        ListEmptyComponent={<Text className="text-center text-gray-400 mt-6">No transactions yet</Text>}
        renderItem={({ item }) => (
          <View className="bg-white rounded-xl p-4 mb-2 flex-row items-center">
            <Text className="text-2xl mr-3">{txIcon[item.type] || '💳'}</Text>
            <View className="flex-1">
              <Text className="text-sm font-medium text-gray-800">{item.description}</Text>
              <Text className="text-xs text-gray-400">{new Date(item.createdAt).toLocaleDateString()}</Text>
            </View>
            <Text className={`font-bold ${item.amount >= 0 ? 'text-green-600' : 'text-red-500'}`}>
              {item.amount >= 0 ? '+' : ''}{item.amount.toFixed(0)} {wallet.currency}
            </Text>
          </View>
        )}
      />
    </View>
  );
}
