'use client';
/**
 * A-006 Pricing Configuration
 * Manage base fare, per-km, per-min rates by vehicle type + city.
 */
import { useEffect, useState } from 'react';

interface PricingConfig {
  id: string;
  vehicleType: string;
  city: string;
  baseFare: number;
  perKm: number;
  perMinute: number;
  minimumFare: number;
  cancellationFee: number;
  isActive: boolean;
}

export default function PricingPage() {
  const [configs, setConfigs] = useState<PricingConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<PricingConfig | null>(null);
  const [form, setForm] = useState({ vehicleType: 'STANDARD', city: 'Algiers', baseFare: 100, perKm: 30, perMinute: 5, minimumFare: 150, cancellationFee: 50 });

  useEffect(() => {
    fetch('/api/v1/admin/pricing', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setConfigs(d.configs || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const save = async () => {
    const method = editing ? 'PUT' : 'POST';
    const url = editing ? `/api/v1/admin/pricing/${editing.id}` : '/api/v1/admin/pricing';
    await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify(form),
    });
    setEditing(null);
    window.location.reload();
  };

  const startEdit = (c: PricingConfig) => {
    setEditing(c);
    setForm({ vehicleType: c.vehicleType, city: c.city, baseFare: c.baseFare, perKm: c.perKm, perMinute: c.perMinute, minimumFare: c.minimumFare, cancellationFee: c.cancellationFee });
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Pricing Configuration</h1>

      {/* Edit/Create form */}
      <div className="bg-white rounded-lg border p-4 mb-6 grid grid-cols-4 gap-4">
        <select className="border rounded px-3 py-2" value={form.vehicleType} onChange={e => setForm({ ...form, vehicleType: e.target.value })}>
          <option value="STANDARD">Standard</option>
          <option value="COMFORT">Comfort</option>
          <option value="PREMIUM">Premium</option>
          <option value="XL">XL</option>
        </select>
        <input className="border rounded px-3 py-2" placeholder="City" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} />
        <input className="border rounded px-3 py-2" type="number" placeholder="Base Fare" value={form.baseFare} onChange={e => setForm({ ...form, baseFare: +e.target.value })} />
        <input className="border rounded px-3 py-2" type="number" placeholder="Per KM" value={form.perKm} onChange={e => setForm({ ...form, perKm: +e.target.value })} />
        <input className="border rounded px-3 py-2" type="number" placeholder="Per Minute" value={form.perMinute} onChange={e => setForm({ ...form, perMinute: +e.target.value })} />
        <input className="border rounded px-3 py-2" type="number" placeholder="Min Fare" value={form.minimumFare} onChange={e => setForm({ ...form, minimumFare: +e.target.value })} />
        <input className="border rounded px-3 py-2" type="number" placeholder="Cancel Fee" value={form.cancellationFee} onChange={e => setForm({ ...form, cancellationFee: +e.target.value })} />
        <button onClick={save} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm">{editing ? 'Update' : 'Create'}</button>
      </div>

      <table className="w-full bg-white rounded-lg border">
        <thead className="bg-gray-50 text-left text-sm text-gray-600">
          <tr>
            <th className="p-3">Vehicle</th><th className="p-3">City</th><th className="p-3">Base</th>
            <th className="p-3">/km</th><th className="p-3">/min</th><th className="p-3">Min Fare</th>
            <th className="p-3">Cancel Fee</th><th className="p-3">Status</th><th className="p-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {configs.map(c => (
            <tr key={c.id} className="border-t">
              <td className="p-3 font-medium">{c.vehicleType}</td>
              <td className="p-3">{c.city}</td>
              <td className="p-3">{c.baseFare} DZD</td>
              <td className="p-3">{c.perKm} DZD</td>
              <td className="p-3">{c.perMinute} DZD</td>
              <td className="p-3">{c.minimumFare} DZD</td>
              <td className="p-3">{c.cancellationFee} DZD</td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{c.isActive ? 'Active' : 'Inactive'}</span></td>
              <td className="p-3"><button onClick={() => startEdit(c)} className="text-blue-600 text-sm underline">Edit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
