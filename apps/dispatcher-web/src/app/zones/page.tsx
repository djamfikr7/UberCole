'use client';
/**
 * DP-006 Zone Management (DS template: Surge Zone Editor)
 * View/edit surge zones with multiplier control.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface Zone {
  id: string;
  name: string;
  zoneGeo: string;
  multiplier: number;
  isActive: boolean;
  createdAt: string;
}

export default function ZonesPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', multiplier: 1.5, zoneGeo: '' });
  const [saving, setSaving] = useState(false);

  const fetchZones = useCallback(async () => {
    try {
      const res = await api.get<{ zones: Zone[] }>('/api/v1/dispatch/zones');
      setZones(res.zones ?? []);
    } catch { /* keep last */ } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchZones(); }, [fetchZones]);

  const create = async () => {
    if (!form.name.trim() || !form.zoneGeo.trim()) return;
    setSaving(true);
    try {
      await api.post('/api/v1/dispatch/zones', { name: form.name, zoneGeo: form.zoneGeo, multiplier: form.multiplier, isActive: true });
      setShowForm(false);
      setForm({ name: '', multiplier: 1.5, zoneGeo: '' });
      fetchZones();
    } catch { /* */ } finally {
      setSaving(false);
    }
  };

  const toggle = async (zone: Zone) => {
    await api.patch(`/api/v1/dispatch/zones/${zone.id}`, { isActive: !zone.isActive });
    setZones(prev => prev.map(z => z.id === zone.id ? { ...z, isActive: !z.isActive } : z));
  };

  const updateMultiplier = async (zone: Zone, multiplier: number) => {
    await api.patch(`/api/v1/dispatch/zones/${zone.id}`, { multiplier });
    setZones(prev => prev.map(z => z.id === zone.id ? { ...z, multiplier } : z));
  };

  if (loading) return <div className="flex items-center justify-center h-screen text-text-tertiary">Loading zones...</div>;

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Surge Zone Editor</h1>
          <p className="text-sm text-text-tertiary mt-1">Configure demand-based pricing zones</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary transition-colors">
          {showForm ? 'Cancel' : '+ New Zone'}
        </button>
      </div>

      {showForm && (
        <div className="bg-surface-card rounded-xl border border-border p-5 mb-6">
          <h3 className="text-sm font-semibold text-text-secondary mb-4">Create Surge Zone</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-text-tertiary mb-1">Zone name</label>
              <input className="w-full bg-surface-input border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-tertiary focus:border-primary focus:outline-none" placeholder="e.g. Downtown Core" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-text-tertiary mb-1">Multiplier: {form.multiplier.toFixed(1)}x</label>
              <input className="w-full" type="range" min="1.0" max="5.0" step="0.1" value={form.multiplier} onChange={e => setForm({ ...form, multiplier: +e.target.value })} />
            </div>
            <div>
              <label className="block text-xs text-text-tertiary mb-1">GeoJSON polygon (required)</label>
              <textarea className="w-full bg-surface-input border border-border rounded-lg px-3 py-2 text-xs text-text-primary font-mono placeholder-text-tertiary focus:border-primary focus:outline-none" rows={3} placeholder='{"type":"Polygon","coordinates":[[[lng,lat],...]]}' value={form.zoneGeo} onChange={e => setForm({ ...form, zoneGeo: e.target.value })} />
            </div>
          </div>
          <button onClick={create} disabled={saving || !form.name.trim() || !form.zoneGeo.trim()} className="mt-4 px-6 py-2 bg-secondary text-secondary-foreground rounded-lg text-sm font-medium hover:bg-secondary disabled:opacity-50 transition-colors">
            {saving ? 'Saving...' : 'Save Zone'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map(z => (
          <div key={z.id} className={`rounded-xl border p-5 transition-colors ${z.isActive ? 'bg-surface-card border-accent/50' : 'bg-surface-card/50 border-border'}`}>
            <div className="flex justify-between items-start mb-3">
              <div>
                <p className="font-semibold text-text-primary">{z.name}</p>
                <p className="text-xs text-text-tertiary mt-0.5">Created {new Date(z.createdAt).toLocaleDateString()}</p>
              </div>
              <button onClick={() => toggle(z)} className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${z.isActive ? 'bg-accent/20 text-accent dark:text-accent border border-accent/30' : 'bg-surface-input text-text-tertiary'}`}>
                {z.isActive ? 'Active' : 'Inactive'}
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-text-tertiary">Multiplier:</span>
              <input
                type="number"
                min="1.0"
                max="5.0"
                step="0.1"
                value={z.multiplier}
                onChange={e => updateMultiplier(z, +e.target.value)}
                className="w-20 bg-surface-input border border-border rounded px-2 py-1 text-sm text-accent dark:text-accent font-bold text-center focus:border-accent focus:outline-none"
              />
              <span className="text-accent dark:text-accent font-bold text-sm">x</span>
            </div>
          </div>
        ))}
      </div>
      {zones.length === 0 && (
        <div className="text-center py-16">
          <p className="text-text-tertiary text-lg">No surge zones configured</p>
          <p className="text-text-secondary text-sm mt-1">Create a zone to enable demand-based pricing</p>
        </div>
      )}
    </div>
  );
}
