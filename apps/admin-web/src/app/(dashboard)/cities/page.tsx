'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, CardSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * Cities — ADR-0016 First-Class City Model
 * Service cities anchor pricing, promotions, surge zones, and all verticals.
 */

interface City {
  id: string;
  name: string;
  countryCode: string;
  timezone: string;
  currency: string;
  isActive: boolean;
  createdAt?: string;
}

export default function CitiesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('DZ');
  const [timezone, setTimezone] = useState('Africa/Algiers');
  const [currency, setCurrency] = useState('DZD');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-cities'],
    queryFn: () => api.get<{ cities: City[] }>('/api/v1/admin/cities'),
  });

  const create = useMutation({
    mutationFn: (body: { name: string; countryCode: string; timezone: string; currency: string }) =>
      api.post('/api/v1/admin/cities', body),
    onSuccess: () => {
      toast('City created');
      setFormOpen(false);
      setName('');
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: () => toast('Failed to create city', 'error'),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/api/v1/admin/cities/${id}`, { isActive: !isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-cities'] }),
    onError: () => toast('Failed to update city', 'error'),
  });

  const cities = data?.cities ?? [];

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Cities</h1>
          <p className="mt-1 text-sm text-slate-500">
            Service cities anchor pricing, verticals, and rollout (ADR-0016)
          </p>
        </div>
        <button
          onClick={() => setFormOpen((v) => !v)}
          className="flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
        >
          <Plus size={16} /> Add city
        </button>
      </div>

      {formOpen && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="City name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Country code (DZ)"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
            />
            <input
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Currency (DZD)"
              value={currency}
              onChange={(e) => setCurrency(e.target.value.toUpperCase())}
            />
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <button
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600"
            >
              Cancel
            </button>
            <button
              onClick={() => name && create.mutate({ name, countryCode, timezone, currency })}
              disabled={!name || create.isPending}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {create.isPending ? 'Creating…' : 'Create'}
            </button>
          </div>
        </div>
      )}

      {isLoading && <CardSkeleton />}
      {error && <ErrorState title="Failed to load cities" onRetry={() => refetch()} />}
      {!isLoading && !error && cities.length === 0 && (
        <EmptyState icon={<MapPin size={32} />} title="No cities yet" description="Add your first service city." />
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Country</th>
              <th className="px-4 py-3">Timezone</th>
              <th className="px-4 py-3">Currency</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {cities.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium">{c.name}</td>
                <td className="px-4 py-3 text-slate-600">{c.countryCode}</td>
                <td className="px-4 py-3 text-slate-600">{c.timezone}</td>
                <td className="px-4 py-3 text-slate-600">{c.currency}</td>
                <td className="px-4 py-3">
                  <Badge variant={c.isActive ? 'success' : 'neutral'}>{c.isActive ? 'Active' : 'Inactive'}</Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleActive.mutate({ id: c.id, isActive: c.isActive })}
                    className="rounded-md border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:bg-slate-100"
                  >
                    {c.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
