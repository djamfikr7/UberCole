/**
 * negotiation-offer.tsx — Driver screen for inDrive-style fare offers.
 *
 * Shows the incoming negotiation:offer payload (from the socket store) with
 * Accept (offered amount) / Counter (own price) / Decline actions. When the
 * rider picks this driver, `negotiation:chosen` sets chosenTripId and the
 * driver can jump to the active trip screen.
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { useDriverStore } from '../../store/driver-store';

export default function NegotiationOfferScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const negotiationOffer = useDriverStore((s) => s.negotiationOffer);
  const chosenTripId = useDriverStore((s) => s.chosenTripId);
  const respondToNegotiation = useDriverStore((s) => s.respondToNegotiation);
  const declineNegotiation = useDriverStore((s) => s.declineNegotiation);
  const serverStatusOverride = useDriverStore((s) => s.serverStatusOverride);
  const [counterAmount, setCounterAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // F14: when the chosen trip completes/cancels, clear chosenTripId so no
  // zombie "You were chosen" card remains on the negotiation screen.
  useEffect(() => {
    const status = serverStatusOverride?.status;
    if (
      chosenTripId &&
      status &&
      (status === 'COMPLETED' || status.startsWith('CANCELLED_'))
    ) {
      useDriverStore.setState({ chosenTripId: null, negotiationOffer: null });
    }
  }, [chosenTripId, serverStatusOverride]);

  // Rider picked this driver → trip already exists in MATCHED state
  if (chosenTripId) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-20 h-20 rounded-full bg-brand-secondary/20 items-center justify-center mb-lg">
          <Ionicons name="checkmark-circle" size={48} color="#0E9F7B" />
        </View>
        <Text className="text-heading1 text-text-inverse mb-sm">{t('driver.youChosen')}</Text>
        <Text className="text-body text-text-inverse/80 mb-xl text-center">
          The rider accepted your fare. Trip is assigned — head to the pickup.
        </Text>
        <TouchableOpacity
          className="bg-brand-secondary rounded-xl px-xl py-lg"
          onPress={() => router.push('/(tabs)/active-trip')}
        >
          <Text className="text-button text-text-inverse">{t('driver.viewTrip')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!negotiationOffer) {
    return (
      <View className="flex-1 bg-brand-primary items-center justify-center p-lg">
        <View className="w-16 h-16 rounded-full bg-surface-input items-center justify-center mb-md">
          <Ionicons name="pricetag-outline" size={28} color="#FB2576" />
        </View>
        <Text className="text-heading2 text-text-inverse mb-sm">{t('driver.waitingOffers')}</Text>
        <Text className="text-body text-text-inverse/70 text-center">
          When a rider posts a fare offer in your area, it appears here. Accept
          the offered fare or send a counter-offer.
        </Text>
      </View>
    );
  }

  const offered = Number(negotiationOffer.offeredAmount ?? 0);
  const floor = Number(negotiationOffer.floorAmount ?? 0);

  const handleAccept = async () => {
    setBusy(true);
    setError(null);
    try {
      await respondToNegotiation(negotiationOffer.offerId, 'ACCEPT');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not accept offer');
    } finally {
      setBusy(false);
    }
  };

  const handleCounter = async () => {
    const amount = Number(counterAmount);
    if (!amount || amount <= 0) {
      setError('Enter a valid counter amount');
      return;
    }
    if (amount < floor) {
      setError(`Counter must be at least $${floor.toFixed(2)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await respondToNegotiation(negotiationOffer.offerId, 'COUNTER', amount);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send counter-offer');
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = () => {
    declineNegotiation();
    setCounterAmount('');
    setError(null);
  };

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <View className="bg-surface-card rounded-xl p-lg border border-border">
        <View className="flex-row items-center mb-md">
          <Ionicons name="pricetag" size={18} color="#FB2576" />
          <Text className="text-heading3 text-text-primary ml-sm">Fare offer</Text>
        </View>

        <View className="flex-row items-center mb-md">
          <Ionicons name="arrow-up-circle" size={16} color="#0E9F7B" />
          <Text className="flex-1 text-body text-text-primary ml-sm" numberOfLines={1}>
            {negotiationOffer.pickupAddress ?? 'Pickup'}
          </Text>
        </View>
        <View className="flex-row items-center mb-lg">
          <Ionicons name="arrow-down-circle" size={16} color="#FF5A6E" />
          <Text className="flex-1 text-body text-text-primary ml-sm" numberOfLines={1}>
            {negotiationOffer.destinationAddress ?? 'Destination'}
          </Text>
        </View>

        <View className="flex-row justify-between mb-xs">
          <Text className="text-bodySmall text-text-secondary">{t('driver.offeredFare')}</Text>
          <Text className="text-heading3 text-text-primary">${offered.toFixed(2)}</Text>
        </View>
        <View className="flex-row justify-between mb-md">
          <Text className="text-bodySmall text-text-secondary">{t('neg.minAllowed')}</Text>
          <Text className="text-bodySmall text-text-secondary">${floor.toFixed(2)}</Text>
        </View>
        <Text className="text-caption text-text-tertiary mb-lg">
          {negotiationOffer.vehicleType ?? 'ECONOMY'} ·{' '}
          {negotiationOffer.paymentMethod ?? 'CASH'}
        </Text>

        {error ? (
          <Text className="text-bodySmall text-status-error mb-md">{error}</Text>
        ) : null}

        <TouchableOpacity
          className="bg-brand-secondary rounded-lg py-lg items-center mb-md"
          onPress={handleAccept}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-button text-text-inverse">Accept ${offered.toFixed(2)}</Text>
          )}
        </TouchableOpacity>

        <View className="flex-row items-center gap-md">
          <TextInput
            className="flex-1 bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
            placeholder={`Counter (min $${floor.toFixed(2)})`}
            placeholderTextColor="#8C8294"
            keyboardType="decimal-pad"
            value={counterAmount}
            onChangeText={setCounterAmount}
          />
          <TouchableOpacity
            className="bg-surface-input rounded-lg px-lg py-lg items-center"
            onPress={handleCounter}
            disabled={busy}
          >
            <Text className="text-button text-brand-secondary">{t('driver.counter')}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          className="rounded-lg py-md items-center mt-md bg-brand-danger/10"
          onPress={handleDecline}
          disabled={busy}
        >
          <Text className="text-button text-brand-danger">Decline</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}
