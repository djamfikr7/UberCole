/**
 * (tabs)/menu.tsx — Merchant menu manager.
 *
 * List items (with availability toggle via PATCH /merchants/me/items/:id),
 * add new items (POST /merchants/me/items), prices in DZD.
 * Localized AR/EN/FR.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: string | null;
  isAvailable: boolean;
}

interface MerchantMe {
  merchant: { items: MenuItem[] };
}

export default function MerchantMenu() {
  const { t, formatCurrency } = useI18n();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [adding, setAdding] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const itemsQuery = useQuery({
    queryKey: ['merchant', 'items'],
    queryFn: async () => {
      const res = await apiRequest<MerchantMe>('/merchants/me');
      return res.ok ? res.data.merchant.items : [];
    },
    refetchInterval: 10000,
  });

  const addItem = async () => {
    const priceNum = parseFloat(price);
    if (!name.trim() || Number.isNaN(priceNum) || priceNum <= 0) return;
    setAdding(true);
    setError(null);
    const res = await apiRequest('/merchants/me/items', {
      method: 'POST',
      body: { name: name.trim(), price: priceNum, ...(category.trim() ? { category: category.trim() } : {}) },
    });
    setAdding(false);
    if (res.ok) {
      setName('');
      setPrice('');
      setCategory('');
      setShowForm(false);
      await itemsQuery.refetch();
    } else {
      setError(res.error ?? 'Failed to add item');
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    const res = await apiRequest(`/merchants/me/items/${item.id}`, {
      method: 'PATCH',
      body: { isAvailable: !item.isAvailable },
    });
    if (res.ok) await itemsQuery.refetch();
  };

  const items = itemsQuery.data ?? [];

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <View className="flex-row items-center justify-between mb-md">
        <Text className="text-heading2 text-text-primary">{t('merchant.menu')}</Text>
        <TouchableOpacity className="bg-brand-primary rounded-full px-md py-sm" onPress={() => setShowForm((v) => !v)}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

      {showForm && (
        <View className="bg-surface-card rounded-xl border border-border p-md mb-lg">
          <TextInput
            className="bg-surface-input rounded-lg px-md py-sm text-body text-text-primary mb-sm"
            placeholder={t('merchant.menu')}
            placeholderTextColor="#94A3B8"
            value={name}
            onChangeText={setName}
          />
          <View className="flex-row gap-sm mb-sm">
            <TextInput
              className="flex-1 bg-surface-input rounded-lg px-md py-sm text-body text-text-primary"
              placeholder="DA"
              placeholderTextColor="#94A3B8"
              keyboardType="numeric"
              value={price}
              onChangeText={setPrice}
            />
            <TextInput
              className="flex-1 bg-surface-input rounded-lg px-md py-sm text-body text-text-primary"
              placeholder={t('merchant.menu')}
              placeholderTextColor="#94A3B8"
              value={category}
              onChangeText={setCategory}
            />
          </View>
          <TouchableOpacity className="bg-brand-primary rounded-lg py-sm items-center" disabled={adding} onPress={() => void addItem()}>
            {adding ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('common.save')}</Text>}
          </TouchableOpacity>
        </View>
      )}

      {itemsQuery.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#0EA5E9" />
      ) : items.length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('common.notAvailable')}</Text>
      ) : (
        items.map((item) => (
          <View key={item.id} className={`bg-surface-card rounded-xl border border-border p-md mb-sm flex-row items-center ${item.isAvailable ? '' : 'opacity-50'}`}>
            <View className="flex-1">
              <Text className="text-body text-text-primary">{item.name}</Text>
              <Text className="text-caption text-text-tertiary">{item.category ?? '—'}</Text>
              <Text className="text-bodySmall text-brand-primary mt-xs">{formatCurrency(Number(item.price))}</Text>
            </View>
            <TouchableOpacity
              className={`rounded-full px-sm py-xs border ${item.isAvailable ? 'bg-status-success/15 border-status-success/40' : 'bg-surface-input border-border'}`}
              onPress={() => void toggleAvailability(item)}
            >
              <Text className={`text-caption ${item.isAvailable ? 'text-status-success' : 'text-text-tertiary'}`}>
                {item.isAvailable ? t('common.online') : t('common.offline')}
              </Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScrollView>
  );
}
