/**
 * (tabs)/rate-driver.tsx — R-013 Rate Driver.
 *
 * Post-trip driver rating: 5-star score, quick compliment chips and an optional
 * comment. Submits `POST /trips/:id/rate` ({ score, comment }). The compliment
 * chips are folded into the comment text (the API has no separate tags field).
 * Done-view offers wallet-funded tipping via `POST /trips/:id/tip` ({ amount }).
 */

import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Backend shape (GET /trips/:id — just what we need for the driver card)
// ---------------------------------------------------------------------------

interface RateTrip {
  id: string;
  riderRating: number | null;
  driver: {
    id: string;
    ratingAvg: number;
    user: { fullName: string; avatarUrl: string | null } | null;
    activeVehicle: { make: string; model: string; color: string; plateNumber: string } | null;
  } | null;
}

const COMPLIMENTS = [
  'Smooth driving',
  'Friendly',
  'Clean car',
  'On time',
  'Great conversation',
  'Safe & careful',
];

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function RateDriverScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [trip, setTrip] = useState<RateTrip | null>(null);
  const [loading, setLoading] = useState(true);

  const [score, setScore] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const [tipAmount, setTipAmount] = useState('');
  const [tipCustom, setTipCustom] = useState('');
  const [tipSending, setTipSending] = useState(false);
  const [tipSent, setTipSent] = useState<number | null>(null);
  const [tipError, setTipError] = useState('');

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    apiRequest<{ trip: RateTrip }>(`/trips/${id}`)
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.data.trip) {
          setTrip(res.data.trip);
          // Pre-fill if the rider already rated (read-only view).
          if (res.data.trip.riderRating != null) {
            setScore(res.data.trip.riderRating);
            setDone(true);
          }
        } else {
          setError(res.error ?? 'Failed to load trip details');
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load trip details. Check your connection.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const toggleCompliment = (c: string) => {
    setSelected((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const submit = async () => {
    if (!id || score === 0 || submitting) return;
    setSubmitting(true);
    setError('');

    const parts: string[] = [];
    if (selected.length > 0) parts.push(selected.join(', '));
    if (comment.trim() !== '') parts.push(comment.trim());
    const finalComment = parts.length > 0 ? parts.join(' — ') : undefined;

    try {
      const res = await apiRequest(`/trips/${id}/rate`, {
        method: 'POST',
        body: { score, ...(finalComment !== undefined ? { comment: finalComment } : {}) },
      });

      if (res.ok) {
        setDone(true);
      } else if (res.status === 409) {
        setError('You have already rated this trip');
        setDone(true);
      } else {
        setError(res.error ?? 'Failed to submit rating');
      }
    } catch {
      setError('Could not submit rating. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const sendTip = async () => {
    const raw = tipCustom.trim() !== '' ? tipCustom.trim() : tipAmount;
    const amount = Number(raw);
    if (!id || tipSending || tipSent !== null) return;
    if (!Number.isInteger(amount) || amount < 1 || amount > 10000) {
      setTipError('Enter a whole amount between 1 and 10,000 DZD');
      return;
    }
    setTipSending(true);
    setTipError('');
    try {
      const res = await apiRequest(`/trips/${id}/tip`, { method: 'POST', body: { amount } });
      if (res.ok) {
        setTipSent(amount);
      } else if (res.status === 409) {
        setTipSent(amount); // already tipped in a previous session — show as sent
      } else {
        setTipError(
          res.error === 'INSUFFICIENT_WALLET_BALANCE'
            ? 'Insufficient wallet balance for this tip'
            : (res.error ?? 'Failed to send tip'),
        );
      }
    } catch {
      setTipError('Could not send tip. Check your connection and try again.');
    } finally {
      setTipSending(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface-background">
        <ActivityIndicator size="large" color="#FB2576" />
      </View>
    );
  }

  const driver = trip?.driver ?? null;
  const driverName = driver?.user?.fullName ?? 'your driver';
  const vehicle = driver?.activeVehicle;
  const initial = driverName.charAt(0).toUpperCase();

  return (
    <View className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity onPress={() => router.back()} className="mr-md">
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('rate.title')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 48 }} className="px-lg pt-lg">
        {/* Driver card */}
        <View className="items-center mb-lg">
          <View className="w-20 h-20 rounded-full bg-brand-primary/10 items-center justify-center mb-md">
            <Text className="text-display text-brand-primary">{initial}</Text>
          </View>
          <Text className="text-heading3 text-text-primary">{driverName}</Text>
          {vehicle && (
            <Text className="text-bodySmall text-text-secondary mt-xs">
              {vehicle.color} {vehicle.make} {vehicle.model} · {vehicle.plateNumber}
            </Text>
          )}
        </View>

        {done ? (
          <View className="items-center py-2xl">
            <Ionicons name="checkmark-circle" size={64} color="#0E9F7B" />
            <Text className="text-heading3 text-text-primary mt-md">{t('rate.thanks')}</Text>
            <Text className="text-bodySmall text-text-secondary text-center mt-sm mb-lg">
              Your rating helps keep UberCole great for everyone.
            </Text>
            {/* Tip block — chip values mirror backend TIP_CHIPS_DZD in payments.service.ts */}
            <View className="w-full bg-surface-card rounded-lg p-md mb-lg border border-border">
              <Text className="text-button text-text-primary text-center mb-sm">
                Add a tip (100% goes to your driver)
              </Text>
              {tipSent !== null ? (
                <View className="flex-row items-center justify-center">
                  <Ionicons name="checkmark-circle" size={20} color="#0E9F7B" />
                  <Text className="text-bodySmall text-text-primary ml-xs">
                    Tip sent: {tipSent} DZD
                  </Text>
                </View>
              ) : (
                <>
                  <View className="flex-row justify-center mb-sm">
                    {[50, 100, 200].map((chip) => {
                      const active = tipAmount === String(chip);
                      return (
                        <TouchableOpacity
                          key={chip}
                          onPress={() => {
                            setTipAmount(String(chip));
                            setTipCustom('');
                          }}
                          className={`px-md py-sm rounded-full mx-xs border ${
                            active
                              ? 'bg-brand-primary border-brand-primary'
                              : 'bg-surface-background border-border'
                          }`}
                        >
                          <Text
                            className={`text-bodySmall ${active ? 'text-text-inverse' : 'text-text-secondary'}`}
                          >
                            {chip}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <View className="bg-surface-input rounded-lg px-md py-sm mb-sm">
                    <TextInput
                      className="text-body text-text-primary text-center"
                      placeholder="Custom amount (DZD)"
                      placeholderTextColor="#8C8294"
                      value={tipCustom}
                      onChangeText={(v) => {
                        setTipCustom(v);
                        setTipAmount('');
                      }}
                      keyboardType="numeric"
                      maxLength={5}
                    />
                  </View>
                  {tipError !== '' && (
                    <Text className="text-bodySmall text-brand-danger text-center mb-sm">
                      {tipError}
                    </Text>
                  )}
                  <TouchableOpacity
                    className={`rounded-lg py-md items-center ${
                      tipSending || (tipCustom.trim() === '' && tipAmount === '')
                        ? 'bg-surface-input'
                        : 'bg-brand-primary'
                    }`}
                    onPress={sendTip}
                    disabled={
                      tipSending ||
                      tipSent !== null ||
                      (tipCustom.trim() === '' && tipAmount === '')
                    }
                  >
                    {tipSending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text
                        className={`text-button ${
                          tipCustom.trim() === '' && tipAmount === ''
                            ? 'text-text-disabled'
                            : 'text-text-inverse'
                        }`}
                      >
                        Send tip
                      </Text>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
            <TouchableOpacity
              className="bg-brand-primary rounded-lg px-2xl py-md"
              onPress={() => router.replace('/(tabs)/home')}
            >
              <Text className="text-button text-text-inverse">Done</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Stars */}
            <Text className="text-button text-text-primary text-center mb-md">{t('rate.howWas')}</Text>
            <View className="flex-row justify-center mb-lg">
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setScore(s)} className="px-xs">
                  <Ionicons name={s <= score ? 'star' : 'star-outline'} size={40} color="#FFB020" />
                </TouchableOpacity>
              ))}
            </View>

            {/* Compliment chips */}
            <Text className="text-overline text-text-tertiary mb-sm">{t('rate.compliments')}</Text>
            <View className="flex-row flex-wrap mb-lg">
              {COMPLIMENTS.map((c) => {
                const active = selected.includes(c);
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => toggleCompliment(c)}
                    className={`px-md py-sm rounded-full mr-sm mb-sm border ${
                      active
                        ? 'bg-brand-primary border-brand-primary'
                        : 'bg-surface-card border-border'
                    }`}
                  >
                    <Text className={`text-bodySmall ${active ? 'text-text-inverse' : 'text-text-secondary'}`}>
                      {c}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Comment */}
            <Text className="text-overline text-text-tertiary mb-sm">{t('rate.comment')}</Text>
            <View className="bg-surface-input rounded-lg p-md mb-md">
              <TextInput
                className="text-body text-text-primary"
                style={{ minHeight: 80, textAlignVertical: 'top' }}
                placeholder="Share more about your ride…"
                placeholderTextColor="#8C8294"
                value={comment}
                onChangeText={setComment}
                multiline
                maxLength={500}
              />
            </View>

            {error !== '' && (
              <Text className="text-bodySmall text-brand-danger text-center mb-md">{error}</Text>
            )}

            <TouchableOpacity
              className={`rounded-lg py-lg items-center ${
                score === 0 ? 'bg-surface-input' : 'bg-brand-primary'
              }`}
              onPress={submit}
              disabled={score === 0 || submitting}
            >
              <Text className={`text-button ${score === 0 ? 'text-text-disabled' : 'text-text-inverse'}`}>
                {submitting ? 'Submitting…' : 'Submit rating'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity className="py-lg items-center" onPress={() => router.replace('/(tabs)/home')}>
              <Text className="text-button text-text-tertiary">Skip</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}
