'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Gift, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-009 Promotion Management — 1785335023.png
 * Promo code CRUD with usage tracking, validity window, vehicle restrictions.
 */

interface Promotion {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_RIDE';
  value: number;
  maxDiscount: string | null; // Decimal → string
  maxUses: number;
  usesCount: number;
  perUserLimit: number;
  validFrom: string;
  validTo: string;
  isActive: boolean;
  applicableVehicleTypes: string[];
  minTripFare: string | null;
  createdAt: string;
}

interface PromoForm {
  code: string;
  type: 'PERCENTAGE' | 'FIXED' | 'FREE_RIDE';
  value: string;
  maxDiscount: string;
  maxUses: string;
  perUserLimit: string;
  minTripFare: string;
  validFrom: string; // yyyy-mm-dd
  validTo: string;
  applicableVehicleTypes: string[];
  isActive: boolean;
}

const VEHICLE_TYPES = ['ECONOMY', 'COMFORT', 'PREMIUM', 'XL', 'LUX', 'BIKE'];

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const EMPTY_FORM: PromoForm = {
  code: '',
  type: 'PERCENTAGE',
  value: '10',
  maxDiscount: '',
  maxUses: '100',
  perUserLimit: '1',
  minTripFare: '',
  validFrom: iso(new Date()),
  validTo: iso(new Date(Date.now() + 30 * 86400000)),
  applicableVehicleTypes: [],
  isActive: true,
};

function toForm(p: Promotion): PromoForm {
  return {
    code: p.code,
    type: p.type,
    value: String(p.value),
    maxDiscount: p.maxDiscount ? Number(p.maxDiscount).toString() : '',
    maxUses: String(p.maxUses),
    perUserLimit: String(p.perUserLimit),
    minTripFare: p.minTripFare ? Number(p.minTripFare).toString() : '',
    validFrom: iso(new Date(p.validFrom)),
    validTo: iso(new Date(p.validTo)),
    applicableVehicleTypes: p.applicableVehicleTypes ?? [],
    isActive: p.isActive,
  };
}

function discountLabel(p: Promotion): string {
  if (p.type === 'PERCENTAGE') return `${p.value}% off`;
  if (p.type === 'FIXED') return `${Number(p.value).toFixed(0)} DZD off`;
  return 'Free ride';
}

type PromoStatus = 'Active' | 'Scheduled' | 'Expired' | 'Disabled';

function statusOf(p: Promotion): PromoStatus {
  if (!p.isActive) return 'Disabled';
  const now = Date.now();
  if (new Date(p.validFrom).getTime() > now) return 'Scheduled';
  if (new Date(p.validTo).getTime() < now) return 'Expired';
  return 'Active';
}

const STATUS_VARIANT: Record<PromoStatus, 'success' | 'info' | 'warning' | 'neutral'> = {
  Active: 'success',
  Scheduled: 'info',
  Expired: 'warning',
  Disabled: 'neutral',
};

