'use client';
/**
 * Merchant Registry (G1) — admin oversight of food/grocery merchants.
 * List with revenue/orders; suspend/activate; commission-rate override.
 * Fills capability-matrix gap #15 (merchant management was admin-absent).
 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface MerchantUser {
  id: string;
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  status?: string;
}

interface Merchant {
  id: string;
  name: string;
  kind: string;
  status: string;
  commissionRate: string | number;
  ratingAvg: string | number | null;
  createdAt: string;
  user: MerchantUser | null;
  orderCount: number;
  itemCount: number;
  revenue: number;
}


const statusBadge: Record<string, string> = {
  ACTIVE: 'bg-secondary/10 text-secondary',
  SUSPENDED: 'bg-danger/10 text-danger',
  PENDING: 'bg-accent/15 text-accent',
};

export default function MerchantsPage() {
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () =>
    api.get<{ merchants: Merchant[] }>('/api/v1/admin/merchants')
      .then(d => setMerchants(d.merchants ?? []))
      .catch(() => setMsg('Failed to load merchants'))
      .finally(() => setLoading(false));

  useEffect(() => { load(); }, []);

  const toggleSuspend = async (m: Merchant) => {
    const suspend = m.status !== 'SUSPENDED';
    if (!confirm(`${suspend ? 'Suspend' : 'Reactivate'} ${m.name}?`)) return;
    setBusyId(m.id);
    setMsg(null);
    try {
      const res = await api.post<{ merchant?: Merchant; message?: string }>(
        `/api/v1/admin/merchants/${m.id}/suspend`,
        { suspended: suspend },
      );
      const updated = res.merchant;
      if (updated) {
        setMerchants(prev => prev.map(x => (x.id === m.id ? { ...x, status: updated.status } : x)));
      } else {
        setMsg(res.message ?? 'Failed to update merchant');
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed to update merchant');
    }
    setBusyId(null);
  };

  const editCommission = async (m: Merchant) => {
    const raw = prompt('Commission rate (0–0.5, e.g. 0.15):', String(m.commissionRate));
    if (raw === null) return;
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 0.5) {
      setMsg('Commission rate must be between 0 and 0.5');
      return;
    }
    setBusyId(m.id);
    setMsg(null);
    try {
      const res = await api.patch<{ merchant?: Merchant; message?: string }>(
        `/api/v1/admin/merchants/${m.id}/commission`,
        { commissionRate: rate },
      );
      const updated = res.merchant;
      if (updated) {
        setMerchants(prev => prev.map(x => (x.id === m.id ? { ...x, commissionRate: updated.commissionRate } : x)));
      } else {
        setMsg(res.message ?? 'Failed to update commission');
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed to update commission');
    }
    setBusyId(null);
  };

  if (loading) return <div className="p-8 text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-1">Merchants</h1>
      <p className="text-sm text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground mb-6">Food/grocery merchant registry — activation, commission and settlement revenue</p>

      {msg && <p className="mb-4 text-sm text-primary dark:text-primary bg-primary/5 dark:bg-primary/40 border border-primary dark:border-primary rounded px-3 py-2">{msg}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {merchants.map(m => (
          <div key={m.id} className="bg-white dark:bg-card rounded-lg border p-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-foreground dark:text-foreground">{m.name}</p>
                <p className="text-xs text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground mt-0.5">
                  {m.kind} · {m.user?.email ?? 'no account'}
                </p>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs ${statusBadge[m.status] || 'bg-muted'}`}>{m.status}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-4 text-center">
              <div className="bg-background dark:bg-card/40 rounded-lg py-2">
                <p className="text-lg font-bold text-foreground dark:text-foreground">{m.orderCount}</p>
                <p className="text-[10px] text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground uppercase">Orders</p>
              </div>
              <div className="bg-background dark:bg-card/40 rounded-lg py-2">
                <p className="text-lg font-bold text-foreground dark:text-foreground">{m.revenue.toLocaleString()} DZD</p>
                <p className="text-[10px] text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground uppercase">Revenue</p>
              </div>
              <div className="bg-background dark:bg-card/40 rounded-lg py-2">
                <p className="text-lg font-bold text-foreground dark:text-foreground">{Number(m.commissionRate) * 100}%</p>
                <p className="text-[10px] text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground uppercase">Commission</p>
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              <button
                onClick={() => toggleSuspend(m)}
                disabled={busyId === m.id}
                className={`text-sm underline disabled:opacity-40 ${m.status === 'SUSPENDED' ? 'text-secondary' : 'text-danger'}`}
              >
                {m.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
              </button>
              <button
                onClick={() => editCommission(m)}
                disabled={busyId === m.id}
                className="text-primary text-sm underline disabled:opacity-40"
              >
                Edit commission
              </button>
            </div>
          </div>
        ))}
        {merchants.length === 0 && (
          <div className="col-span-full p-6 text-center text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground dark:text-muted-foreground bg-white dark:bg-card rounded-lg border">No merchants registered yet</div>
        )}
      </div>
    </div>
  );
}
