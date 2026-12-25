/**
 * LocationSearchSheet.tsx — Location search bottom sheet (template R-007).
 *
 * Full-screen modal used by the booking flow to set pickup and destination.
 * Forward-geocodes the active field via Photon (GET /maps/geocode) with a
 * debounce, and offers recent destinations as a no-typing shortcut. Selecting
 * a result (or a recent) calls onPick with the resolved coordinates.
 */

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { apiRequest } from '../../lib/api-client';

export interface LocationSelection {
  latitude: number;
  longitude: number;
  address: string;
}

export type LocationField = 'pickup' | 'destination' | `stop-${number}`;

/** Parse `stop-N` fields into the stop slot index, or null for pickup/destination. */
export function stopIndexOf(field: LocationField): number | null {
  const m = /^stop-(\d+)$/.exec(field);
  return m ? Number(m[1]) : null;
}

interface GeocodeHit {
  geometry: { type: string; coordinates: [number, number] };
  properties: { name: string; city?: string; state?: string; country?: string };
}

interface GeocodeResponse {
  query: string;
  hits: GeocodeHit[];
}

/** Recent destinations shortcut populated from the rider's own trip history. */

function hitToSelection(hit: GeocodeHit): LocationSelection {
  const [lng, lat] = hit.geometry.coordinates;
  const parts = [hit.properties.name, hit.properties.city, hit.properties.country].filter(
    (p): p is string => Boolean(p),
  );
  return { latitude: lat, longitude: lng, address: parts.join(', ') };
}

interface LocationSearchSheetProps {
  visible: boolean;
  /** Which field is being edited / will receive the next selection. */
  target: LocationField;
  initialPickup: { latitude: number; longitude: number; address?: string } | null;
  initialDestination: { latitude: number; longitude: number; address?: string } | null;
  /** Intermediate multi-stop slots (null = slot being added). */
  initialStops?: Array<{ latitude: number; longitude: number; address?: string } | null>;
  onPick: (field: LocationField, loc: LocationSelection) => void;
  onClose: () => void;
}

