/**
 * food.tsx — Rider screen for ADR-0019 Food Delivery (Algeria COD-first)
 *
 * Browse active merchants, view menus, place orders (total = items + 150 DA
 * delivery fee). Orders create a courier-collected COD delivery automatically.
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { useCurrentLocation } from '../../lib/use-current-location';

interface MerchantItem { id: string; name: string; price: number; category: string | null }
interface Merchant { id: string; name: string; ratingAvg: number; items: MerchantItem[] }
interface OrderResult {
  order: { id: string; total: number; status: string };
  deliveryId: string;
  trackingToken: string;
}

export default function FoodScreen() {
  const { t } = useI18n();
  const [selectedMerchant, setSelectedMerchant] = useState<Merchant | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Real position only for the delivery dropoff (audit 2026-12-23).
  const { coords: riderCoords } = useCurrentLocation();
  const [placed, setPlaced] = useState<OrderResult | null>(null);

  const merchantsQuery = useQuery({
    queryKey: ['merchants'],
    queryFn: async () => {
      const res = await apiRequest<{ merchants: Merchant[] }>('/merchants');
      return res.ok ? res.data.merchants : [];
    },
    refetchInterval: 8000,
  });

  const addToCart = (itemId: string) => {
    setCart((c) => ({ ...c, [itemId]: (c[itemId] ?? 0) + 1 }));
  };
  const removeFromCart = (itemId: string) => {
    setCart((c) => {
      const next = { ...c };
      const qty = (next[itemId] ?? 0) - 1;
      if (qty <= 0) delete next[itemId];
      else next[itemId] = qty;
      return next;
    });
  };

  const cartItems = selectedMerchant
    ? selectedMerchant.items.filter((i) => (cart[i.id] ?? 0) > 0)
    : [];
  const subtotal = cartItems.reduce((sum, i) => sum + i.price * (cart[i.id] ?? 0), 0);
  const total = subtotal > 0 ? subtotal + 150 : 0;

  const placeOrder = async () => {
    if (!selectedMerchant || cartItems.length === 0) return;
    if (!riderCoords) {
      setError('Position introuvable — activez le GPS pour commander.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<OrderResult>(`/merchants/${selectedMerchant.id}/orders`, {
      method: 'POST',
      body: {
        items: cartItems.map((i) => ({ itemId: i.id, qty: cart[i.id] ?? 1 })),
        dropoffLat: riderCoords.latitude,
        dropoffLng: riderCoords.longitude,
        dropoffAddress,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Order failed');
      return;
    }
    setPlaced(res.data);
    setCart({});
  };

  // ─── Order placed view ───
  if (placed) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-20 h-20 rounded-full bg-brand-secondary/20 items-center justify-center mb-lg">
          <Ionicons name="restaurant" size={40} color="#0E9F7B" />
        </View>
        <Text className="text-heading1 text-text-inverse mb-sm">{t('food.orderPlaced')}</Text>
        <Text className="text-body text-text-inverse/80 mb-md text-center">
          {t('order.total')} {placed.order.total} {t('common.dzd')} — {t('food.cashOnDelivery')}.
        </Text>
        <Text className="text-caption text-text-inverse/60 mb-xl">
          Order {placed.order.id} · {t(`order.status.${placed.order.status}`, placed.order.status)}
        </Text>
        <TouchableOpacity
          className="bg-brand-secondary rounded-xl px-xl py-lg"
          onPress={() => {
            setPlaced(null);
            setSelectedMerchant(null);
          }}
        >
          <Text className="text-button text-text-inverse">{t('food.orderAgain')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ─── Menu view ───
  if (selectedMerchant) {
    return (
      <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
        <View className="flex-row items-center mb-md">
          <TouchableOpacity onPress={() => setSelectedMerchant(null)} className="mr-md">
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text className="text-heading2 text-text-inverse flex-1" numberOfLines={1}>
            {selectedMerchant.name}
          </Text>
        </View>

        {error ? (
          <View className="bg-status-error/10 rounded-lg p-md mb-md">
            <Text className="text-bodySmall text-status-error">{error}</Text>
          </View>
        ) : null}

        {selectedMerchant.items.length === 0 ? (
          <Text className="text-body text-text-inverse/70">{t('food.menuEmpty')}</Text>
        ) : (
          selectedMerchant.items.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <View key={item.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 mr-md">
                    <Text className="text-body text-text-primary">{item.name}</Text>
                    <Text className="text-bodySmall text-text-secondary">{item.price} DA</Text>
                  </View>
                  <View className="flex-row items-center gap-md">
                    <TouchableOpacity className="bg-surface-input rounded-md w-9 h-9 items-center justify-center" onPress={() => removeFromCart(item.id)}>
                      <Ionicons name="remove" size={18} color="#FB2576" />
                    </TouchableOpacity>
                    <Text className="text-body text-text-primary w-6 text-center">{qty}</Text>
                    <TouchableOpacity className="bg-brand-secondary rounded-md w-9 h-9 items-center justify-center" onPress={() => addToCart(item.id)}>
                      <Ionicons name="add" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}

        <View className="bg-surface-card rounded-xl p-lg mt-sm border border-border">
          <Text className="text-caption text-text-tertiary mb-xs">{t('food.deliveryAddress')}</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
            value={dropoffAddress}
            onChangeText={setDropoffAddress}
          />
          <View className="flex-row justify-between mb-xs">
            <Text className="text-bodySmall text-text-secondary">{t('order.subtotal')}</Text>
            <Text className="text-bodySmall text-text-primary">{subtotal} DA</Text>
          </View>
          <View className="flex-row justify-between mb-md">
            <Text className="text-bodySmall text-text-secondary">{t('order.deliveryFee')}</Text>
            <Text className="text-bodySmall text-text-primary">{subtotal > 0 ? 150 : 0} DA</Text>
          </View>
          <TouchableOpacity
            className={`rounded-lg py-lg items-center ${cartItems.length > 0 ? 'bg-brand-secondary' : 'bg-surface-input'}`}
            disabled={cartItems.length === 0 || busy}
            onPress={placeOrder}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-button text-text-inverse">
                {t('merchant.order')} · {total} {t('common.dzd')} ({t('food.cashOnDelivery')})
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // ─── Merchant list ───
  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('food.title')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        {t('food.subtitle')}
      </Text>
      {merchantsQuery.isLoading ? (
        <ActivityIndicator size="large" color="#FB2576" />
      ) : (merchantsQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('food.noMerchants')}</Text>
      ) : (
        (merchantsQuery.data ?? []).map((m: Merchant) => (
          <TouchableOpacity
            key={m.id}
            className="bg-surface-card rounded-xl p-lg mb-md border border-border"
            onPress={() => setSelectedMerchant(m)}
            activeOpacity={0.8}
          >
            <View className="flex-row items-center">
              <View className="w-10 h-10 rounded-full bg-brand-primary/10 items-center justify-center mr-md">
                <Ionicons name="restaurant-outline" size={20} color="#FB2576" />
              </View>
              <View className="flex-1">
                <Text className="text-body text-text-primary">{m.name}</Text>
                <Text className="text-caption text-text-tertiary">
                  ⭐ {m.ratingAvg?.toFixed(1) ?? '—'} · {m.items.length} {t('food.itemCount')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#8C8294" />
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