export default function PromotionsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PromoStatus>('ALL');
  const [editing, setEditing] = useState<{ id: string | null; form: PromoForm } | null>(null);
  const [deleting, setDeleting] = useState<Promotion | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['promotions'],
    queryFn: () => api.get<{ promotions: Promotion[] }>('/api/v1/promotions'),
  });

  const save = useMutation({
    mutationFn: ({ id, form }: { id: string | null; form: PromoForm }) => {
      const body: Record<string, unknown> = {
        code: form.code.trim().toUpperCase(),
        type: form.type,
        value: parseFloat(form.value),
        maxUses: parseInt(form.maxUses, 10),
        perUserLimit: parseInt(form.perUserLimit, 10),
        validFrom: new Date(form.validFrom).toISOString(),
        validTo: new Date(form.validTo).toISOString(),
        applicableVehicleTypes: form.applicableVehicleTypes,
        isActive: form.isActive,
      };
      if (form.maxDiscount !== '') body.maxDiscount = parseFloat(form.maxDiscount);
      if (form.minTripFare !== '') body.minTripFare = parseFloat(form.minTripFare);
      return id
        ? api.patch(`/api/v1/promotions/${id}`, body)
        : api.post('/api/v1/promotions', body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['promotions'] });
      setEditing(null);
      toast('Promotion saved');
    },
    onError: () => toast('Save failed', 'error'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/api/v1/promotions/${id}`, { isActive: !isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['promotions'] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/promotions/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['promotions'] });
      toast('Promotion deactivated');
    },
    onError: () => toast('Delete failed', 'error'),
  });

  const promos = useMemo(() => {
    const all = data?.promotions ?? [];
    return all.filter((p) => {
      if (search && !p.code.toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter !== 'ALL' && statusOf(p) !== statusFilter) return false;
      return true;
    });
  }, [data, search, statusFilter]);

  const f = editing?.form;

  function setField<K extends keyof PromoForm>(key: K, value: PromoForm[K]) {
    setEditing((prev) => (prev ? { ...prev, form: { ...prev.form, [key]: value } } : prev));
  }

  function toggleVehicle(v: string) {
    if (!f) return;
    setField(
      'applicableVehicleTypes',
      f.applicableVehicleTypes.includes(v)
        ? f.applicableVehicleTypes.filter((x) => x !== v)
        : [...f.applicableVehicleTypes, v]
    );
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Promotions</h1>
          <p className="mt-1 text-sm text-muted-foreground">Promo codes, discounts and usage limits</p>
        </div>
        <Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}>
          <Plus size={14} /> New Promotion
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by code…"
            className="w-56 pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-1">
          {(['ALL', 'Active', 'Scheduled', 'Expired', 'Disabled'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-white text-muted-foreground border border-border hover:bg-background dark:bg-card dark:text-muted-foreground dark:border-border'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <ErrorState title="Failed to load promotions" onRetry={() => refetch()} className="rounded-lg border border-border bg-white dark:border-border dark:bg-card" />
      ) : (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
          {isLoading ? (
            <TableSkeleton rows={5} cols={7} />
          ) : promos.length === 0 ? (
            <EmptyState
              icon={<Gift size={20} />}
              title={search || statusFilter !== 'ALL' ? 'No matching promotions' : 'No promotions yet'}
              description="Create a promo code to drive rider demand."
              action={<Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}><Plus size={14} /> New Promotion</Button>}
            />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR>
                    <TH>Code</TH><TH>Discount</TH><TH>Usage</TH><TH>Validity</TH><TH>Vehicles</TH><TH>Status</TH><TH />
                  </TR>
                </THead>
                <TBody>
                  {promos.map((p) => {
                    const status = statusOf(p);
                    const pct = Math.min(100, (p.usesCount / Math.max(1, p.maxUses)) * 100);
                    return (
                      <TR key={p.id}>
                        <TD><span className="font-mono font-bold text-primary dark:text-primary">{p.code}</span></TD>
                        <TD className="font-medium">{discountLabel(p)}</TD>
                        <TD>
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted dark:bg-elevated">
                              <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs text-muted-foreground">{p.usesCount}/{p.maxUses}</span>
                          </div>
                        </TD>
                        <TD className="text-xs text-muted-foreground">
                          {new Date(p.validFrom).toLocaleDateString()} → {new Date(p.validTo).toLocaleDateString()}
                        </TD>
                        <TD>
                          {p.applicableVehicleTypes.length === 0 ? (
                            <span className="text-xs text-muted-foreground">All</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {p.applicableVehicleTypes.map((v) => (
                                <Badge key={v} variant="neutral">{v}</Badge>
                              ))}
                            </div>
                          )}
                        </TD>
                        <TD>
                          <button onClick={() => toggle.mutate({ id: p.id, isActive: p.isActive })} title={p.isActive ? 'Disable' : 'Enable'}>
                            <Badge variant={STATUS_VARIANT[status]}>{status}</Badge>
                          </button>
                        </TD>
                        <TD>
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="ghost" aria-label={`Edit ${p.code}`} onClick={() => setEditing({ id: p.id, form: toForm(p) })}>
                              <Pencil size={14} />
                            </Button>
                            <Button size="sm" variant="ghost" aria-label={`Delete ${p.code}`} onClick={() => setDeleting(p)}>
                              <Trash2 size={14} className="text-danger" />
                            </Button>
                          </div>
                        </TD>
                      </TR>
                    );
                  })}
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
        title={editing?.id ? `Edit Promotion — ${f?.code}` : 'New Promotion'}
        className="max-w-xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              size="sm"
              disabled={save.isPending || !f?.code.trim() || !f?.value}
              onClick={() => editing && save.mutate({ id: editing.id, form: editing.form })}
            >
              {save.isPending && <Loader2 size={14} className="animate-spin" />} Save Promotion
            </Button>
          </>
        }
      >
        {f && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium">Code</label>
                <Input
                  placeholder="SUMMER25"
                  className="font-mono uppercase"
                  value={f.code}
                  onChange={(e) => setField('code', e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Type</label>
                <select
                  className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={f.type}
                  onChange={(e) => setField('type', e.target.value as PromoForm['type'])}
                >
                  <option value="PERCENTAGE">Percentage off</option>
                  <option value="FIXED">Fixed amount off</option>
                  <option value="FREE_RIDE">Free ride</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {f.type === 'PERCENTAGE' ? 'Discount (%)' : f.type === 'FIXED' ? 'Discount (DZD)' : 'Value'}
                </label>
                <Input type="number" min="0" step="0.01" value={f.value} onChange={(e) => setField('value', e.target.value)} />
              </div>
              {f.type === 'PERCENTAGE' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Max discount (DZD)</label>
                  <Input type="number" min="0" step="0.01" placeholder="optional" value={f.maxDiscount} onChange={(e) => setField('maxDiscount', e.target.value)} />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Min trip fare (DZD)</label>
                <Input type="number" min="0" step="0.01" placeholder="optional" value={f.minTripFare} onChange={(e) => setField('minTripFare', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Max total uses</label>
                <Input type="number" min="1" step="1" value={f.maxUses} onChange={(e) => setField('maxUses', e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Per-user limit</label>
                <Input type="number" min="1" step="1" value={f.perUserLimit} onChange={(e) => setField('perUserLimit', e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Valid from</label>
                <Input type="date" value={f.validFrom} onChange={(e) => setField('validFrom', e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Valid to</label>
                <Input type="date" value={f.validTo} onChange={(e) => setField('validTo', e.target.value)} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Applicable vehicle types <span className="text-muted-foreground">(none = all)</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {VEHICLE_TYPES.map((v) => {
                  const on = f.applicableVehicleTypes.includes(v);
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => toggleVehicle(v)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                        on
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-muted-foreground hover:bg-background dark:border-border dark:text-muted-foreground'
                      }`}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={f.isActive}
                onChange={(e) => setField('isActive', e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
              Promotion active
            </label>
          </div>
        )}
      </Modal>

      {/* Delete confirm (soft delete → deactivates) */}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
        }}
        title="Delete promotion?"
        description={`"${deleting?.code}" will be deactivated and hidden from riders. Past redemptions are kept.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
