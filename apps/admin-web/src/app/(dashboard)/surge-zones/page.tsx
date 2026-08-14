'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Pencil, Plus, Trash2, Zap } from 'lucide-react';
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
 * A-007 Surge Zones — 1785335023.png
 * Geographic surge pricing zones; multiplier slider updates in real time.
 */

interface SurgeZone {
  id: string;
  name: string;
  zoneGeo: string;
  multiplier: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ZoneForm {
  name: string;
  multiplier: number;
  zoneGeo: string;
  isActive: boolean;
}

const EMPTY_FORM: ZoneForm = { name: '', multiplier: 1.5, zoneGeo: '', isActive: true };

export default function SurgeZonesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editing, setEditing] = useState<{ id: string | null; form: ZoneForm } | null>(null);
  const [deleting, setDeleting] = useState<SurgeZone | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['surge-zones'],
    queryFn: () => api.get<{ zones: SurgeZone[] }>('/api/v1/admin/surge-zones'),
  });

  const save = useMutation({
    mutationFn: ({ id, form }: { id: string | null; form: ZoneForm }) => {
      const body = {
        name: form.name,
        multiplier: form.multiplier,
        zoneGeo: form.zoneGeo,
        isActive: form.isActive,
      };
      return id
        ? api.patch(`/api/v1/admin/surge-zones/${id}`, body)
        : api.post('/api/v1/admin/surge-zones', body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['surge-zones'] });
      setEditing(null);
      toast('Surge zone saved');
    },
    onError: () => toast('Save failed', 'error'),
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/api/v1/admin/surge-zones/${id}`, { isActive: !isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['surge-zones'] }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/surge-zones/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['surge-zones'] });
      toast('Surge zone deleted');
    },
    onError: () => toast('Delete failed', 'error'),
  });

  const zones = data?.zones ?? [];
  const f = editing?.form;

  function setField<K extends keyof ZoneForm>(key: K, value: ZoneForm[K]) {
    setEditing((prev) => (prev ? { ...prev, form: { ...prev.form, [key]: value } } : prev));
  }

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Surge Zones</h1>
          <p className="mt-1 text-sm text-slate-500">Geographic surge pricing multipliers</p>
        </div>
        <Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}>
          <Plus size={14} /> Add Zone
        </Button>
      </div>

      {error ? (
        <ErrorState title="Failed to load surge zones" onRetry={() => refetch()} className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40">
          {isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : zones.length === 0 ? (
            <EmptyState
              icon={<MapPin size={20} />}
              title="No surge zones"
              description="Draw a zone to apply surge pricing during high demand."
              action={<Button size="sm" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}><Plus size={14} /> Add Zone</Button>}
            />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR>
                    <TH>Zone</TH><TH>Multiplier</TH><TH>Status</TH><TH>Created</TH><TH />
                  </TR>
                </THead>
                <TBody>
                  {zones.map((z) => (
                    <TR key={z.id}>
                      <TD>
                        <div className="flex items-center gap-2 font-medium">
                          <Zap size={14} className={z.isActive ? 'text-amber-500' : 'text-slate-400'} />
                          {z.name}
                        </div>
                      </TD>
                      <TD>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full rounded-full bg-amber-500"
                              style={{ width: `${((z.multiplier - 1) / 4) * 100}%` }}
                            />
                          </div>
                          <span className="font-semibold text-amber-600 dark:text-amber-400">{z.multiplier.toFixed(1)}×</span>
                        </div>
                      </TD>
                      <TD>
                        <button onClick={() => toggle.mutate({ id: z.id, isActive: z.isActive })} title={z.isActive ? 'Deactivate' : 'Activate'}>
                          <Badge variant={z.isActive ? 'success' : 'neutral'}>{z.isActive ? 'Active' : 'Inactive'}</Badge>
                        </button>
                      </TD>
                      <TD className="text-slate-500">{new Date(z.createdAt).toLocaleDateString()}</TD>
                      <TD>
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Edit ${z.name}`}
                            onClick={() => setEditing({ id: z.id, form: { name: z.name, multiplier: z.multiplier, zoneGeo: z.zoneGeo, isActive: z.isActive } })}
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button size="sm" variant="ghost" aria-label={`Delete ${z.name}`} onClick={() => setDeleting(z)}>
                            <Trash2 size={14} className="text-red-500" />
                          </Button>
                        </div>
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
        title={editing?.id ? `Edit Zone — ${f?.name}` : 'New Surge Zone'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              size="sm"
              disabled={save.isPending || !f?.name.trim()}
              onClick={() => editing && save.mutate({ id: editing.id, form: editing.form })}
            >
              {save.isPending && <Loader2 size={14} className="animate-spin" />} Save Zone
            </Button>
          </>
        }
      >
        {f && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Zone name</label>
              <Input
                placeholder="e.g. Downtown — rush hour"
                value={f.name}
                onChange={(e) => setField('name', e.target.value)}
              />
            </div>

            {/* Multiplier slider — updates in real time */}
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-700">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-medium">Surge multiplier</label>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  {f.multiplier.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="5"
                step="0.1"
                value={f.multiplier}
                onChange={(e) => setField('multiplier', parseFloat(e.target.value))}
                className="w-full accent-amber-500"
                aria-label="Surge multiplier"
              />
              <div className="flex justify-between text-xs text-slate-400">
                <span>1.0×</span><span>2.5×</span><span>5.0×</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">GeoJSON polygon</label>
              <textarea
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-600 dark:bg-slate-800"
                rows={4}
                placeholder='{"type":"Polygon","coordinates":[[[3.05,36.75],[3.07,36.75],[3.07,36.77],[3.05,36.77],[3.05,36.75]]]}'
                value={f.zoneGeo}
                onChange={(e) => setField('zoneGeo', e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={f.isActive}
                onChange={(e) => setField('isActive', e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
              Zone active
            </label>
          </div>
        )}
      </Modal>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
        }}
        title="Delete surge zone?"
        description={`"${deleting?.name}" will be removed. Trips in this area return to base pricing.`}
        confirmLabel="Delete Zone"
      />
    </div>
  );
}
