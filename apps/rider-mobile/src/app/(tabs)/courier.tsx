/**
 * courier.tsx — Rider screen for ADR-0019 intra-city courier (COD)
 *
 * Send a parcel with optional cash-on-delivery; track its status while a
 * courier takes, picks up, and delivers it (polling every 4 s).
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
import { locationUnavailableMessage, useCurrentLocation } from '../../lib/use-current-location';

interface Delivery {
  id: string;
  status: string;
  fare: number;
  codAmount: number | null;
  codCollected: boolean;
  trackingToken: string;
  pickupAddress: string;
  dropoffAddress: string;
  createdAt: string;
}

const STATUS_LABEL: Record<string, string> = {
  REQUESTED: 'Waiting for a courier…',
  ASSIGNED: 'Courier assigned — heading to pickup',
  PICKED_UP: 'Parcel picked up — on the way',
  DELIVERED: 'Delivered ✓',
  CANCELLED: 'Cancelled',
};

export default function CourierScreen() {
  const { t } = useI18n();
  const { coords: riderCoords, status: locationStatus } = useCurrentLocation();
  const locMessage = locationUnavailableMessage(locationStatus);
  const [weight, setWeight] = useState('2');
  const [cod, setCod] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deliveriesQuery = useQuery({
    queryKey: ['my-deliveries'],
    queryFn: async () => {
      const res = await apiRequest<{ deliveries: Delivery[] }>('/deliveries');
      return res.ok ? res.data.deliveries : [];
    },
    refetchInterval: 4000,
  });

  const send = async () => {
    if (!riderCoords) {
      setError(locMessage ?? 'Position introuvable — vérifiez votre GPS.');
      return;
    }
    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      setError('Enter pickup and drop-off addresses.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ delivery: Delivery }>('/deliveries', {
      method: 'POST',
      body: {
        parcelWeightKg: Number(weight) || 1,
        ...(cod ? { codAmount: Number(cod) } : {}),
        pickupLat: riderCoords.latitude,
        pickupLng: riderCoords.longitude,
        pickupAddress: pickupAddress.trim(),
        dropoffLat: riderCoords.latitude,
        dropoffLng: riderCoords.longitude,
        dropoffAddress: dropoffAddress.trim(),
        paymentMethod: 'CASH',
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to create delivery');
      return;
    }
    await deliveriesQuery.refetch();
  };

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('courier.sendParcel')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Intra-city courier with cash-on-delivery. Fare in DA (base 200 + 40/km).
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}
      {locMessage ? (
        <Text className="text-bodySmall text-text-inverse/80 mb-md">{locMessage}</Text>
      ) : null}

      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('courier.parcelDetails')}</Text>
        <View className="flex-row gap-md mb-md">
          <View className="flex-1">
            <Text className="text-caption text-text-tertiary mb-xs">{t('courier.weight')}</Text>
            <TextInput
              className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
              keyboardType="decimal-pad"
              value={weight}
              onChangeText={setWeight}
            />
          </View>
          <View className="flex-1">
            <Text className="text-caption text-text-tertiary mb-xs">{t('courier.codAmount')}</Text>
            <TextInput
              className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
              keyboardType="number-pad"
              placeholder="Optional"
              placeholderTextColor="#8C8294"
              value={cod}
              onChangeText={setCod}
            />
          </View>
        </View>
        <Text className="text-caption text-text-tertiary mb-xs">{t('courier.pickupAddress')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          value={pickupAddress}
          onChangeText={setPickupAddress}
        />
        <Text className="text-caption text-text-tertiary mb-xs">{t('courier.dropoffAddress')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          value={dropoffAddress}
          onChangeText={setDropoffAddress}
        />
        <TouchableOpacity
          className="bg-brand-secondary rounded-lg py-lg items-center"
          onPress={send}
          disabled={busy || !riderCoords}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('courier.request')}</Text>}
        </TouchableOpacity>
      </View>

      <Text className="text-heading3 text-text-inverse mb-md">{t('courier.myDeliveries')}</Text>
      {(deliveriesQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('courier.noDeliveries')}</Text>
      ) : (
        (deliveriesQuery.data ?? []).map((d: Delivery) => (
          <View key={d.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row justify-between mb-xs">
              <Text className="text-body text-text-primary" numberOfLines={1}>
                {d.pickupAddress} → {d.dropoffAddress}
              </Text>
            </View>
            <View className="flex-row items-center mb-xs">
              <Ionicons
                name={d.status === 'DELIVERED' ? 'checkmark-circle' : 'cube-outline'}
                size={16}
                color={d.status === 'DELIVERED' ? '#0E9F7B' : '#FB2576'}
              />
              <Text className="text-bodySmall text-text-secondary ml-sm">
                {STATUS_LABEL[d.status] ?? d.status}
              </Text>
            </View>
            <Text className="text-caption text-text-tertiary">
              Fare {d.fare} DA
              {d.codAmount != null ? ` · COD ${d.codAmount} DA${d.codCollected ? ' collected ✓' : ''}` : ''}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}
