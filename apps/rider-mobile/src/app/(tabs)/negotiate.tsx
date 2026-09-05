/**
 * negotiate.tsx — Rider screen for inDrive-style fare bargaining.
 *
 * Flow:
 *  1. Form: route + vehicle + payment method + offered amount (with the
 *     system floor fetched from GET /negotiation/floor).
 *  2. POST /negotiation/offers → the backend fans the offer out to eligible
 *     drivers (BullMQ worker + Socket.IO bridge).
 *  3. Live responses are polled (GET /negotiation/offers/:id every 3 s —
 *     matches the rider app's no-socket architecture) and rendered as driver
 *     cards; tapping Accept creates the MATCHED trip at the agreed fare.
 */

import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCurrency, useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { useTripStore } from '../../store/trip-store';

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'] as const;
const PAYMENT_METHODS = ['CASH', 'WALLET'] as const;

// Demo defaults (Algiers) — replace with map picks in the full booking flow.
const DEMO_PICKUP = { lat: 36.7538, lng: 3.0588, address: '1 Rue Didouche Mourad, Algiers' };
const DEMO_DROPOFF = { lat: 36.7739, lng: 3.0886, address: 'Bastion 23, Algiers' };

interface FloorResult {
  floorAmount: number;
  algorithmicFare: number;
}

interface OfferDetail {
  offer: {
    id: string;
    status: string;
    expiresAt: string;
    tripId?: string | null;
    offeredAmount: number;
  };
  responses: Array<{
    id: string;
    type: string;
    amount: number;
    status: string;
    respondedAt: string;
    driver: { userId: string; fullName: string; ratingAvg: number; vehicle: string | null } | null;
  }>;
}

interface NegotiationResponse {
  offerId: string;
  floorAmount: number;
  algorithmicFare: number;
  expiresAt: string;
}

