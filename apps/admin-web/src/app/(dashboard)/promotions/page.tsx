'use client';
/**
 * A-009 Promotion Management
 * List active/scheduled/expired promos, create/edit form.
 */
import { useEffect, useState } from 'react';

interface Promo {
  id: string; code: string; discountType: string; discountValue: number;
  maxRedemptions: number; usedCount: number; expiresAt: string; isActive: boolean;
}

export default function PromotionsPage() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ code: '', discountType: 'PERCENTAGE', discountValue: 10, maxRedemptions: 100, expiresInDays: 30 });

  useEffect(() => {
    fetch('/api/v1/promotions', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setPromos(d.promotions || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const createPromo = async () => {
    const expiresAt = new Date(Date.now() + form.expiresInDays * 86400000).toISOString();
    await fetch('/api/v1/promotions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ ...form, expiresAt }),
    });
    setShowForm(false);
    window.location.reload();
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Promotions</h1>
        <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm">
          {showForm ? 'Cancel' : '+ New Promo'}
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg border p-4 mb-6 grid grid-cols-2 gap-4">
          <input className="border rounded px-3 py-2" placeholder="Code (e.g. SUMMER20)" value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} />
          <select className="border rounded px-3 py-2" value={form.discountType} onChange={e => setForm({ ...form, discountType: e.target.value })}>
            <option value="PERCENTAGE">Percentage</option>
            <option value="FIXED">Fixed Amount</option>
          </select>
          <input className="border rounded px-3 py-2" type="number" placeholder="Value" value={form.discountValue} onChange={e => setForm({ ...form, discountValue: +e.target.value })} />
          <input className="border rounded px-3 py-2" type="number" placeholder="Max Redemptions" value={form.maxRedemptions} onChange={e => setForm({ ...form, maxRedemptions: +e.target.value })} />
          <button onClick={createPromo} className="col-span-2 px-4 py-2 bg-green-600 text-white rounded-md">Create Promotion</button>
        </div>
      )}

      <table className="w-full bg-white rounded-lg border">
        <thead className="bg-gray-50 text-left text-sm text-gray-600">
          <tr><th className="p-3">Code</th><th className="p-3">Discount</th><th className="p-3">Used</th><th className="p-3">Expires</th><th className="p-3">Status</th></tr>
        </thead>
        <tbody>
          {promos.map(p => (
            <tr key={p.id} className="border-t">
              <td className="p-3 font-mono font-bold">{p.code}</td>
              <td className="p-3">{p.discountType === 'PERCENTAGE' ? `${p.discountValue}%` : `${p.discountValue} DZD`}</td>
              <td className="p-3">{p.usedCount}/{p.maxRedemptions}</td>
              <td className="p-3">{new Date(p.expiresAt).toLocaleDateString()}</td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${p.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>{p.isActive ? 'Active' : 'Expired'}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
