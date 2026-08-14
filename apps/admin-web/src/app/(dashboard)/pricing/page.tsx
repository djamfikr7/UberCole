'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-006 Pricing & Surge Editor — 1785335023.png
 * Per-vehicle-type fare rules; sliders update the surge cap in real time.
 */

interface PricingRule {
  id: string;
  vehicleType: string;
  baseFare: string; // Decimal → string
  perKmRate: string;
  perMinRate: string;
  minFare: string;
  bookingFee: string;
  cancellationFee: string;
  surgeEnabled: boolean;
  maxSurgeMultiplier: number;
  isActive: boolean;
}

interface RuleForm {
  vehicleType: string;
  baseFare: string;
  perKmRate: string;
  perMinRate: string;
  minFare: string;
  bookingFee: string;
  cancellationFee: string;
  surgeEnabled: boolean;
  maxSurgeMultiplier: number;
}

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'];

const EMPTY_FORM: RuleForm = {
  vehicleType: 'ECONOMY', baseFare: '100', perKmRate: '30', perMinRate: '5',
  minFare: '150', bookingFee: '0', cancellationFee: '50', surgeEnabled: true, maxSurgeMultiplier: 3,
};

function toForm(r: PricingRule): RuleForm {
  return {
    vehicleType: r.vehicleType,
    baseFare: Number(r.baseFare).toString(),
    perKmRate: Number(r.perKmRate).toString(),
    perMinRate: Number(r.perMinRate).toString(),
    minFare: Number(r.minFare).toString(),
    bookingFee: Number(r.bookingFee).toString(),
    cancellationFee: Number(r.cancellationFee).toString(),
    surgeEnabled: r.surgeEnabled,
    maxSurgeMultiplier: r.maxSurgeMultiplier,
  };
}

function money(v: string | number): string {
  return `${Number(v).toFixed(2)} DZD`;
}

export default function PricingPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState<{ id: string | null; form: RuleForm } | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['pricing-rules'],
    queryFn: () => api.get<{ rules: PricingRule[] }>('/api/v1/pricing/rules'),
  });

  const save = useMutation({
    mutationFn: ({ id, form }: { id: string | null; form: RuleForm }) => {
      const body = {
        vehicleType: form.vehicleType,
        baseFare: parseFloat(form.baseFare),
        perKmRate: parseFloat(form.perKmRate),
        perMinRate: parseFloat(form.perMinRate),
        minFare: parseFloat(form.minFare),
        bookingFee: parseFloat(form.bookingFee),
        cancellationFee: parseFloat(form.cancellationFee),
        surgeEnabled: form.surgeEnabled,
        maxSurgeMultiplier: form.maxSurgeMultiplier,
      };
      return id ? api.put(`/api/v1/pricing/rules/${id}`, body) : api.post('/api/v1/pricing/rules', body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pricing-rules'] });
      setEditing(null);
      toast('Pricing rule saved');
    },
    onError: () => toast('Save failed', 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/pricing/rules/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['pricing-rules'] }); toast('Pricing rule deleted'); },
    onError: () => toast('Delete failed', 'error'),
  });

  const rules = data?.rules ?? [];
  const f = editing?.form;

  function setField<K extends keyof RuleForm>(key: K, value: RuleForm[K]) {
    setEditing((prev) => (prev ? { ...prev, form: { ...prev.form, [key]: value } } : prev));
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pricing & Surge</h1>
          <p className="mt-1 text-sm text-slate-500">Fare structure per vehicle type</p>
        </div>
        <Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}>
          <Plus size={14} /> New Rule
        </Button>
      </div>

      {error ? (
        <ErrorState title="Failed to load pricing rules" onRetry={() => refetch()} className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40">
          {isLoading ? (
            <TableSkeleton rows={5} cols={7} />
          ) : rules.length === 0 ? (
            <EmptyState title="No pricing rules" description="Create a rule to define fares." />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR>
                    <TH>Vehicle</TH><TH>Base Fare</TH><TH>Per KM</TH><TH>Per Min</TH>
                    <TH>Min Fare</TH><TH>Cancel Fee</TH><TH>Surge Cap</TH><TH>Status</TH><TH />
                  </TR>
                </THead>
                <TBody>
                  {rules.map((r) => (
                    <TR key={r.id}>
                      <TD><Badge variant="info">{r.vehicleType}</Badge></TD>
                      <TD className="font-medium">{money(r.baseFare)}</TD>
                      <TD>{money(r.perKmRate)}</TD>
                      <TD>{money(r.perMinRate)}</TD>
                      <TD>{money(r.minFare)}</TD>
                      <TD>{money(r.cancellationFee)}</TD>
                      <TD>
                        {r.surgeEnabled ? (
                          <Badge variant="warning">up to {r.maxSurgeMultiplier.toFixed(1)}×</Badge>
                        ) : (
                          <Badge variant="neutral">off</Badge>
                        )}
                      </TD>
                      <TD><Badge variant={r.isActive ? 'success' : 'neutral'}>{r.isActive ? 'Active' : 'Inactive'}</Badge></TD>
                      <TD>
                        <Button size="sm" variant="ghost" onClick={() => setEditing({ id: r.id, form: toForm(r) })} aria-label={`Edit ${r.vehicleType}`}>
                          <Pencil size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${r.vehicleType}`}
                          onClick={() => { if (confirm(`Delete the ${r.vehicleType} pricing rule?`)) remove.mutate(r.id); }}
                          className="text-red-500 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* Editor modal */}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit Rule — ${f?.vehicleType}` : 'New Pricing Rule'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
            <Button size="sm" onClick={() => editing && save.mutate({ id: editing.id, form: editing.form })} disabled={save.isPending}>
              {save.isPending && <Loader2 size={14} className="animate-spin" />} Apply
            </Button>
          </>
        }
      >
        {f && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Vehicle type</label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                value={f.vehicleType}
                onChange={(e) => setField('vehicleType', e.target.value)}
                disabled={!!editing?.id}
              >
                {VEHICLE_TYPES.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {([
                ['baseFare', 'Base Fare'],
                ['perKmRate', 'Per-Kilometre'],
                ['perMinRate', 'Per-Minute'],
                ['minFare', 'Minimum Fare'],
                ['bookingFee', 'Booking Fee'],
                ['cancellationFee', 'Cancellation Fee'],
              ] as [keyof RuleForm, string][]).map(([key, label]) => (
                <div key={key}>
                  <label className="mb-1 block text-xs font-medium text-slate-500">{label} (DZD)</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={f[key] as string}
                    onChange={(e) => setField(key, e.target.value)}
                  />
                </div>
              ))}
            </div>

            {/* Surge cap slider — updates in real time */}
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <div className="mb-2 flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={f.surgeEnabled}
                    onChange={(e) => setField('surgeEnabled', e.target.checked)}
                    className="h-4 w-4 accent-sky-500"
                  />
                  Surge enabled
                </label>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  {f.maxSurgeMultiplier.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="0.1"
                value={f.maxSurgeMultiplier}
                onChange={(e) => setField('maxSurgeMultiplier', parseFloat(e.target.value))}
                disabled={!f.surgeEnabled}
                className="w-full accent-sky-500 disabled:opacity-40"
                aria-label="Maximum surge multiplier"
              />
              <div className="flex justify-between text-xs text-slate-400">
                <span>1.0×</span><span>Max cap</span><span>5.0×</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
