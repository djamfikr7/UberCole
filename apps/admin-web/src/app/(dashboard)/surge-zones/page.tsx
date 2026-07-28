'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Plus, Edit2, Trash2, ToggleLeft, ToggleRight } from 'lucide-react';

interface SurgeZone {
  id: string;
  name: string;
  zoneGeo: string;
  multiplier: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface FormState {
  name: string;
  multiplier: string;
  zoneGeo: string;
  isActive: boolean;
}

const EMPTY: FormState = { name: '', multiplier: '1.5', zoneGeo: '', isActive: true };

export default function SurgeZonesPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<{ id: string } & FormState | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);

  const { data, isLoading } = useQuery({
    queryKey: ['surge-zones'],
    queryFn: () => api.get<{ zones: SurgeZone[] }>('/api/v1/admin/surge-zones'),
  });

  const createMutation = useMutation({
    mutationFn: (body: FormState) => api.post('/api/v1/admin/surge-zones', {
      name: body.name,
      multiplier: parseFloat(body.multiplier),
      zoneGeo: body.zoneGeo,
      isActive: body.isActive,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['surge-zones'] }); setShowCreate(false); setForm(EMPTY); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<FormState> }) => api.patch(`/api/v1/admin/surge-zones/${id}`, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.multiplier !== undefined ? { multiplier: parseFloat(body.multiplier) } : {}),
      ...(body.zoneGeo !== undefined ? { zoneGeo: body.zoneGeo } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['surge-zones'] }); setEditing(null); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/surge-zones/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['surge-zones'] }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/api/v1/admin/surge-zones/${id}`, { isActive: !isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['surge-zones'] }),
  });

  const zones = data?.zones ?? [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Surge Zones</h1>
          <p className="text-sm text-slate-500 mt-1">Manage geographic surge pricing zones</p>
        </div>
        <Button onClick={() => { setShowCreate(true); setForm(EMPTY); }} size="sm">
          <Plus size={14} className="mr-1" /> Add Zone
        </Button>
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3">
          <h3 className="font-semibold text-sm">New Surge Zone</h3>
          <div className="grid grid-cols-3 gap-3">
            <input className="border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-600" placeholder="Zone name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input className="border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-600" placeholder="Multiplier (e.g. 1.5)" type="number" step="0.1" min="1" max="5" value={form.multiplier} onChange={(e) => setForm({ ...form, multiplier: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active
            </label>
          </div>
          <textarea className="border rounded px-3 py-2 text-sm w-full dark:bg-slate-900 dark:border-slate-600" placeholder="GeoJSON polygon (paste JSON)" rows={3} value={form.zoneGeo} onChange={(e) => setForm({ ...form, zoneGeo: e.target.value })} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => createMutation.mutate(form)} disabled={createMutation.isPending}>Create</Button>
            <Button size="sm" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Edit form */}
      {editing && (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-4 space-y-3">
          <h3 className="font-semibold text-sm">Edit Zone</h3>
          <div className="grid grid-cols-3 gap-3">
            <input className="border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-600" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            <input className="border rounded px-3 py-2 text-sm dark:bg-slate-900 dark:border-slate-600" type="number" step="0.1" min="1" max="5" value={editing.multiplier} onChange={(e) => setEditing({ ...editing, multiplier: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} /> Active
            </label>
          </div>
          <textarea className="border rounded px-3 py-2 text-sm w-full dark:bg-slate-900 dark:border-slate-600" rows={3} value={editing.zoneGeo} onChange={(e) => setEditing({ ...editing, zoneGeo: e.target.value })} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => updateMutation.mutate({ id: editing.id, body: { name: editing.name, multiplier: editing.multiplier, zoneGeo: editing.zoneGeo, isActive: editing.isActive } })} disabled={updateMutation.isPending}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <p className="text-slate-500 text-sm">Loading...</p>
      ) : zones.length === 0 ? (
        <p className="text-slate-500 text-sm">No surge zones configured.</p>
      ) : (
        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-4 py-3 text-left font-medium">Name</th>
                <th className="px-4 py-3 text-left font-medium">Multiplier</th>
                <th className="px-4 py-3 text-left font-medium">Status</th>
                <th className="px-4 py-3 text-left font-medium">Created</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {zones.map((z) => (
                <tr key={z.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                  <td className="px-4 py-3 font-medium">{z.name}</td>
                  <td className="px-4 py-3">{z.multiplier.toFixed(1)}×</td>
                  <td className="px-4 py-3">
                    <Badge variant={z.isActive ? 'success' : 'neutral'}>{z.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{new Date(z.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button className="text-blue-500 hover:text-blue-700" onClick={() => toggleMutation.mutate({ id: z.id, isActive: z.isActive })} title={z.isActive ? 'Deactivate' : 'Activate'}>
                      {z.isActive ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                    </button>
                    <button className="text-amber-500 hover:text-amber-700" onClick={() => setEditing({ id: z.id, name: z.name, multiplier: String(z.multiplier), zoneGeo: z.zoneGeo, isActive: z.isActive })}>
                      <Edit2 size={16} />
                    </button>
                    <button className="text-red-500 hover:text-red-700" onClick={() => { if (confirm(`Delete surge zone "${z.name}"?`)) deleteMutation.mutate(z.id); }}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
