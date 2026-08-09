/**
 * jobs.tsx — Driver hub for ADR-0019 service jobs: courier/food deliveries
 * and roadside assistance. Take available jobs and advance their lifecycle
 * (assign → pickup → deliver+COD / assign → complete).
 */

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api-client';

interface Delivery {
  id: string;
  serviceType: string;
  status: string;
  fare: number;
  codAmount: number | null;
  pickupAddress: string;
  dropoffAddress: string;
}
interface ServiceJob {
  id: string;
  serviceCode: string;
  status: string;
  fare: number | null;
  locationAddress: string;
}
interface Provider { id: string; type: string; status: string }

export default function DriverJobsScreen() {
  const [tab, setTab] = useState<'DELIVERIES' | 'ROADSIDE'>('DELIVERIES');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // Local progress tracker: jobId → current step (assigned jobs stay visible)
  const [progress, setProgress] = useState<Record<string, { kind: 'DELIVERY' | 'JOB'; step: string }>>({});

  const deliveriesQuery = useQuery({
    queryKey: ['driver-available-deliveries'],
    queryFn: async () => {
      try {
        const data = await api.get<{ deliveries: Delivery[] }>('/api/v1/deliveries/available/list');
        return data.deliveries;
      } catch {
        return [];
      }
    },
    refetchInterval: 4000,
  });

  const providerQuery = useQuery({
    queryKey: ['driver-provider-profile'],
    queryFn: async () => {
      try {
        const data = await api.get<{ provider: Provider | null }>('/api/v1/services/providers/me');
        return data.provider;
      } catch {
        return null;
      }
    },
  });

  const jobsQuery = useQuery({
    queryKey: ['driver-available-jobs'],
    queryFn: async () => {
      try {
        const data = await api.get<{ jobs: ServiceJob[] }>('/api/v1/services/jobs/available/list');
        return data.jobs;
      } catch {
        return [];
      }
    },
    enabled: providerQuery.data?.status === 'ACTIVE',
    refetchInterval: 4000,
  });

  const run = async (fn: () => Promise<void>, successMsg?: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (successMsg) setInfo(successMsg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    }
    setBusy(false);
  };

  const registerProvider = () =>
    run(async () => {
      await api.post('/api/v1/services/providers/register', { type: 'ROADSIDE' });
      await providerQuery.refetch();
    }, 'Registered as roadside provider');

  const takeDelivery = (d: Delivery) =>
    run(async () => {
      await api.post(`/api/v1/deliveries/${d.id}/assign`);
      setProgress((p) => ({ ...p, [d.id]: { kind: 'DELIVERY', step: 'ASSIGNED' } }));
      await deliveriesQuery.refetch();
    }, 'Delivery assigned to you');

  const pickupDelivery = (d: Delivery) =>
    run(async () => {
      await api.post(`/api/v1/deliveries/${d.id}/pickup`);
      setProgress((p) => ({ ...p, [d.id]: { kind: 'DELIVERY', step: 'PICKED_UP' } }));
    }, 'Picked up — head to drop-off');

  const deliverDelivery = (d: Delivery) =>
    run(async () => {
      await api.post(`/api/v1/deliveries/${d.id}/deliver`);
      setProgress((p) => {
        const next = { ...p };
        delete next[d.id];
        return next;
      });
    }, 'Delivered — COD collected ✓');

  const takeJob = (j: ServiceJob) =>
    run(async () => {
      await api.post(`/api/v1/services/jobs/${j.id}/assign`);
      setProgress((p) => ({ ...p, [j.id]: { kind: 'JOB', step: 'ASSIGNED' } }));
      await jobsQuery.refetch();
    }, 'Job assigned to you');

  const completeJob = (j: ServiceJob) =>
    run(async () => {
      await api.post(`/api/v1/services/jobs/${j.id}/complete`);
      setProgress((p) => {
        const next = { ...p };
        delete next[j.id];
        return next;
      });
    }, 'Job completed — collect cash');

  const trackedDeliveries = Object.entries(progress)
    .filter(([, v]) => v.kind === 'DELIVERY')
    .map(([id, v]) => ({ id, step: v.step }));
  const trackedJobs = Object.entries(progress)
    .filter(([, v]) => v.kind === 'JOB')
    .map(([id, v]) => ({ id, step: v.step }));

  return (
    <ScrollView className="flex-1 bg-brand-primary" contentContainerClassName="p-lg">
      <Text className="text-heading1 text-text-inverse mb-sm">Jobs</Text>
      <Text className="text-body text-text-inverse/70 mb-lg">
        Deliveries and roadside assistance — take a job, complete it, collect cash.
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

      {/* Tab switcher */}
      <View className="flex-row gap-sm mb-lg">
        <TouchableOpacity
          className={`flex-1 rounded-lg py-md items-center ${tab === 'DELIVERIES' ? 'bg-brand-secondary' : 'bg-surface-input'}`}
          onPress={() => setTab('DELIVERIES')}
        >
          <Text className={`text-button ${tab === 'DELIVERIES' ? 'text-text-inverse' : 'text-text-secondary'}`}>Deliveries</Text>
        </TouchableOpacity>
        <TouchableOpacity
          className={`flex-1 rounded-lg py-md items-center ${tab === 'ROADSIDE' ? 'bg-brand-secondary' : 'bg-surface-input'}`}
          onPress={() => setTab('ROADSIDE')}
        >
          <Text className={`text-button ${tab === 'ROADSIDE' ? 'text-text-inverse' : 'text-text-secondary'}`}>Roadside</Text>
        </TouchableOpacity>
      </View>

      {tab === 'DELIVERIES' ? (
        <View>
          {/* In-progress deliveries */}
          {trackedDeliveries.length > 0 && (
            <View className="mb-md">
              <Text className="text-heading3 text-text-inverse mb-md">Your deliveries</Text>
              {trackedDeliveries.map((t) => (
                <View key={t.id} className="bg-surface-card rounded-xl p-lg mb-md border-2 border-brand-secondary">
                  <Text className="text-body text-text-primary mb-xs">Delivery {t.id.slice(0, 8)}…</Text>
                  <Text className="text-caption text-text-tertiary mb-md">Step: {t.step}</Text>
                  <View className="flex-row gap-md">
                    {t.step === 'ASSIGNED' && (
                      <TouchableOpacity className="flex-1 bg-brand-secondary rounded-lg py-md items-center" onPress={() => pickupDelivery({ id: t.id } as Delivery)} disabled={busy}>
                        <Text className="text-button text-text-inverse">Pick up</Text>
                      </TouchableOpacity>
                    )}
                    {t.step === 'PICKED_UP' && (
                      <TouchableOpacity className="flex-1 bg-status-success rounded-lg py-md items-center" onPress={() => deliverDelivery({ id: t.id } as Delivery)} disabled={busy}>
                        <Text className="text-button text-text-inverse">Deliver + COD</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}

          <Text className="text-heading3 text-text-inverse mb-md">Available deliveries</Text>
          {deliveriesQuery.isLoading ? (
            <ActivityIndicator size="small" color="#0EA5E9" />
          ) : (deliveriesQuery.data ?? []).length === 0 ? (
            <Text className="text-body text-text-inverse/70">No open deliveries right now.</Text>
          ) : (
            (deliveriesQuery.data ?? []).map((d) => (
              <View key={d.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
                <View className="flex-row items-center mb-xs">
                  <Ionicons name={d.serviceType === 'FOOD' ? 'restaurant-outline' : 'cube-outline'} size={18} color="#0EA5E9" />
                  <Text className="text-body text-text-primary ml-sm">{d.serviceType === 'FOOD' ? 'Food order' : 'Parcel'}</Text>
                </View>
                <Text className="text-bodySmall text-text-secondary mb-xs" numberOfLines={1}>
                  {d.pickupAddress} → {d.dropoffAddress}
                </Text>
                <Text className="text-caption text-text-tertiary mb-md">
                  Fee {d.fare} DA{d.codAmount != null ? ` · collect ${d.codAmount} DA COD` : ''}
                </Text>
                <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={() => takeDelivery(d)} disabled={busy}>
                  {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text className="text-button text-text-inverse">Take delivery</Text>}
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      ) : (
        <View>
          {providerQuery.data?.status !== 'ACTIVE' ? (
            <View className="bg-surface-card rounded-xl p-lg border border-border">
              <Text className="text-body text-text-primary mb-md">
                Register as a roadside provider to see and take assistance jobs.
              </Text>
              <TouchableOpacity className="bg-brand-secondary rounded-lg py-lg items-center" onPress={registerProvider} disabled={busy}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-button text-text-inverse">Register as provider</Text>}
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              {trackedJobs.length > 0 && (
                <View className="mb-md">
                  <Text className="text-heading3 text-text-inverse mb-md">Your jobs</Text>
                  {trackedJobs.map((t) => (
                    <View key={t.id} className="bg-surface-card rounded-xl p-lg mb-md border-2 border-brand-secondary">
                      <Text className="text-body text-text-primary mb-xs">Job {t.id.slice(0, 8)}…</Text>
                      <Text className="text-caption text-text-tertiary mb-md">Step: {t.step}</Text>
                      <TouchableOpacity className="bg-status-success rounded-lg py-md items-center" onPress={() => completeJob({ id: t.id } as ServiceJob)} disabled={busy}>
                        <Text className="text-button text-text-inverse">Complete + collect cash</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <Text className="text-heading3 text-text-inverse mb-md">Available jobs</Text>
              {jobsQuery.isLoading ? (
                <ActivityIndicator size="small" color="#0EA5E9" />
              ) : (jobsQuery.data ?? []).length === 0 ? (
                <Text className="text-body text-text-inverse/70">No open roadside jobs.</Text>
              ) : (
                (jobsQuery.data ?? []).map((j) => (
                  <View key={j.id} className="bg-surface-card rounded-xl p-lg mb-md border border-border">
                    <View className="flex-row items-center mb-xs">
                      <Ionicons name="car-outline" size={18} color="#0EA5E9" />
                      <Text className="text-body text-text-primary ml-sm">{j.serviceCode.replace(/_/g, ' ')}</Text>
                    </View>
                    <Text className="text-bodySmall text-text-secondary mb-xs" numberOfLines={1}>{j.locationAddress}</Text>
                    <Text className="text-caption text-text-tertiary mb-md">
                      {j.fare != null ? `${j.fare} DA (cash)` : 'price at completion'}
                    </Text>
                    <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={() => takeJob(j)} disabled={busy}>
                      {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text className="text-button text-text-inverse">Take job</Text>}
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}
