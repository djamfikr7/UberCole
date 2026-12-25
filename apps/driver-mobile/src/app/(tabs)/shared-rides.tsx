/**
 * shared-rides.tsx — Driver screen for ADR-0018 Shared Rides (Algeria)
 *
 * {t('driver.publish')} a collectif route + recurring template, manage departures
 * (bookings, per-rider cash confirmation, start/complete).
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import * as Location from 'expo-location';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../../lib/api-client';
import { useI18n } from '@ubercole/shared';

interface Route { id: string; name: string; mode: string }
interface RideStop { id: string; sequence: number; type: string; address: string }
interface MyRide {
  id: string;
  status: string;
  departureAt: string;
  bookedSeats: number;
  totalSeats: number;
  pricePerSeat: number;
  mode: string;
  route: Route;
  stops: RideStop[];
}
interface Booking {
  id: string;
  seats: number;
  amount: number;
  status: string;
  cashCollectedByDriver: boolean;
  riderId: string;
}

export default function DriverSharedRidesScreen() {
  const { t } = useI18n();
  const [formVisible, setFormVisible] = useState(false);
  const [routeName, setRouteName] = useState('');
  const [seats, setSeats] = useState('4');
  const [price, setPrice] = useState('350');
  const [departureTime, setDepartureTime] = useState('08:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [selectedRide, setSelectedRide] = useState<string | null>(null);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [cityId, setCityId] = useState('');

  // Cities for the route form
  useQuery({
    queryKey: ['driver-cities'],
    queryFn: async () => {
      try {
        const data = await api.get<{ cities: Array<{ id: string; name: string }> }>('/api/v1/cities');
        setCities(data.cities);
        if (!cityId && data.cities.length > 0) setCityId(data.cities[0]?.id ?? '');
      } catch {
        /* ignore */
      }
      return true;
    },
  });

  const ridesQuery = useQuery({
    queryKey: ['driver-shared-rides'],
    queryFn: async () => {
      try {
        const data = await api.get<{ rides: MyRide[] }>('/api/v1/shared-rides/departures/mine');
        return data.rides;
      } catch {
        return [];
      }
    },
    refetchInterval: 4000,
  });

  const bookingsQuery = useQuery({
    queryKey: ['ride-bookings', selectedRide],
    queryFn: async () => {
      if (!selectedRide) return [];
      try {
        const data = await api.get<{ bookings: Booking[] }>(`/api/v1/shared-rides/departures/${selectedRide}/bookings`);
        return data.bookings;
      } catch {
        return [];
      }
    },
    enabled: !!selectedRide,
    refetchInterval: 4000,
  });

  const publish = async () => {
    if (!routeName || !cityId) {
      setError('Route name and city are required');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      // Never send fabricated coordinates: only publish stops from real GPS.
      // Algeria place names stay as display data; positions come from the device.
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setError('Location permission is required to publish a route with stops.');
        setBusy(false);
        return;
      }
      const pos =
        (await Location.getLastKnownPositionAsync().catch(() => null)) ??
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 6000)),
        ]).catch(() => null));
      if (!pos) {
        setError('Position indisponible — activez le GPS pour publier une route.');
        setBusy(false);
        return;
      }
      const stops = [
        { sequence: 0, type: 'PICKUP', lat: pos.coords.latitude, lng: pos.coords.longitude, address: routeName },
        { sequence: 1, type: 'DROPOFF', lat: pos.coords.latitude, lng: pos.coords.longitude, address: routeName },
      ];
      const route = await api.post<{ route: Route }>('/api/v1/shared-routes', {
        mode: 'COLLECTIF',
        originCityId: cityId,
        destinationCityId: cityId,
        name: routeName,
        stops,
      });
      const vehicle = await api.get<{ vehicles?: Array<{ id: string }> }>('/api/v1/drivers/me/vehicles').catch(() => null);
      const vehicleId = vehicle?.vehicles?.[0]?.id;
      if (!vehicleId) {
        throw new Error('No vehicle on your profile');
      }
      await api.post('/api/v1/shared-routes/' + route.route.id + '/templates', {
        vehicleId,
        totalSeats: Number(seats) || 4,
        pricePerSeat: Number(price) || 350,
        minSeatsToDepart: 2,
        frequency: 'DAILY',
        departureTime,
      });
      setInfo('Route + daily template published. Departures materialize automatically (5-min tick).');
      setRouteName('');
      setFormVisible(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Publish failed');
    }
    setBusy(false);
  };

  const act = async (rideId: string, action: 'start' | 'complete') => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/api/v1/shared-rides/departures/${rideId}/${action}`);
      await ridesQuery.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
    setBusy(false);
  };

  const confirmCash = async (rideId: string, bookingId: string) => {
    setBusy(true);
    try {
      await api.post(`/api/v1/shared-rides/departures/${rideId}/bookings/${bookingId}/confirm-cash`);
      await bookingsQuery.refetch();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Confirm failed');
    }
    setBusy(false);
  };

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">Shared Rides</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        {t('driver.publish')} collectif routes, manage seat bookings and cash collection.
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}
      {info ? (
        <View className="bg-status-success/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-success">{info}</Text>
        </View>
      ) : null}

      {/* {t('driver.publish')} form */}
      {formVisible ? (
        <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
          <Text className="text-heading3 text-text-primary mb-md">{t('driver.newCollectif')}</Text>
          <TextInput
            className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
            placeholder="Route name (e.g. Collectif 12: Centre → Bab Ezzouar)"
            placeholderTextColor="#8C8294"
            value={routeName}
            onChangeText={setRouteName}
          />
          <View className="flex-row gap-sm mb-md">
            {cities.map((c) => (
              <TouchableOpacity
                key={c.id}
                className={`rounded-md px-md py-sm border ${cityId === c.id ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
                onPress={() => setCityId(c.id)}
              >
                <Text className={`text-bodySmall ${cityId === c.id ? 'text-text-inverse' : 'text-text-secondary'}`}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View className="flex-row gap-md mb-md">
            <View className="flex-1">
              <Text className="text-caption text-text-tertiary mb-xs">Seats</Text>
              <TextInput
                className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
                keyboardType="number-pad"
                value={seats}
                onChangeText={setSeats}
              />
            </View>
            <View className="flex-1">
              <Text className="text-caption text-text-tertiary mb-xs">{t('driver.perSeat')}</Text>
              <TextInput
                className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
                keyboardType="number-pad"
                value={price}
                onChangeText={setPrice}
              />
            </View>
            <View className="flex-1">
              <Text className="text-caption text-text-tertiary mb-xs">Time</Text>
              <TextInput
                className="bg-surface-input rounded-lg px-md py-lg text-body text-text-primary"
                placeholder="HH:MM"
                placeholderTextColor="#8C8294"
                value={departureTime}
                onChangeText={setDepartureTime}
              />
            </View>
          </View>
          <View className="flex-row gap-md">
            <TouchableOpacity className="flex-1 bg-surface-input rounded-lg py-md items-center" onPress={() => setFormVisible(false)}>
              <Text className="text-button text-text-secondary">{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity className="flex-1 bg-brand-secondary rounded-lg py-md items-center" onPress={publish} disabled={busy}>
              {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('driver.publish')}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity className="bg-brand-secondary rounded-lg py-lg items-center mb-lg" onPress={() => setFormVisible(true)}>
          <Text className="text-button text-text-inverse">{t('driver.publishRoute')}</Text>
        </TouchableOpacity>
      )}

      {/* My departures section */}
      <Text className="text-heading3 text-text-inverse mb-md">{t('driver.myDepartures')}</Text>
      {ridesQuery.isLoading ? (
        <ActivityIndicator size="small" color="#FB2576" />
      ) : (ridesQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('driver.noDepartures')}</Text>
      ) : (
        (ridesQuery.data ?? []).map((ride: MyRide) => {
          const isSelected = selectedRide === ride.id;
          return (
            <View key={ride.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
              <TouchableOpacity onPress={() => setSelectedRide(isSelected ? null : ride.id)}>
                <View className="flex-row justify-between mb-xs">
                  <Text className="text-body text-text-primary" numberOfLines={1}>{ride.route?.name}</Text>
                  <Text className="text-bodySmall text-brand-secondary">{ride.status}</Text>
                </View>
                <Text className="text-caption text-text-tertiary mb-md">
                  {new Date(ride.departureAt).toLocaleString()} · {ride.bookedSeats}/{ride.totalSeats} seats · {ride.pricePerSeat} DA/seat
                </Text>
              </TouchableOpacity>

              {isSelected && (
                <View>
                  {(bookingsQuery.data ?? []).length === 0 ? (
                    <Text className="text-bodySmall text-text-secondary mb-md">{t('driver.noBookings')}</Text>
                  ) : (
                    (bookingsQuery.data ?? []).map((b: Booking) => (
                      <View key={b.id} className="bg-surface-input rounded-lg p-md mb-sm">
                        <View className="flex-row items-center justify-between">
                          <Text className="text-bodySmall text-text-primary">
                            {b.seats} seat(s) · {b.amount} DA · {b.status}
                          </Text>
                          {!b.cashCollectedByDriver ? (
                            <TouchableOpacity
                              className="bg-brand-secondary rounded-md px-md py-sm"
                              onPress={() => confirmCash(ride.id, b.id)}
                              disabled={busy}
                            >
                              <Text className="text-caption text-text-inverse">{t('driver.confirmCash')}</Text>
                            </TouchableOpacity>
                          ) : (
                            <Text className="text-caption text-status-success">{t('driver.cashOK')}</Text>
                          )}
                        </View>
                      </View>
                    ))
                  )}
                  <View className="flex-row gap-md mt-sm">
                    {['PUBLISHED', 'FULL'].includes(ride.status) && (
                      <TouchableOpacity className="flex-1 bg-brand-secondary rounded-lg py-md items-center" onPress={() => act(ride.id, 'start')} disabled={busy}>
                        <Text className="text-button text-text-inverse">{t('driver.depart')}</Text>
                      </TouchableOpacity>
                    )}
                    {ride.status === 'DEPARTED' && (
                      <TouchableOpacity className="flex-1 bg-status-success rounded-lg py-md items-center" onPress={() => act(ride.id, 'complete')} disabled={busy}>
                        <Text className="text-button text-text-inverse">{t('driver.complete')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
