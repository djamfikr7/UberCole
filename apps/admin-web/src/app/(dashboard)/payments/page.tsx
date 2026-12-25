'use client';
/**
 * A-007 Payment Management
 * View transactions, refund, flag disputes.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface Payment {
  id: string;
  tripId: string;
  amount: number | string;
  method: string;
  status: string;
  createdAt: string;
  trip?: {
    id: string;
    pickupAddress?: string;
    destinationAddress?: string;
    fareFinal?: number | string | null;
    status?: string;
    rider?: { fullName: string; phone?: string | null } | null;
  } | null;
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    const params = new URLSearchParams();
    if (filter !== 'all') params.set('status', filter);
    try {
      const d = await api.get<{ payments: Payment[] }>(`/api/v1/admin/payments?${params}`);
      setPayments(d.payments || []);
      setError(null);
      return true;
    } catch {
      setError('Could not load payments. Please try again.');
      return false;
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    setError(null);
    void fetchPayments();
    const refreshTimer = window.setInterval(() => {
      void fetchPayments();
    }, 30_000);
    return () => window.clearInterval(refreshTimer);
  }, [fetchPayments]);

  const refund = async (id: string) => {
    if (!confirm('Issue full refund for this payment?')) return;
    try {
      await api.post(`/api/v1/admin/payments/${id}/refund`);
      // Only render the server's authoritative status — never optimistically
      // set REFUNDED, which would lie to the operator if the request failed.
      const refreshed = await fetchPayments();
      if (!refreshed) {
        setError('Refund was submitted, but its status could not be refreshed. Check the payment before retrying.');
      }
    } catch {
      // Keep the last server-confirmed list; show an explicit error instead of
      // silently swallowing it.
      setError('Refund request failed. Verify the payment status before retrying.');
    }
  };

  const statusColor: Record<string, string> = {
    SUCCESS: 'bg-secondary/10 text-secondary', PENDING: 'bg-accent/15 text-accent',
    PROCESSING: 'bg-primary/10 text-primary', REFUNDED: 'bg-primary/10 text-primary',
    FAILED: 'bg-danger/10 text-danger',
  };

  if (loading) return <div className="p-8 text-muted-foreground">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Payments</h1>

      {/* Filters — backend supports status only (no `q` search) */}
      <div className="flex gap-4 mb-6">
        <select className="border rounded px-3 py-2" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All Status</option>
          <option value="PENDING">Pending</option>
          <option value="PROCESSING">Processing</option>
          <option value="SUCCESS">Success</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      {error && <p className="mb-4 rounded bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      <table className="w-full bg-white rounded-lg border">
        <thead className="bg-background text-left text-sm text-muted-foreground">
          <tr>
            <th className="p-3">ID</th><th className="p-3">Rider</th><th className="p-3">Phone</th>
            <th className="p-3">Amount</th><th className="p-3">Method</th><th className="p-3">Status</th>
            <th className="p-3">Date</th><th className="p-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {payments.map(p => (
            <tr key={p.id} className="border-t hover:bg-background">
              <td className="p-3 font-mono text-xs">{p.id.slice(0, 8)}</td>
              <td className="p-3">{p.trip?.rider?.fullName ?? '—'}</td>
              <td className="p-3">{p.trip?.rider?.phone ?? '—'}</td>
              <td className="p-3 font-medium">{Number(p.amount)} DZD</td>
              <td className="p-3">{p.method}</td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${statusColor[p.status] || 'bg-muted'}`}>{p.status}</span></td>
              <td className="p-3 text-sm text-muted-foreground">{new Date(p.createdAt).toLocaleDateString()}</td>
              <td className="p-3">
                {p.status === 'SUCCESS' && <button onClick={() => refund(p.id)} className="text-danger text-sm underline">Refund</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
