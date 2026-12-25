/**
 * grocery.tsx — Grocery delivery vertical (P03/P07).
 *
 * Browse GROCERY merchants, pick items, choose a pickup slot (capacity-checked
 * on the backend), and place a COD order. Localized (AR/EN/FR) with DZD pricing.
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

interface GroceryItem { id: string; name: string; price: number; category: string | null; isAvailable?: boolean }
interface GrocerySlot { id: string; day: number; startMin: number; endMin: number; capacity: number; booked?: number; isActive?: boolean }
interface GroceryMerchant { id: string; name: string; ratingAvg: number; items: GroceryItem[]; slots?: GrocerySlot[] }

const DELIVERY_FEE_DZD = 150;

function slotLabel(slot: GrocerySlot): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(slot.startMin / 60))}:${pad(slot.startMin % 60)} – ${pad(Math.floor(slot.endMin / 60))}:${pad(slot.endMin % 60)}`;
}

export default function GroceryScreen() {
  const { t, formatCurrency, formatTime } = useI18n();
  const [selectedMerchant, setSelectedMerchant] = useState<GroceryMerchant | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<GrocerySlot | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Real position only for the delivery dropoff (audit 2026-12-23).
  const { coords: riderCoords } = useCurrentLocation();
  const [placed, setPlaced] = useState<{ order: { id: string; total: number; status: string; pickupWindow?: { start?: string; end?: string } | null } } | null>(null);

  const merchantsQuery = useQuery({
    queryKey: ['merchants', 'grocery'],
    queryFn: async () => {
      const res = await apiRequest<{ merchants: GroceryMerchant[] }>('/merchants?kind=GROCERY');
      return res.ok ? res.data.merchants : [];
    },
    refetchInterval: 10000,
  });

  const openMerchant = async (merchant: GroceryMerchant) => {
    // Fresh fetch includes slots (with booked counts for capacity UX)
    const res = await apiRequest<{ merchant: GroceryMerchant }>(`/merchants/${merchant.id}`);
    if (res.ok) {
      setSelectedMerchant(res.data.merchant);
      setSelectedSlot(null);
      setError(null);
    } else {
      setError(res.error ?? 'Failed to open store');
    }
  };

  const addToCart = (itemId: string) => setCart((c) => ({ ...c, [itemId]: (c[itemId] ?? 0) + 1 }));
  const removeFromCart = (itemId: string) =>
    setCart((c) => {
      const next = { ...c };
      const qty = (next[itemId] ?? 0) - 1;
      if (qty <= 0) delete next[itemId];
      else next[itemId] = qty;
      return next;
    });

  const cartItems = selectedMerchant ? selectedMerchant.items.filter((i) => (cart[i.id] ?? 0) > 0) : [];
  const subtotal = cartItems.reduce((sum, i) => sum + i.price * (cart[i.id] ?? 0), 0);
  const total = subtotal > 0 ? subtotal + DELIVERY_FEE_DZD : 0;

  const placeOrder = async () => {
    if (!selectedMerchant || cartItems.length === 0 || !selectedSlot) return;
    if (!riderCoords) {
      setError('Position introuvable — activez le GPS pour commander.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ order: { id: string; total: number; status: string; pickupWindow?: unknown } }>(
      `/merchants/${selectedMerchant.id}/orders`,
      {
        method: 'POST',
        body: {
          items: cartItems.map((i) => ({ itemId: i.id, qty: cart[i.id] ?? 1 })),
          dropoffLat: riderCoords.latitude,
          dropoffLng: riderCoords.longitude,
          dropoffAddress,
          slotId: selectedSlot.id,
        },
      },
    );
    setBusy(false);
    if (!res.ok) {
      // Localize known backend codes (SLOT_FULL etc.)
      const code = (res.data as { error?: string }).error;
      setError(t(`error.${code ?? ''}`) !== `error.${code ?? ''}` ? t(`error.${code ?? ''}`) : (res.error ?? 'Order failed'));
      return;
    }
    setPlaced(res.data as never);
    setCart({});
  };

  // ─── Order placed view ─────────────────────────────────────────────
  if (placed) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-20 h-20 rounded-full bg-brand-secondary/20 items-center justify-center mb-lg">
          <Ionicons name="basket" size={40} color="#0E9F7B" />
        </View>
        <Text className="text-heading1 text-text-inverse mb-sm">{t('order.created')}</Text>
        <Text className="text-body text-text-inverse/80 mb-md text-center">
          {t('order.total')} {formatCurrency(placed.order.total)} — {t('payment.cash')}
        </Text>
        {placed.order.pickupWindow && (
          <Text className="text-caption text-text-inverse/60 mb-xl">
            {t('order.pickupWindow')}: {formatTime((placed.order.pickupWindow as { start?: string }).start ?? new Date().toISOString())}
          </Text>
        )}
        <Text className="text-caption text-text-inverse/60 mb-xl">
          {t(`order.status.${placed.order.status}`, placed.order.status)} · {placed.order.id}
        </Text>
        <TouchableOpacity
          className="bg-surface-card rounded-lg px-xl py-md"
          onPress={() => setPlaced(null)}
        >
          <Text className="text-button text-brand-primary">{t('common.close')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ─── Store browsing view ────────────────────────────────────────────
  if (selectedMerchant) {
    const slots = selectedMerchant.slots ?? [];
    return (
      <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 52, paddingBottom: 40 }}>
        <View className="flex-row items-center mb-md">
          <TouchableOpacity onPress={() => setSelectedMerchant(null)} className="mr-sm p-xs">
            <Ionicons name="arrow-back" size={22} color="#17121C" />
          </TouchableOpacity>
          <Text className="text-heading2 text-text-primary flex-1">{selectedMerchant.name}</Text>
          <View className="flex-row items-center">
            <Ionicons name="star" size={14} color="#FFB020" />
            <Text className="text-bodySmall text-text-secondary ml-xs">{selectedMerchant.ratingAvg?.toFixed(1)}</Text>
          </View>
        </View>

        {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}

        {/* Pickup slots */}
        <Text className="text-heading3 text-text-primary mb-sm">{t('merchant.slots')}</Text>
        {slots.length === 0 ? (
          <Text className="text-bodySmall text-text-tertiary mb-md">{t('common.notAvailable')}</Text>
        ) : (
          <View className="flex-row flex-wrap gap-sm mb-lg">
            {slots.map((s) => {
              const full = (s.booked ?? 0) >= s.capacity;
              const active = selectedSlot?.id === s.id;
              return (
                <TouchableOpacity
                  key={s.id}
                  disabled={full}
                  onPress={() => setSelectedSlot(s)}
                  className={`rounded-lg px-md py-sm border ${
                    active ? 'bg-brand-primary border-brand-primary' : full ? 'bg-surface-input border-border opacity-50' : 'bg-surface-card border-border'
                  }`}
                >
                  <Text className={`text-bodySmall ${active ? 'text-text-inverse' : 'text-text-primary'}`}>{slotLabel(s)}</Text>
                  <Text className={`text-caption ${active ? 'text-text-inverse/70' : 'text-text-tertiary'}`}>
                    {full ? t('merchant.slot.full') : `${s.capacity - (s.booked ?? 0)} ${t('merchant.slot.capacity')}`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Items */}
        <Text className="text-heading3 text-text-primary mb-sm">{t('merchant.menu')}</Text>
        {selectedMerchant.items.length === 0 ? (
          <Text className="text-bodySmall text-text-tertiary">{t('common.notAvailable')}</Text>
        ) : (
          selectedMerchant.items.map((item) => {
            const qty = cart[item.id] ?? 0;
            return (
              <View key={item.id} className="bg-surface-card rounded-xl p-md mb-sm border border-border flex-row items-center">
                <View className="flex-1">
                  <Text className="text-body text-text-primary">{item.name}</Text>
                  {item.category != null && <Text className="text-caption text-text-tertiary">{item.category}</Text>}
                  <Text className="text-bodySmall text-brand-primary mt-xs">{formatCurrency(Number(item.price))}</Text>
                </View>
                <View className="flex-row items-center">
                  {qty > 0 && (
                    <>
                      <TouchableOpacity onPress={() => removeFromCart(item.id)} className="w-8 h-8 rounded-full bg-surface-input items-center justify-center">
                        <Ionicons name="remove" size={16} color="#675D6D" />
                      </TouchableOpacity>
                      <Text className="text-body text-text-primary mx-sm">{qty}</Text>
                    </>
                  )}
                  <TouchableOpacity onPress={() => addToCart(item.id)} className="w-8 h-8 rounded-full bg-brand-primary items-center justify-center">
                    <Ionicons name="add" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Checkout bar */}
        {cartItems.length > 0 && (
          <View className="bg-surface-card rounded-xl border border-border p-md mt-lg">
            <View className="flex-row justify-between mb-xs">
              <Text className="text-bodySmall text-text-secondary">{t('order.subtotal')}</Text>
              <Text className="text-bodySmall text-text-primary">{formatCurrency(subtotal)}</Text>
            </View>
            <View className="flex-row justify-between mb-sm">
              <Text className="text-bodySmall text-text-secondary">{t('order.deliveryFee')}</Text>
              <Text className="text-bodySmall text-text-primary">{formatCurrency(DELIVERY_FEE_DZD)}</Text>
            </View>
            <TextInput
              className="bg-surface-input rounded-lg px-md py-sm text-body text-text-primary mb-sm"
              placeholder={t('trip.destination')}
              placeholderTextColor="#8C8294"
              value={dropoffAddress}
              onChangeText={setDropoffAddress}
            />
            <TouchableOpacity
              className="rounded-lg py-md items-center bg-brand-primary"
              disabled={busy || !selectedSlot}
              onPress={() => void placeOrder()}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-button text-text-inverse">
                  {t('merchant.order')} · {formatCurrency(total)}
                </Text>
              )}
            </TouchableOpacity>
            {!selectedSlot && <Text className="text-caption text-text-tertiary text-center mt-sm">{t('merchant.slots')} *</Text>}
          </View>
        )}
      </ScrollView>
    );
  }

  // ─── Store list view ─────────────────────────────────────────────────
  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading2 text-text-primary mb-md">{t('grocery.title')}</Text>
      {error !== null && <Text className="text-bodySmall text-brand-danger mb-md">{error}</Text>}
      {merchantsQuery.isLoading ? (
        <ActivityIndicator className="mt-xl" color="#FB2576" />
      ) : (merchantsQuery.data ?? []).length === 0 ? (
        <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('common.notAvailable')}</Text>
      ) : (
        (merchantsQuery.data ?? []).map((m: GroceryMerchant) => (
          <TouchableOpacity
            key={m.id}
            className="bg-surface-card rounded-xl border border-border p-md mb-sm flex-row items-center"
            onPress={() => void openMerchant(m)}
          >
            <View className="w-12 h-12 rounded-full bg-brand-secondary/15 items-center justify-center mr-md">
              <Ionicons name="basket-outline" size={22} color="#0E9F7B" />
            </View>
            <View className="flex-1">
              <Text className="text-body text-text-primary">{m.name}</Text>
              <View className="flex-row items-center mt-xs">
                <Ionicons name="star" size={12} color="#FFB020" />
                <Text className="text-caption text-text-secondary ml-xs">{m.ratingAvg?.toFixed(1)}</Text>
                <Text className="text-caption text-text-tertiary ml-md">{m.items?.length ?? 0} {t('merchant.menu')}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#8C8294" />
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}
