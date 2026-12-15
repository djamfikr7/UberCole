'use client';
/**
 * G1 Payout Queue — admin cash-out workflow.
 * List pending/confirmed/rejected payouts; confirm (debits wallet) or reject with reason.
 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface Payout {
  id: string;
  userId: string;
  role: string;
  amount: string | number;
  method: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  reference?: string | null;
  rejectionReason?: string | null;
  createdAt: string;
  user?: { fullName?: string | null; email?: string | null; phone?: string | null } | null;
}


const statusColor: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-700',
  CONFIRMED: 'bg-secondary/10 text-secondary',
  REJECTED: 'bg-danger/10 text-danger',
};

export default function PayoutsPage() {
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [filter, setFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (filter !== 'ALL') params.set('status', filter);
    api.get<{ payouts: Payout[] }>(`/api/v1/admin/payouts?${params}`)
      .then(d => { setPayouts(d.payouts ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [filter]);

  const act = async (id: string, action: 'confirm' | 'reject', reason?: string) => {
    setBusyId(id);
    setMsg(null);
    try {
      const res = await api.post<{ confirmed?: boolean; payout?: unknown; message?: string }>(
        `/api/v1/admin/payouts/${id}/${action}`,
        action === 'reject' ? { reason } : {},
      );
      if (res.confirmed || res.payout) {
        setMsg(action === 'confirm' ? 'Payout confirmed — wallet debited' : 'Payout rejected');
        setPayouts(prev => prev.filter(p => p.id !== id));
      } else {
        setMsg(res.message ?? `Failed to ${action} payout`);
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : `Failed to ${action} payout`);
    }
    setBusyId(null);
  };

  const onReject = (p: Payout) => {
    const reason = prompt('Rejection reason:');
    if (reason === null) return;
    act(p.id, 'reject', reason || 'Rejected by admin');
  };

  if (loading) return <div className="p-8 text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-1">Payout Queue</h1>
      <p className="text-sm text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground mb-6">Merchant & courier cash-out requests — confirm debits the wallet, reject requires a reason</p>

      {msg && <p className="mb-4 text-sm text-primary dark:text-primary bg-primary/5 dark:bg-primary/40 border border-primary dark:border-primary rounded px-3 py-2">{msg}</p>}

      <div className="flex gap-4 mb-6">
        <select className="border rounded px-3 py-2" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="REJECTED">Rejected</option>
          <option value="ALL">All</option>
        </select>
        <span className="text-sm text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground self-center">{payouts.length} shown</span>
      </div>

      <table className="w-full bg-white dark:bg-card rounded-lg border">
        <thead className="bg-background dark:bg-elevated/50 text-left text-sm text-muted-foreground dark:text-muted-foreground">
          <tr>
            <th className="p-3">User</th><th className="p-3">Role</th><th className="p-3">Amount</th>
            <th className="p-3">Method</th><th className="p-3">Status</th><th className="p-3">Date</th><th className="p-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          {payouts.map(p => (
            <tr key={p.id} className="border-t dark:border-border hover:bg-background dark:bg-elevated/50 dark:hover:bg-elevated/50">
              <td className="p-3">
                <p className="font-medium">{p.user?.fullName ?? p.userId.slice(0, 8)}</p>
                <p className="text-xs text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground">{p.user?.email ?? ''}</p>
              </td>
              <td className="p-3">{p.role}</td>
              <td className="p-3 font-medium">{Number(p.amount).toLocaleString()} DZD</td>
              <td className="p-3">{p.method}</td>
              <td className="p-3">
                <span className={`px-2 py-1 rounded-full text-xs ${statusColor[p.status]}`}>{p.status}</span>
                {p.rejectionReason && <p className="text-xs text-danger mt-1">{p.rejectionReason}</p>}
              </td>
              <td className="p-3 text-sm text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground">{new Date(p.createdAt).toLocaleDateString()}</td>
              <td className="p-3">
                {p.status === 'PENDING' && (
                  <div className="flex gap-3">
                    <button
                      onClick={() => act(p.id, 'confirm')}
                      disabled={busyId === p.id}
                      className="text-secondary text-sm underline disabled:opacity-40"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => onReject(p)}
                      disabled={busyId === p.id}
                      className="text-danger text-sm underline disabled:opacity-40"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
          {payouts.length === 0 && (
            <tr><td colSpan={7} className="p-6 text-center text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground">No payouts in this view</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