export default function LocationSearchSheet({
  visible,
  target,
  initialPickup,
  initialDestination,
  initialStops,
  onPick,
  onClose,
}: LocationSearchSheetProps) {
  const { t } = useI18n();
  const [pickupText, setPickupText] = useState(initialPickup?.address ?? '');
  const [destText, setDestText] = useState(initialDestination?.address ?? '');
  const [stopTexts, setStopTexts] = useState<string[]>([]);
  const [active, setActive] = useState<LocationField>(target);
  const [results, setResults] = useState<LocationSelection[]>([]);
  const [searching, setSearching] = useState(false);
  const [realRecents, setRealRecents] = useState<LocationSelection[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Recent destinations from the rider's own trip history.
  useEffect(() => {
    if (!visible || active !== 'destination' || realRecents.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest<{
          trips: Array<{
            destinationAddress?: string | null;
            destinationLat: number;
            destinationLng: number;
          }>;
        }>('/trips?limit=10');
        if (!res.ok) return;
        const seen = new Set<string>();
        const recents: LocationSelection[] = [];
        for (const trip of res.data.trips ?? []) {
          const address = trip.destinationAddress?.trim();
          if (!address || seen.has(address) || typeof trip.destinationLat !== 'number' || typeof trip.destinationLng !== 'number') continue;
          seen.add(address);
          recents.push({ address, latitude: trip.destinationLat, longitude: trip.destinationLng });
          if (recents.length >= 5) break;
        }
        if (!cancelled) setRealRecents(recents);
      } catch {
        /* no history available */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible, active, realRecents.length]);
  useEffect(() => {
    if (visible) {
      setActive(target);
      setPickupText(initialPickup?.address ?? '');
      setDestText(initialDestination?.address ?? '');
      setStopTexts((initialStops ?? []).map((s) => s?.address ?? ''));
      setResults([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, target]);

  const activeStopIdx = stopIndexOf(active);
  const query =
    active === 'pickup'
      ? pickupText
      : active === 'destination'
        ? destText
        : (activeStopIdx !== null ? (stopTexts[activeStopIdx] ?? '') : '');

  const setStopTextAt = (idx: number, text: string) => {
    setStopTexts((prev) => {
      const next = [...prev];
      next[idx] = text;
      return next;
    });
  };

  // Debounced forward geocode of the active field.
  useEffect(() => {
    if (!visible) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await apiRequest<GeocodeResponse>(
          `/maps/geocode?q=${encodeURIComponent(query.trim())}&limit=6`,
          { method: 'GET' },
        );
        setResults((res.data.hits ?? []).map(hitToSelection));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, active, visible]);

  const handleSelect = (loc: LocationSelection) => {
    if (active === 'pickup') setPickupText(loc.address);
    else if (active === 'destination') setDestText(loc.address);
    else if (activeStopIdx !== null) setStopTextAt(activeStopIdx, loc.address);
    onPick(active, loc);
    // Picking a PICKUP advances to the destination field so the rider flows
    // naturally through the sheet (pickup → destination → dismiss).
    if (active === 'pickup') {
      focusField('destination');
      return;
    }
    // Selecting a destination or stop completes the edit — dismiss the sheet.
    onClose();
  };

  const focusField = (field: LocationField) => {
    setActive(field);
    setResults([]);
  };

  const showRecents = active === 'destination' && query.trim().length < 2;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View className="flex-1 bg-surface-background pt-3xl">
          {/* Header */}
          <View className="flex-row items-center px-lg pb-md">
            <TouchableOpacity
              className="w-10 h-10 rounded-full bg-surface-input items-center justify-center"
              onPress={onClose}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={20} color="#17121C" />
            </TouchableOpacity>
            <Text className="flex-1 ml-md text-heading3 text-text-primary">{t('loc.setLocations')}</Text>
          </View>

          {/* Inputs */}
          <View className="px-lg pb-md">
            <View className="bg-surface-card rounded-lg border border-border p-md">
              <View className="flex-row items-center py-sm">
                <View className="w-6 items-center mr-md">
                  <View className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                </View>
                <TextInput
                  className="flex-1 text-body text-text-primary"
                  placeholder={t('loc.pickupLocation')}
                  placeholderTextColor="#8C8294"
                  value={pickupText}
                  onChangeText={setPickupText}
                  onFocus={() => focusField('pickup')}
                />
              </View>

              <View className="ml-3 border-b border-border" />

              <View className="flex-row items-center py-sm">
                <View className="w-6 items-center mr-md">
                  <View className="w-2.5 h-2.5 rounded-sm bg-brand-danger" />
                </View>
                <TextInput
                  className="flex-1 text-body text-text-primary"
                  placeholder={t('home.whereTo')}
                  placeholderTextColor="#8C8294"
                  value={destText}
                  onChangeText={setDestText}
                  onFocus={() => focusField('destination')}
                />
              </View>

              {/* Intermediate multi-stop rows (up to 2) */}
              {stopTexts.map((text, i) => (
                <View key={`stop-${i}`}>
                  <View className="ml-3 border-b border-border" />
                  <View className="flex-row items-center py-sm">
                    <View className="w-6 items-center mr-md">
                      <View className="w-2.5 h-2.5 rounded-full bg-brand-accent" />
                    </View>
                    <TextInput
                      className="flex-1 text-body text-text-primary"
                      placeholder={`Stop ${i + 1}`}
                      placeholderTextColor="#8C8294"
                      value={text}
                      onChangeText={(v) => setStopTextAt(i, v)}
                      onFocus={() => focusField(`stop-${i}`)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Results */}
          <View className="flex-1 px-lg">
            {searching ? (
              <View className="items-center py-2xl">
                <ActivityIndicator color="#FB2576" />
                <Text className="text-caption text-text-tertiary mt-md">{t('loc.searching')}</Text>
              </View>
            ) : showRecents ? (
              realRecents.length > 0 ? (
                <View>
                  <Text className="text-overline text-text-tertiary mb-sm">{t('loc.recent')}</Text>
                  {realRecents.map((loc) => (
                    <TouchableOpacity
                      key={loc.address}
                      className="flex-row items-center py-md border-b border-border"
                      onPress={() => handleSelect(loc)}
                      activeOpacity={0.7}
                    >
                      <View className="w-9 h-9 rounded-full bg-surface-input items-center justify-center mr-md">
                        <Ionicons name="time-outline" size={18} color="#FB2576" />
                      </View>
                      <Text className="flex-1 text-body text-text-primary" numberOfLines={1}>
                        {loc.address}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View className="items-center py-2xl">
                  <Ionicons name="search-outline" size={32} color="#C9BFC9" />
                  <Text className="text-bodySmall text-text-tertiary mt-md">
                    {t('loc.searchHint')}
                  </Text>
                </View>
              )
            ) : results.length > 0 ? (
              <View>
                {results.map((loc, i) => (
                  <TouchableOpacity
                    key={`${loc.latitude}-${loc.longitude}-${i}`}
                    className="flex-row items-center py-md border-b border-border"
                    onPress={() => handleSelect(loc)}
                    activeOpacity={0.7}
                  >
                    <View className="w-9 h-9 rounded-full bg-surface-input items-center justify-center mr-md">
                      <Ionicons name="location-outline" size={18} color="#FB2576" />
                    </View>
                    <Text className="flex-1 text-body text-text-primary" numberOfLines={2}>
                      {loc.address}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : query.trim().length >= 2 ? (
              <View className="items-center py-2xl">
                <Ionicons name="search-outline" size={32} color="#C9BFC9" />
                <Text className="text-bodySmall text-text-tertiary mt-md">
                  {t('loc.noPlaces')} “{query.trim()}”
                </Text>
              </View>
            ) : (
              <View className="items-center py-2xl">
                <Ionicons name="search-outline" size={32} color="#C9BFC9" />
                <Text className="text-bodySmall text-text-tertiary mt-md">
                  {t('loc.searchHint')}
                </Text>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