export default function NegotiateScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [pickupAddress, setPickupAddress] = useState(DEMO_PICKUP.address);
  const [destinationAddress, setDestinationAddress] = useState(DEMO_DROPOFF.address);
  const [vehicleType, setVehicleType] = useState<(typeof VEHICLE_TYPES)[number]>('ECONOMY');
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>('CASH');
  const [amount, setAmount] = useState('');
  const [floor, setFloor] = useState<FloorResult | null>(null);
  const [checkingFloor, setCheckingFloor] = useState(false);
  const [offer, setOffer] = useState<NegotiationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTripId, setCreatedTripId] = useState<string | null>(null);

  // Live response polling — every 3 s while an offer is open
  const { data: detail, isFetching } = useQuery({
    queryKey: ['negotiation-offer', offer?.offerId],
    queryFn: async () => {
      const res = await apiRequest<OfferDetail>(`/negotiation/offers/${offer?.offerId}`);
      return res.ok ? res.data : null;
    },
    enabled: offer !== null && offer.offerId.length > 0,
    refetchInterval: 3000,
  });

  // Auto-finalize view when the offer closes (accepted / withdrawn / expired)
  useEffect(() => {
    const status = detail?.offer.status;
    if (offer && status && status !== 'OPEN' && !createdTripId) {
      if (status === 'ACCEPTED' && detail?.offer.tripId) {
        setCreatedTripId(detail.offer.tripId);
        // The offer was accepted server-side (driver pick via another client or
        // auto-accept) — seed the trip store so trip-tracking has a tripId.
        const agreedAmount = Number(detail.offer.offeredAmount ?? 0);
        useTripStore.getState().setTrip({
          tripId: detail.offer.tripId,
          status: 'driver_matched',
          pickup: { latitude: DEMO_PICKUP.lat, longitude: DEMO_PICKUP.lng, address: pickupAddress },
          dropoff: { latitude: DEMO_DROPOFF.lat, longitude: DEMO_DROPOFF.lng, address: destinationAddress },
          fareEstimate: {
            currency: 'DZD',
            baseFare: 0,
            distanceFare: 0,
            timeFare: 0,
            surgeMultiplier: 1,
            total: agreedAmount,
            estimatedDuration: 0,
            estimatedDistance: 0,
          },
          createdAt: new Date().toISOString(),
        });
      } else {
        // Expired / withdrawn — return to the form
        setOffer(null);
        setError(status === 'EXPIRED' ? 'Offer expired — no driver responded in time' : 'Offer closed');
      }
    }
  }, [detail?.offer.status, detail?.offer.tripId, offer, createdTripId]);

  const checkFloor = async () => {
    setCheckingFloor(true);
    setError(null);
    const res = await apiRequest<FloorResult>(
      `/negotiation/floor?pickupLat=${DEMO_PICKUP.lat}&pickupLng=${DEMO_PICKUP.lng}` +
        `&destinationLat=${DEMO_DROPOFF.lat}&destinationLng=${DEMO_DROPOFF.lng}&vehicleType=${vehicleType}`,
    );
    setCheckingFloor(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to fetch fare floor');
      return;
    }
    setFloor(res.data);
  };

  const postOffer = async () => {
    const offered = Number(amount);
    if (!offered || offered <= 0) {
      setError('Enter a valid offer amount');
      return;
    }
    if (floor && offered < floor.floorAmount) {
      setError(`Offer must be at least ${formatCurrency(floor.floorAmount, locale)}`);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<NegotiationResponse>('/negotiation/offers', {
      method: 'POST',
      body: {
        pickupLat: DEMO_PICKUP.lat,
        pickupLng: DEMO_PICKUP.lng,
        pickupAddress,
        destinationLat: DEMO_DROPOFF.lat,
        destinationLng: DEMO_DROPOFF.lng,
        destinationAddress,
        vehicleType,
        paymentMethod,
        offeredAmount: offered,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to post offer');
      return;
    }
    setFloor({ floorAmount: res.data.floorAmount, algorithmicFare: res.data.algorithmicFare });
    setOffer(res.data);
  };

  const pickDriver = async (responseId: string) => {
    if (!offer) return;
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ tripId: string; agreedAmount: number; status: string }>(
      `/negotiation/offers/${offer.offerId}/accept`,
      { method: 'POST', body: { responseId } },
    );
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Failed to accept response');
      return;
    }
    setCreatedTripId(res.data.tripId);
    // Seed the trip store so trip-tracking can render the negotiated trip.
    // Without this the screen mounts with tripId=null and bounces home (B4).
    const agreedAmount = Number(res.data.agreedAmount ?? 0);
    useTripStore.getState().setTrip({
      tripId: res.data.tripId,
      status: 'driver_matched',
      pickup: { latitude: DEMO_PICKUP.lat, longitude: DEMO_PICKUP.lng, address: pickupAddress },
      dropoff: { latitude: DEMO_DROPOFF.lat, longitude: DEMO_DROPOFF.lng, address: destinationAddress },
      ...(offer
        ? {
            fareEstimate: {
              currency: 'DZD',
              baseFare: 0,
              distanceFare: 0,
              timeFare: 0,
              surgeMultiplier: 1,
              total: agreedAmount,
              estimatedDuration: 0,
              estimatedDistance: 0,
            },
          }
        : {}),
      createdAt: new Date().toISOString(),
    });
    await queryClient.invalidateQueries({ queryKey: ['negotiation-offer'] });
  };

  const withdraw = async () => {
    if (!offer) return;
    await apiRequest(`/negotiation/offers/${offer.offerId}/withdraw`, { method: 'POST' });
    setOffer(null);
  };

  // ─── Trip created ──────────────────────────────────────────
  if (createdTripId) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-20 h-20 rounded-full bg-brand-secondary/20 items-center justify-center mb-lg">
          <Ionicons name="checkmark-circle" size={48} color="#10B981" />
        </View>
        <Text className="text-heading1 text-text-inverse mb-sm">{t('neg.driverBooked')}</Text>
        <Text className="text-body text-text-inverse/80 mb-xl text-center">
          Your fare was accepted. Track your driver on the trip screen.
        </Text>
        <TouchableOpacity
          className="bg-brand-secondary rounded-xl px-xl py-lg"
          onPress={() => router.push('/(tabs)/trip-tracking')}
        >
          <Text className="text-button text-text-inverse">{t('neg.trackTrip')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ─── Live offer view ───────────────────────────────────────
  if (offer) {
    const open = detail ? detail.offer.status === 'OPEN' : true;
    const responses = (detail?.responses ?? []).filter((r) => r.status === 'PENDING');
    return (
      <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
          <View className="flex-row items-center justify-between mb-sm">
            <View className="flex-row items-center">
              <Ionicons name="pricetag" size={18} color="#0EA5E9" />
              <Text className="text-heading3 text-text-primary ml-sm">{t('neg.offerLive')}</Text>
            </View>
            {isFetching ? <ActivityIndicator size="small" color="#0EA5E9" /> : null}
          </View>
          <Text className="text-bodySmall text-text-secondary mb-xs">
            Offered {formatCurrency(Number(amount), locale)} · {vehicleType} · {paymentMethod}
          </Text>
          <Text className="text-caption text-text-tertiary mb-sm" numberOfLines={1}>
            {pickupAddress} → {destinationAddress}
          </Text>
          {open ? (
            <TouchableOpacity onPress={withdraw} className="self-start">
              <Text className="text-bodySmall text-status-error">{t('neg.withdraw')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text className="text-heading3 text-text-inverse mb-md">
          {responses.length === 0 ? 'Waiting for driver responses…' : 'Drivers who responded'}
        </Text>

        {responses.map((r) => (
          <View key={r.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row items-center mb-sm">
              <View className="w-10 h-10 rounded-full bg-brand-primary/10 items-center justify-center mr-md">
                <Ionicons name="person" size={20} color="#0EA5E9" />
              </View>
              <View className="flex-1">
                <Text className="text-body text-text-primary">
                  {r.driver?.fullName ?? 'Driver'}
                  {r.driver?.ratingAvg != null ? ` · ⭐ ${r.driver.ratingAvg.toFixed(1)}` : ''}
                </Text>
                <Text className="text-caption text-text-tertiary" numberOfLines={1}>
                  {r.driver?.vehicle ?? ''}
                </Text>
              </View>
              <Text className="text-heading3 text-text-primary">
                {r.type === 'COUNTER' ? `$${r.amount.toFixed(2)}` : `$${r.amount.toFixed(2)}`}
              </Text>
            </View>
            <TouchableOpacity
              className="bg-brand-secondary rounded-lg py-md items-center"
              disabled={busy}
              onPress={() => pickDriver(r.id)}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-button text-text-inverse">
                  {r.type === 'COUNTER' ? `Accept ${formatCurrency(r.amount, locale)}` : 'Accept offer'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>
    );
  }

  // ─── Offer form ────────────────────────────────────────────
  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('neg.title')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Set your own price — nearby drivers accept or counter within 60 seconds.
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}

      <View className="bg-surface-card rounded-xl p-lg mb-md border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('neg.route')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          placeholder="Pickup address"
          placeholderTextColor="#94A3B8"
          value={pickupAddress}
          onChangeText={setPickupAddress}
        />
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
          placeholder="Destination address"
          placeholderTextColor="#94A3B8"
          value={destinationAddress}
          onChangeText={setDestinationAddress}
        />
      </View>

      <View className="bg-surface-card rounded-xl p-lg mb-md border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('neg.vehicle')}</Text>
        <View className="flex-row flex-wrap gap-sm">
          {VEHICLE_TYPES.map((vt) => (
            <TouchableOpacity
              key={vt}
              className={`rounded-md px-md py-sm border ${
                vehicleType === vt ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'
              }`}
              onPress={() => setVehicleType(vt)}
            >
              <Text
                className={`text-bodySmall ${
                  vehicleType === vt ? 'text-text-inverse' : 'text-text-secondary'
                }`}
              >
                {vt}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View className="flex-row gap-sm mt-md">
          {PAYMENT_METHODS.map((pm) => (
            <TouchableOpacity
              key={pm}
              className={`rounded-md px-md py-sm border ${
                paymentMethod === pm ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'
              }`}
              onPress={() => setPaymentMethod(pm)}
            >
              <Text
                className={`text-bodySmall ${
                  paymentMethod === pm ? 'text-text-inverse' : 'text-text-secondary'
                }`}
              >
                {pm}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('neg.yourOffer')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          placeholder="Amount in USD"
          placeholderTextColor="#94A3B8"
          keyboardType="decimal-pad"
          value={amount}
          onChangeText={setAmount}
        />
        {floor ? (
          <View className="mb-md">
            <View className="flex-row justify-between mb-xs">
              <Text className="text-bodySmall text-text-secondary">{t('neg.algorithmic')}</Text>
              <Text className="text-bodySmall text-text-primary">{formatCurrency(floor.algorithmicFare, locale)}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text className="text-bodySmall text-text-secondary">{t('neg.minAllowed')}</Text>
              <Text className="text-bodySmall text-text-primary">{formatCurrency(floor.floorAmount, locale)}</Text>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            className="bg-surface-input rounded-lg py-md items-center mb-md"
            onPress={checkFloor}
            disabled={checkingFloor}
          >
            {checkingFloor ? (
              <ActivityIndicator size="small" color="#0EA5E9" />
            ) : (
              <Text className="text-button text-brand-secondary">{t('neg.checkMin')}</Text>
            )}
          </TouchableOpacity>
        )}
        <TouchableOpacity
          className="bg-brand-secondary rounded-lg py-lg items-center"
          onPress={postOffer}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-button text-text-inverse">{t('neg.postOffer')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
