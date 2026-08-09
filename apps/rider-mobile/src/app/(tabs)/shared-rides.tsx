/**
 * shared-rides.tsx — Rider screen for ADR-0018 Shared Rides (Algeria)
 *
 * Taxi-collectif + inter-wilaya seat booking: search corridors by date,
 * browse departures, book seats, track bookings; whole-vehicle gathering
 * booking entry point. Polls every 4 s for departure status changes.
 */

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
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

interface City { id: string; name: string }
interface RideResult {
  id: string;
  mode: string;
  departureAt: string;
  pricePerSeat: number;
  seatsLeft: number;
  minSeatsToDepart: number;
  status: string;
  route?: { name: string; originCityId: string; destinationCityId: string };
}
interface MyBooking {
  id: string;
  seats: number;
  amount: number;
  status: string;
  cashCollectedByDriver: boolean;
  ride: { id: string; departureAt: string; status: string; route?: { name: string } };
}

export default function SharedRidesScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [seats, setSeats] = useState('1');
  const [cities, setCities] = useState<City[]>([]);
  const [fromCityId, setFromCityId] = useState('');
  const [toCityId, setToCityId] = useState('');
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const citiesQuery = useQuery({
    queryKey: ['cities'],
    queryFn: async () => {
      const res = await apiRequest<{ cities: City[] }>('/cities');
      if (res.ok) setCities(res.data.cities);
      return res;
    },
  });

  const ridesQuery = useQuery({
    queryKey: ['shared-rides-search', fromCityId, toCityId, date, seats],
    queryFn: async () => {
      const res = await apiRequest<{ rides: RideResult[] }>(
        `/shared-routes/search?fromCityId=${fromCityId}&toCityId=${toCityId}&date=${date}&seats=${seats}`,
      );
      return res.ok ? res.data.rides : [];
    },
    enabled: searched && !!fromCityId && !!toCityId,
    refetchInterval: 4000,
  });

  const bookingsQuery = useQuery({
    queryKey: ['shared-rides-bookings'],
    queryFn: async () => {
      const res = await apiRequest<{ bookings: MyBooking[] }>('/shared-rides/bookings/mine');
      return res.ok ? res.data.bookings : [];
    },
    refetchInterval: 4000,
  });

  const book = async (ride: RideResult) => {
    setBusy(ride.id);
    setError(null);
    const res = await apiRequest<{ booking: { id: string }; full: boolean }>(
      `/shared-rides/departures/${ride.id}/bookings`,
      { method: 'POST', body: { seats: Number(seats) || 1, paymentMethod: 'CASH' } },
    );
    setBusy(null);
    if (!res.ok) {
      setError(res.error ?? 'Booking failed');
      return;
    }
    await bookingsQuery.refetch();
  };

  const search = () => {
    if (!fromCityId || !toCityId) {
      setError('Select origin and destination cities');
      return;
    }
    setError(null);
    setSearched(true);
  };

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('shared.title')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Collectif lines & inter-wilaya rides — book seats, pay cash on board.
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}

      {/* Search form */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('shared.findRide')}</Text>
        {citiesQuery.isLoading ? (
          <ActivityIndicator size="small" color="#0EA5E9" />
        ) : (
          <>
            <View className="flex-row gap-sm mb-md">
              {cities.map((c) => (
                <TouchableOpacity
                  key={`from-${c.id}`}
                  className={`rounded-md px-md py-sm border ${fromCityId === c.id ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
                  onPress={() => setFromCityId(c.id)}
                >
                  <Text className={`text-bodySmall ${fromCityId === c.id ? 'text-text-inverse' : 'text-text-secondary'}`}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text className="text-caption text-text-tertiary mb-xs">{t('shared.fromTo')}</Text>
            <View className="flex-row gap-sm mb-md">
              {cities.map((c) => (
                <TouchableOpacity
                  key={`to-${c.id}`}
                  className={`rounded-md px-md py-sm border ${toCityId === c.id ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
                  onPress={() => setToCityId(c.id)}
                >
                  <Text className={`text-bodySmall ${toCityId === c.id ? 'text-text-inverse' : 'text-text-secondary'}`}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
        <View className="flex-row gap-md mb-md">
          <TextInput
            className="flex-1 bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
            placeholder="Date (YYYY-MM-DD)"
            placeholderTextColor="#94A3B8"
            value={date}
            onChangeText={setDate}
          />
          <TextInput
            className="w-20 bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
            placeholder="Seats"
            placeholderTextColor="#94A3B8"
            keyboardType="number-pad"
            value={seats}
            onChangeText={setSeats}
          />
        </View>
        <TouchableOpacity className="bg-brand-secondary rounded-lg py-lg items-center" onPress={search}>
          <Text className="text-button text-text-inverse">{t('shared.searchDepartures')}</Text>
        </TouchableOpacity>
      </View>

      {/* Departures section */}
      {searched && (
        <View className="mb-lg">
          <Text className="text-heading3 text-text-inverse mb-md">{t('shared.departures')}</Text>
          {ridesQuery.isFetching && !ridesQuery.data ? (
            <ActivityIndicator size="small" color="#0EA5E9" />
          ) : (ridesQuery.data ?? []).length === 0 ? (
            <Text className="text-body text-text-inverse/70">{t('shared.noDepartures')}</Text>
          ) : (
            (ridesQuery.data ?? []).map((ride) => (
              <View key={ride.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
                <Text className="text-body text-text-primary mb-xs" numberOfLines={1}>
                  {ride.route?.name ?? ride.mode}
                </Text>
                <Text className="text-bodySmall text-text-secondary mb-xs">
                  {new Date(ride.departureAt).toLocaleString()} · {ride.mode}
                </Text>
                <View className="flex-row justify-between mb-md">
                  <Text className="text-heading3 text-text-primary">{ride.pricePerSeat} DA / seat</Text>
                  <Text className="text-bodySmall text-text-secondary">
                    {ride.seatsLeft} left · departs at {ride.minSeatsToDepart}+
                  </Text>
                </View>
                <TouchableOpacity
                  className={`rounded-lg py-md items-center ${ride.seatsLeft > 0 ? 'bg-brand-secondary' : 'bg-surface-input'}`}
                  disabled={ride.seatsLeft === 0 || busy === ride.id}
                  onPress={() => book(ride)}
                >
                  {busy === ride.id ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text className="text-button text-text-inverse">
                      {ride.seatsLeft > 0 ? `Book ${seats} seat(s)` : 'Full'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}

      {/* {t('shared.myBookings')} */}
      <Text className="text-heading3 text-text-inverse mb-md">{t('shared.myBookings')}</Text>
      {(bookingsQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70 mb-lg">{t('shared.noBookings')}</Text>
      ) : (
        (bookingsQuery.data ?? []).map((b) => (
          <View key={b.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row justify-between mb-xs">
              <Text className="text-body text-text-primary">{b.ride?.route?.name ?? 'Shared ride'}</Text>
              <Text className="text-bodySmall text-brand-secondary">{b.status}</Text>
            </View>
            <Text className="text-bodySmall text-text-secondary">
              {new Date(b.ride?.departureAt ?? '').toLocaleString()} · {b.seats} seat(s) · {b.amount} DA
              {b.cashCollectedByDriver ? ' · cash paid ✓' : ''} · ride {b.ride?.status}
            </Text>
          </View>
        ))
      )}

      <TouchableOpacity
        className="bg-surface-input rounded-lg py-lg items-center mt-sm"
        onPress={() => router.back()}
      >
        <Text className="text-button text-brand-secondary">Back</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
