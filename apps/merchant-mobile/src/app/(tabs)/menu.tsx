/**
 * (tabs)/menu.tsx — Merchant menu manager.
 *
 * List items (with availability toggle via PATCH /merchants/me/items/:id),
 * add new items (POST /merchants/me/items), prices in DZD.
 * Localized AR/EN/FR.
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
import type { MerchantItem } from '../../lib/merchant-api';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  useAuroraColors,
} from '../../components/ui';

export default function MerchantMenu() {
  const { t, formatCurrency } = useI18n();
  const colors = useAuroraColors();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [adding, setAdding] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const itemsQuery = useQuery({
    queryKey: ['merchant', 'items'],
    queryFn: async () => {
      const res = await apiRequest<{ merchant: { items: MerchantItem[] } }>('/merchants/me');
      if (!res.ok) throw new Error(res.error ?? 'Could not load the menu');
      return res.data.merchant.items;
    },
    refetchInterval: 10_000,
  });

  const addItem = async () => {
    const priceNum = parseFloat(price);
    if (!name.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      setError(t('merchant.menu.invalid', 'Enter a name and a price greater than zero.'));
      return;
    }
    setAdding(true);
    setError(null);
    const res = await apiRequest('/merchants/me/items', {
      method: 'POST',
      body: {
        name: name.trim(),
        price: priceNum,
        ...(category.trim() ? { category: category.trim() } : {}),
      },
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

  const toggleAvailability = async (item: MerchantItem) => {
    setBusyItemId(item.id);
    setError(null);
    const res = await apiRequest(`/merchants/me/items/${item.id}`, {
      method: 'PATCH',
      body: { isAvailable: !item.isAvailable },
    });
    setBusyItemId(null);
    if (res.ok) await itemsQuery.refetch();
    else setError(res.error ?? 'Failed to update item');
  };

  const items = itemsQuery.data ?? [];

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await itemsQuery.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          tintColor={colors.signal}
        />
      }
    >
      <View className="mb-md flex-row items-center justify-between">
        <Text accessibilityRole="header" className="text-heading2 text-text-primary">
          {t('merchant.menu')}
        </Text>
        <TouchableOpacity
          className="rounded-full bg-brand-primary px-md py-sm"
          style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}
          accessibilityRole="button"
          accessibilityLabel={showForm ? t('common.close') : t('merchant.menu.add', 'Add item')}
          accessibilityState={{ expanded: showForm }}
          onPress={() => setShowForm((value) => !value)}
        >
          <Ionicons name={showForm ? 'close' : 'add'} size={18} color="#ffffff" />
        </TouchableOpacity>
      </View>

      {error !== null && (
        <Text className="mb-md text-bodySmall text-brand-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}

      {showForm && (
        <View className="mb-lg rounded-xl border border-border bg-surface-card p-md">
          <TextInput
            className="mb-sm rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
            placeholder={t('merchant.menu.itemName', 'Item name')}
            placeholderTextColor="#8a7c95"
            accessibilityLabel={t('merchant.menu.itemName', 'Item name')}
            value={name}
            onChangeText={setName}
          />
          <View className="mb-sm flex-row gap-sm">
            <TextInput
              className="flex-1 rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
              placeholder="DA"
              placeholderTextColor="#8a7c95"
              keyboardType="numeric"
              accessibilityLabel={t('merchant.menu.price', 'Price (DZD)')}
              value={price}
              onChangeText={setPrice}
            />
            <TextInput
              className="flex-1 rounded-lg bg-surface-input px-md py-sm text-body text-text-primary"
              placeholder={t('merchant.menu.category', 'Category')}
              placeholderTextColor="#8a7c95"
              accessibilityLabel={t('merchant.menu.category', 'Category')}
              value={category}
              onChangeText={setCategory}
            />
          </View>
          <TouchableOpacity
            className="items-center rounded-lg bg-brand-primary py-sm"
            style={{ minHeight: 44, justifyContent: 'center' }}
            disabled={adding}
            accessibilityRole="button"
            accessibilityLabel={t('common.save')}
            accessibilityState={{ disabled: adding, busy: adding }}
            onPress={() => void addItem()}
          >
            {adding ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text className="text-button text-text-inverse">{t('common.save')}</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {itemsQuery.isLoading ? (
        <LoadingState />
      ) : itemsQuery.isError ? (
        <ErrorState
          message={itemsQuery.error instanceof Error ? itemsQuery.error.message : t('common.error')}
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="restaurant-outline"
          title={t('merchant.menu.empty', 'Your menu is empty')}
          hint={t('merchant.menu.emptyHint', 'Add your first item with the + button above.')}
        />
      ) : (
        items.map((item) => (
          <View
            key={item.id}
            className={`mb-sm flex-row items-center rounded-xl border border-border bg-surface-card p-md ${
              item.isAvailable ? '' : 'opacity-50'
            }`}
          >
            <View className="flex-1">
              <Text className="text-body text-text-primary">{item.name}</Text>
              <Text className="text-caption text-text-tertiary">{item.category ?? '—'}</Text>
              <Text className="mt-xs text-bodySmall text-brand-primary">
                {formatCurrency(Number(item.price))}
              </Text>
            </View>
            <TouchableOpacity
              className={`rounded-full border px-sm py-xs ${
                item.isAvailable
                  ? 'border-status-success bg-surface-input'
                  : 'border-border bg-surface-input'
              }`}
              style={{ minHeight: 44, justifyContent: 'center' }}
              disabled={busyItemId === item.id}
              accessibilityRole="switch"
              accessibilityLabel={item.name}
              accessibilityState={{
                checked: item.isAvailable,
                disabled: busyItemId === item.id,
                busy: busyItemId === item.id,
              }}
              onPress={() => void toggleAvailability(item)}
            >
              {busyItemId === item.id ? (
                <ActivityIndicator size="small" color={colors.signal} />
              ) : (
                <Text
                  className={`text-caption ${
                    item.isAvailable ? 'text-status-success' : 'text-text-tertiary'
                  }`}
                >
                  {item.isAvailable ? t('common.online') : t('common.offline')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScrollView>
  );
}
