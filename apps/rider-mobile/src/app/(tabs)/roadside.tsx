/**
 * roadside.tsx — Rider screen for ADR-0019 Car Services (Algeria)
 *
 * Request roadside help (tire change, jump start, fuel, lockout, towing,
 * mechanic) from a fixed DZD catalog; track provider assignment/completion.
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

const SERVICE_LABEL: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  TIRE_CHANGE: { label: 'Tire change', icon: 'car-outline' },
  JUMP_START: { label: 'Jump start', icon: 'flash-outline' },
  FUEL_DELIVERY: { label: 'Fuel delivery', icon: 'water-outline' },
  LOCKOUT: { label: 'Lockout help', icon: 'lock-open-outline' },
  TOW_PER_KM: { label: 'Towing', icon: 'trail-sign-outline' },
  MECHANIC_ON_SITE: { label: 'Mobile mechanic', icon: 'build-outline' },
};

const JOB_STATUS: Record<string, string> = {
  REQUESTED: 'Finding a provider…',
  ASSIGNED: 'Provider assigned',
  EN_ROUTE: 'Provider en route',
  ON_SITE: 'Provider on site',
  COMPLETED: 'Completed ✓',
  CANCELLED: 'Cancelled',
};

interface ServiceJob {
  id: string;
  serviceCode: string;
  status: string;
  fare: number | null;
  locationAddress: string;
  createdAt: string;
}

export default function RoadsideScreen() {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Real position only for the service request (audit 2026-12-23).
  const { coords: riderCoords } = useCurrentLocation();

  const jobsQuery = useQuery({
    queryKey: ['my-service-jobs'],
    queryFn: async () => {
      const res = await apiRequest<{ jobs: ServiceJob[] }>('/services/jobs/mine');
      return res.ok ? res.data.jobs : [];
    },
    refetchInterval: 4000,
  });

  const request = async () => {
    if (!selected) return;
    if (!riderCoords) {
      setError('Position introuvable — activez le GPS avant de demander une assistance.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await apiRequest<{ job: ServiceJob }>('/services/jobs', {
      method: 'POST',
      body: {
        serviceCode: selected,
        locationLat: riderCoords.latitude,
        locationLng: riderCoords.longitude,
        locationAddress: address,
        ...(description ? { description } : {}),
        paymentMethod: 'CASH',
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? 'Request failed');
      return;
    }
    setSelected(null);
    setDescription('');
    await jobsQuery.refetch();
  };

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">{t('roadside.title')}</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Towing, tire change, fuel, lockout — providers arrive to you (cash payment).
      </Text>

      {error ? (
        <View className="bg-status-error/10 rounded-lg p-md mb-md">
          <Text className="text-bodySmall text-status-error">{error}</Text>
        </View>
      ) : null}

      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('roadside.whatNeed')}</Text>
        <View className="flex-row flex-wrap gap-sm mb-md">
          {Object.entries(SERVICE_LABEL).map(([code, meta]) => (
            <TouchableOpacity
              key={code}
              className={`flex-row items-center rounded-md px-md py-sm border ${selected === code ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
              onPress={() => setSelected(code)}
            >
              <Ionicons name={meta.icon} size={14} color={selected === code ? '#FFFFFF' : '#FB2576'} />
              <Text className={`text-bodySmall ml-sm ${selected === code ? 'text-text-inverse' : 'text-text-secondary'}`}>
                {meta.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text className="text-caption text-text-tertiary mb-xs">{t('roadside.yourLocation')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          value={address}
          onChangeText={setAddress}
        />
        <Text className="text-caption text-text-tertiary mb-xs">{t('roadside.description')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-lg mb-md text-body text-text-primary"
          placeholder="e.g. flat rear tire, Toyota Corolla"
          placeholderTextColor="#8C8294"
          value={description}
          onChangeText={setDescription}
        />
        <TouchableOpacity
          className={`rounded-lg py-lg items-center ${selected ? 'bg-brand-secondary' : 'bg-surface-input'}`}
          disabled={!selected || busy}
          onPress={request}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">{t('roadside.requestHelp')}</Text>}
        </TouchableOpacity>
      </View>

      <Text className="text-heading3 text-text-inverse mb-md">{t('roadside.myRequests')}</Text>
      {(jobsQuery.data ?? []).length === 0 ? (
        <Text className="text-body text-text-inverse/70">{t('roadside.noRequests')}</Text>
      ) : (
        (jobsQuery.data ?? []).map((j: ServiceJob) => (
          <View key={j.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
            <View className="flex-row items-center justify-between mb-xs">
              <Text className="text-body text-text-primary">
                {SERVICE_LABEL[j.serviceCode]?.label ?? j.serviceCode}
              </Text>
              <Text className="text-bodySmall text-brand-secondary">{JOB_STATUS[j.status] ?? j.status}</Text>
            </View>
            <Text className="text-caption text-text-tertiary">
              {j.locationAddress} · {j.fare != null ? `${j.fare} DA (cash)` : 'price at completion'}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}
