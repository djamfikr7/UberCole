'use client';
/**
 * DP-006 Zone Management
 * View/edit surge zones, geo-fences, and restricted areas.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface Zone {
  id: string;
  name: string;
  type: 'SURGE' | 'GEOFENCE' | 'RESTRICTED';
  multiplier: number;
  isActive: boolean;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  startsAt?: string;
  endsAt?: string;
}

const TYPE_COLORS: Record<string, string> = {
  SURGE: 'border-orange-500 text-orange-400',
  GEOFENCE: 'border-blue-500 text-blue-400',
  RESTRICTED: 'border-red-500 text-red-400',
};

export default function ZonesPage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', type: 'SURGE', multiplier: 1.5, centerLat: 36.7538, centerLng: 3.0588, radiusMeters: 2000 });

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
    await api.post('/api/v1/dispatch/zones', form);
    setShowForm(false);
    fetchZones();
  };

  const toggle = async (zone: Zone) => {
    await api.patch(`/api/v1/dispatch/zones/${zone.id}`, { isActive: !zone.isActive });
    setZones(prev => prev.map(z => z.id === zone.id ? { ...z, isActive: !z.isActive } : z));
  };

  if (loading) return <div className="flex items-center justify-center h-screen text-slate-400">Loading zones...</div>;

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Zone Management</h1>
        <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-blue-600 rounded text-sm hover:bg-blue-700">
          {showForm ? 'Cancel' : '+ New Zone'}
        </button>
      </div>

      {showForm && (
        <div className="bg-slate-800 rounded-lg border border-slate-700 p-4 mb-6 grid grid-cols-3 gap-4">
          <input className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" placeholder="Zone name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          <select className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" value={form.type} onChange={e => setForm({ ...form, type: e.target.value as Zone['type'] })}>
            <option value="SURGE">Surge</option>
            <option value="GEOFENCE">Geofence</option>
            <option value="RESTRICTED">Restricted</option>
          </select>
          <input className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" type="number" step="0.1" placeholder="Multiplier" value={form.multiplier} onChange={e => setForm({ ...form, multiplier: +e.target.value })} />
          <input className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" type="number" step="0.0001" placeholder="Lat" value={form.centerLat} onChange={e => setForm({ ...form, centerLat: +e.target.value })} />
          <input className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" type="number" step="0.0001" placeholder="Lng" value={form.centerLng} onChange={e => setForm({ ...form, centerLng: +e.target.value })} />
          <input className="bg-slate-700 border border-slate-600 rounded px-3 py-2 text-sm" type="number" placeholder="Radius (m)" value={form.radiusMeters} onChange={e => setForm({ ...form, radiusMeters: +e.target.value })} />
          <button onClick={create} className="col-span-3 py-2 bg-green-600 rounded text-sm hover:bg-green-700">Create Zone</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {zones.map(z => (
          <div key={z.id} className={`rounded-lg border-l-4 bg-slate-800 p-4 ${TYPE_COLORS[z.type]}`}>
            <div className="flex justify-between items-start">
              <div>
                <p className="font-semibold text-white">{z.name}</p>
                <p className="text-xs text-slate-400 mt-1">{z.type} · {z.radiusMeters}m radius</p>
                {z.type === 'SURGE' && <p className="text-sm text-orange-400 font-bold mt-1">{z.multiplier}x multiplier</p>}
              </div>
              <button onClick={() => toggle(z)} className={`px-2 py-1 rounded text-xs ${z.isActive ? 'bg-green-900 text-green-400' : 'bg-slate-700 text-slate-400'}`}>
                {z.isActive ? 'Active' : 'Inactive'}
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-2">{z.centerLat.toFixed(4)}, {z.centerLng.toFixed(4)}</p>
          </div>
        ))}
      </div>
      {zones.length === 0 && <p className="text-slate-500 text-center mt-8">No zones configured.</p>}
    </div>
  );
}
