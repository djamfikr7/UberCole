'use client';
/**
 * A-007 Payment Management
 * View transactions, refund, flag disputes.
 */
import { useEffect, useState } from 'react';

interface Payment {
  id: string;
  tripId: string;
  amount: number;
  method: string;
  status: string;
  riderName: string;
  driverName: string;
  createdAt: string;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (filter !== 'all') params.set('status', filter);
    if (search) params.set('q', search);
    fetch(`/api/v1/admin/payments?${params}`, { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setPayments(d.payments || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [filter, search]);

  const refund = async (id: string) => {
    if (!confirm('Issue full refund for this payment?')) return;
    await fetch(`/api/v1/admin/payments/${id}/refund`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    setPayments(prev => prev.map(p => p.id === id ? { ...p, status: 'REFUNDED' } : p));
  };

  const statusColor: Record<string, string> = {
    COMPLETED: 'bg-green-100 text-green-700', PENDING: 'bg-yellow-100 text-yellow-700',
    REFUNDED: 'bg-blue-100 text-blue-700', FAILED: 'bg-red-100 text-red-700', DISPUTED: 'bg-orange-100 text-orange-700',
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Payments</h1>

      {/* Filters */}
      <div className="flex gap-4 mb-6">
        <input className="border rounded px-3 py-2 w-64" placeholder="Search rider/driver..." value={search} onChange={e => setSearch(e.target.value)} />
        <select className="border rounded px-3 py-2" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All Status</option>
          <option value="COMPLETED">Completed</option>
          <option value="PENDING">Pending</option>
          <option value="REFUNDED">Refunded</option>
          <option value="DISPUTED">Disputed</option>
        </select>
      </div>

      <table className="w-full bg-white rounded-lg border">
        <thead className="bg-gray-50 text-left text-sm text-gray-600">
          <tr>
            <th className="p-3">ID</th><th className="p-3">Rider</th><th className="p-3">Driver</th>
            <th className="p-3">Amount</th><th className="p-3">Method</th><th className="p-3">Status</th>
            <th className="p-3">Date</th><th className="p-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {payments.map(p => (
            <tr key={p.id} className="border-t hover:bg-gray-50">
              <td className="p-3 font-mono text-xs">{p.id.slice(0, 8)}</td>
              <td className="p-3">{p.riderName}</td>
              <td className="p-3">{p.driverName}</td>
              <td className="p-3 font-medium">{p.amount} DZD</td>
              <td className="p-3">{p.method}</td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${statusColor[p.status] || 'bg-gray-100'}`}>{p.status}</span></td>
              <td className="p-3 text-sm text-gray-500">{new Date(p.createdAt).toLocaleDateString()}</td>
              <td className="p-3">
                {p.status === 'COMPLETED' && <button onClick={() => refund(p.id)} className="text-red-600 text-sm underline">Refund</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
