/**
 * (tabs)/promotions.tsx — R-020 Promotions
 * 
 * Promo code entry + apply, active list, expired list.
 * States: invalid-code, expired, none.
 */

import { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, TextInput, FlatList, ActivityIndicator, Alert } from 'react-native';
import { apiRequest } from '../../lib/api-client';

interface Promo {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  expiresAt: string;
  isActive: boolean;
}

export default function PromotionsScreen() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [applying, setApplying] = useState(false);

  const fetchPromos = useCallback(async () => {
    try {
      const res = await apiRequest('/promotions/my');
      setPromos(res.promotions || []);
    } catch { /* empty */ } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchPromos(); }, [fetchPromos]);

  const applyCode = async () => {
    if (!code.trim()) return;
    setApplying(true);
    try {
      await apiRequest('/promotions/redeem', { method: 'POST', body: JSON.stringify({ code: code.trim().toUpperCase() }) });
      Alert.alert('Success', `Promo code "${code}" applied!`);
      setCode('');
      fetchPromos();
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Invalid or expired code');
    } finally { setApplying(false); }
  };

  const active = promos.filter(p => p.isActive);
  const expired = promos.filter(p => !p.isActive);

  const renderPromo = ({ item }: { item: Promo }) => (
    <View className={`bg-surface-card rounded-lg p-md mb-sm border ${item.isActive ? 'border-brand-primary/30' : 'border-border opacity-60'}`}>
      <View className="flex-row justify-between items-center">
        <Text className="text-heading3 text-brand-primary font-bold">{item.code}</Text>
        <Text className={`text-bodySmall ${item.isActive ? 'text-status-success' : 'text-text-tertiary'}`}>
          {item.isActive ? 'Active' : 'Expired'}
        </Text>
      </View>
      <Text className="text-body text-text-primary mt-xs">
        {item.discountType === 'PERCENTAGE' ? `${item.discountValue}% off` : `${item.discountValue} DZD off`}
      </Text>
      <Text className="text-caption text-text-tertiary mt-xs">
        Expires: {new Date(item.expiresAt).toLocaleDateString()}
      </Text>
    </View>
  );

  if (loading) {
    return <View className="flex-1 items-center justify-center bg-surface-background"><ActivityIndicator size="large" color="#0EA5E9" /></View>;
  }

  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-md">Promotions</Text>

      {/* Code entry */}
      <View className="flex-row mb-lg gap-sm">
        <TextInput
          className="flex-1 bg-surface-card rounded-md px-md py-sm text-body text-text-primary border border-border uppercase"
          placeholder="Enter promo code"
          placeholderTextColor="#9CA3AF"
          value={code}
          onChangeText={setCode}
          autoCapitalize="characters"
        />
        <TouchableOpacity
          className={`px-lg rounded-md items-center justify-center ${applying ? 'bg-border' : 'bg-brand-primary'}`}
          onPress={applyCode}
          disabled={applying}
        >
          <Text className="text-button text-text-inverse">{applying ? '...' : 'Apply'}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={[...active, ...expired]}
        keyExtractor={item => item.id}
        renderItem={renderPromo}
        ListEmptyComponent={
          <View className="items-center py-xl">
            <Text className="text-body text-text-tertiary">No promotions yet</Text>
          </View>
        }
        contentContainerStyle={{ paddingBottom: 100 }}
      />
    </View>
  );
}
