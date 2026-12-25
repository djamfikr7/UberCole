/**
 * (tabs)/saved-places.tsx — R-027 Saved Places.
 *
 * List, add and delete the rider's saved locations (Home, Work, custom).
 * Reached from Settings → Saved places (registered as a hidden tab).
 *
 * Endpoints (relative to /api/v1):
 *   GET    /users/me/saved-places       — { savedPlaces }
 *   POST   /users/me/saved-places       — { label, address, lat, lng }
 *   DELETE /users/me/saved-places/:id   — 204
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
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

interface SavedPlace {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
  createdAt: string;
}

interface NewPlace {
  label: string;
  address: string;
  lat: number;
  lng: number;
}

const QUICK_LABELS = ['Home', 'Work'] as const;

function placeIcon(label: string): keyof typeof Ionicons.glyphMap {
  const normalized = label.trim().toLowerCase();
  if (normalized === 'home') return 'home-outline';
  if (normalized === 'work' || normalized === 'office') return 'briefcase-outline';
  return 'location-outline';
}

function fmtCoord(value: number): string {
  return value.toFixed(5);
}

export default function SavedPlacesScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const qc = useQueryClient();

  // ── Add form state ──────────────────────────────────────────────────
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // ── Delete confirmation state ──────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<SavedPlace | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const placesQuery = useQuery({
    queryKey: ['saved-places'],
    queryFn: async (): Promise<SavedPlace[]> => {
      const res = await apiRequest<{ savedPlaces: SavedPlace[] }>('/users/me/saved-places');
      if (!res.ok) throw new Error(res.error ?? 'Could not load saved places');
      return res.data.savedPlaces ?? [];
    },
  });

  const addPlace = useMutation({
    mutationFn: async (payload: NewPlace) => {
      const res = await apiRequest<{ savedPlace: SavedPlace }>('/users/me/saved-places', {
        method: 'POST',
        body: payload,
      });
      if (!res.ok) throw new Error(res.error ?? 'Could not save this place');
      return res.data.savedPlace;
    },
    onSuccess: () => {
      setLabel('');
      setAddress('');
      setLat('');
      setLng('');
      setFormError(null);
      void qc.invalidateQueries({ queryKey: ['saved-places'] });
    },
    onError: (error: Error) => setFormError(error.message),
  });

  const deletePlace = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest(`/users/me/saved-places/${id}`, {
        method: 'DELETE',
        body: {},
      });
      if (!res.ok) throw new Error(res.error ?? 'Could not delete this place');
    },
    onSuccess: () => {
      setDeleteTarget(null);
      setListError(null);
      void qc.invalidateQueries({ queryKey: ['saved-places'] });
    },
    onError: (error: Error) => {
      setDeleteTarget(null);
      setListError(error.message);
    },
  });

  const onSubmit = () => {
    setFormError(null);

    if (!label.trim()) {
      setFormError('Give this place a label, for example Home or Work.');
      return;
    }
    if (label.trim().length > 50) {
      setFormError('Label must be 50 characters or fewer.');
      return;
    }
    if (address.trim().length < 3) {
      setFormError('Enter a full address (at least 3 characters).');
      return;
    }
    if (address.trim().length > 500) {
      setFormError('Address must be 500 characters or fewer.');
      return;
    }
    if (!lat.trim() || !lng.trim()) {
      setFormError('Enter the latitude and longitude of the address.');
      return;
    }

    const latNum = Number(lat.trim().replace(',', '.'));
    const lngNum = Number(lng.trim().replace(',', '.'));
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90) {
      setFormError('Latitude must be a number between -90 and 90.');
      return;
    }
    if (Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      setFormError('Longitude must be a number between -180 and 180.');
      return;
    }

    addPlace.mutate({
      label: label.trim(),
      address: address.trim(),
      lat: latNum,
      lng: lngNum,
    });
  };

  const places = placesQuery.data ?? [];

  return (
    <View className="flex-1 bg-surface-background">
      {/* Header */}
      <View className="flex-row items-center px-lg pt-14 pb-md bg-surface-card border-b border-border">
        <TouchableOpacity
          onPress={() => router.back()}
          className="mr-md p-xs"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color="#17121C" />
        </TouchableOpacity>
        <Text className="text-heading2 text-text-primary">{t('settings.savedPlaces')}</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={placesQuery.isRefetching}
            onRefresh={() => void placesQuery.refetch()}
            tintColor="#FB2576"
          />
        }
      >
        {/* ── Add form ─────────────────────────────────────────────── */}
        <View className="bg-surface-card rounded-xl border border-border p-lg mb-lg">
          <Text className="text-heading3 text-text-primary mb-md">Add a place</Text>

          <View className="flex-row gap-sm mb-md">
            {QUICK_LABELS.map((quick) => (
              <TouchableOpacity
                key={quick}
                className={`rounded-full px-md py-xs border ${
                  label === quick
                    ? 'bg-brand-primary border-brand-primary'
                    : 'bg-surface-input border-border'
                }`}
                onPress={() => setLabel(quick)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Use ${quick} as the label`}
                accessibilityState={{ selected: label === quick }}
              >
                <Text
                  className={`text-caption font-semibold ${
                    label === quick ? 'text-text-inverse' : 'text-text-primary'
                  }`}
                >
                  {quick}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text className="text-caption text-text-tertiary mb-xs">LABEL</Text>
          <TextInput
            className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border mb-md"
            placeholder="Home, Work, Gym…"
            placeholderTextColor="#8C8294"
            value={label}
            onChangeText={setLabel}
            maxLength={50}
            accessibilityLabel="Place label"
          />

          <Text className="text-caption text-text-tertiary mb-xs">ADDRESS</Text>
          <TextInput
            className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border mb-md"
            placeholder="Street, city"
            placeholderTextColor="#8C8294"
            value={address}
            onChangeText={setAddress}
            accessibilityLabel="Place address"
          />

          <View className="flex-row gap-sm mb-xs">
            <View className="flex-1">
              <Text className="text-caption text-text-tertiary mb-xs">LATITUDE</Text>
              <TextInput
                className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
                placeholder="36.7538"
                placeholderTextColor="#8C8294"
                value={lat}
                onChangeText={setLat}
                keyboardType="numeric"
                accessibilityLabel="Latitude"
              />
            </View>
            <View className="flex-1">
              <Text className="text-caption text-text-tertiary mb-xs">LONGITUDE</Text>
              <TextInput
                className="bg-surface-input rounded-md px-lg py-md text-body text-text-primary border border-border"
                placeholder="3.0588"
                placeholderTextColor="#8C8294"
                value={lng}
                onChangeText={setLng}
                keyboardType="numeric"
                accessibilityLabel="Longitude"
              />
            </View>
          </View>
          <Text className="text-caption text-text-tertiary mb-md">
            Decimal degrees, e.g. 36.7538, 3.0588 for Algiers centre.
          </Text>

          {formError !== null && (
            <Text className="text-bodySmall text-brand-danger mb-md" accessibilityLiveRegion="polite">
              {formError}
            </Text>
          )}

          <TouchableOpacity
            className={`rounded-md py-md items-center ${
              addPlace.isPending ? 'bg-brand-primaryDark' : 'bg-brand-primary'
            }`}
            onPress={onSubmit}
            disabled={addPlace.isPending}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Save place"
            accessibilityState={{ disabled: addPlace.isPending, busy: addPlace.isPending }}
          >
            {addPlace.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-button text-text-inverse">Save place</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* ── List ────────────────────────────────────────────────── */}
        <View className="flex-row items-center justify-between mb-sm">
          <Text className="text-heading3 text-text-primary">Your places</Text>
          {places.length > 0 && (
            <Text className="text-caption text-text-tertiary">{places.length}</Text>
          )}
        </View>

        {listError !== null && (
          <Text className="text-bodySmall text-brand-danger mb-md" accessibilityLiveRegion="polite">
            {listError}
          </Text>
        )}

        {placesQuery.isLoading ? (
          <View className="items-center py-2xl">
            <ActivityIndicator size="large" color="#FB2576" />
            <Text className="text-bodySmall text-text-tertiary mt-md">Loading your places…</Text>
          </View>
        ) : placesQuery.isError ? (
          <View className="items-center bg-surface-card rounded-xl border border-border p-lg">
            <Ionicons name="cloud-offline-outline" size={36} color="#FF5A6E" />
            <Text className="text-body text-text-primary mt-sm text-center">
              Could not load saved places
            </Text>
            <Text className="text-bodySmall text-text-tertiary mt-xs text-center">
              {placesQuery.error instanceof Error
                ? placesQuery.error.message
                : 'Check your connection and try again.'}
            </Text>
            <TouchableOpacity
              className="mt-md rounded-md px-lg py-sm bg-brand-primary"
              onPress={() => void placesQuery.refetch()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading saved places"
            >
              <Text className="text-button text-text-inverse">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : places.length === 0 ? (
          <View className="items-center bg-surface-card rounded-xl border border-border p-lg">
            <Ionicons name="location-outline" size={40} color="#8C8294" />
            <Text className="text-body text-text-secondary mt-sm text-center">
              No saved places yet
            </Text>
            <Text className="text-bodySmall text-text-tertiary mt-xs text-center">
              Add Home and Work above to book rides faster.
            </Text>
          </View>
        ) : (
          places.map((place: SavedPlace) => (
            <View
              key={place.id}
              className="flex-row items-center bg-surface-card rounded-xl border border-border p-md mb-sm"
            >
              <View className="w-10 h-10 rounded-full items-center justify-center bg-surface-input mr-md">
                <Ionicons name={placeIcon(place.label)} size={18} color="#FB2576" />
              </View>
              <View className="flex-1 pr-sm">
                <Text className="text-body text-text-primary font-semibold">{place.label}</Text>
                <Text className="text-bodySmall text-text-tertiary" numberOfLines={2}>
                  {place.address}
                </Text>
                <Text className="text-caption text-text-tertiary mt-xs">
                  {fmtCoord(place.lat)}, {fmtCoord(place.lng)}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setListError(null);
                  setDeleteTarget(place);
                }}
                className="p-sm"
                accessibilityRole="button"
                accessibilityLabel={`Delete ${place.label}`}
              >
                <Ionicons name="trash-outline" size={20} color="#FF5A6E" />
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>

      <ConfirmDialog
        visible={deleteTarget !== null}
        title="Delete this place?"
        message={
          deleteTarget !== null
            ? `"${deleteTarget.label}" will be removed from your saved places.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        pending={deletePlace.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget !== null) deletePlace.mutate(deleteTarget.id);
        }}
      />
    </View>
  );
}
