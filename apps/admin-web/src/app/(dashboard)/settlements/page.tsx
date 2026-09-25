'use client';
/**
 * G1 Settlement Oversight — platform totals + settled-delivery ledger.
 * KPIs: merchant payouts, courier earnings, platform commission, COD owed, pending payouts.
 * Actions: pay the sender their collected COD (admin-confirmed cash-out).
 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface Overview {
  settledDeliveries: number;
  merchantPayouts: number;
  courierEarnings: number;
  platformCommission: number;
  codOwedToSenders: number;
  pendingPayouts: number;
}

interface SettlementRow {
  id: string;
  merchantOrderId?: string | null;
  status: string;
  fare?: string | number | null;
  merchantPayout?: string | number | null;
  courierEarning?: string | number | null;
  platformFee?: string | number | null;
  codOwedToSender?: string | number | null;
  senderPaidAt?: string | null;
  settledAt: string;
}

const num = (v?: string | number | null) => Number(v ?? 0);

export default function SettlementsPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rows, setRows] = useState<SettlementRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api.get<{ overview: Overview }>('/api/v1/admin/settlement/overview'),
      api.get<{ deliveries: SettlementRow[]; pagination?: { pages?: number; total?: number } }>(`/api/v1/admin/settlements?page=${page}&limit=15`),
    ])
      .then(([ov, list]) => {
        setOverview(ov.overview ?? null);
        setRows(list.deliveries ?? []);
        setPages(list.pagination?.pages ?? 1);
        setTotal(list.pagination?.total ?? 0);
      })
      .catch(() => setActionMsg('Failed to load settlement data'))
      .finally(() => setLoading(false));
  }, [page]);

  const paySender = async (id: string) => {
    if (!confirm('Confirm cash received from recipient — credit the sender wallet?')) return;
    try {
      const res = await api.post<{ paid?: boolean; amount?: number | string; message?: string }>(`/api/v1/admin/deliveries/${id}/pay-sender`);
      if (res.paid) {
        setActionMsg(`Sender credited ${res.amount} DZD`);
        setRows(prev => prev.map(r => (r.id === id ? { ...r, senderPaidAt: new Date().toISOString() } : r)));
        window.location.reload();
      } else {
        setActionMsg(res.message ?? 'Failed to pay sender');
      }
    } catch (e) {
      setActionMsg(e instanceof Error ? e.message : 'Failed to pay sender');
    }
  };

  if (loading) return <div className="p-8 text-gray-500 dark:text-slate-400 dark:text-slate-500">Loading...</div>;

  const kpis = overview
    ? [
        { label: 'Settled Deliveries', value: overview.settledDeliveries, accent: 'text-slate-900' },
        { label: 'Merchant Payouts', value: `${overview.merchantPayouts.toLocaleString()} DZD`, accent: 'text-sky-600' },
        { label: 'Courier Earnings', value: `${overview.courierEarnings.toLocaleString()} DZD`, accent: 'text-green-600' },
        { label: 'Platform Commission', value: `${overview.platformCommission.toLocaleString()} DZD`, accent: 'text-violet-600' },
        { label: 'COD Owed to Senders', value: `${overview.codOwedToSenders.toLocaleString()} DZD`, accent: 'text-orange-600' },
        { label: 'Pending Payouts', value: overview.pendingPayouts, accent: 'text-amber-600' },
      ]
    : [];

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-1">Settlement Oversight</h1>
      <p className="text-sm text-gray-500 dark:text-slate-400 dark:text-slate-500 mb-6">Merchant/courier splits, platform commission and COD obligations — G1 engine</p>

      {actionMsg && <p className="mb-4 text-sm text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded px-3 py-2">{actionMsg}</p>}

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
        {kpis.map(k => (
          <div key={k.label} className="bg-white dark:bg-slate-800 rounded-lg border p-4">
            <p className="text-xs text-gray-500 dark:text-slate-400 dark:text-slate-500 uppercase tracking-wide">{k.label}</p>
            <p className={`text-xl font-bold mt-1 ${k.accent}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Settled ledger */}
      <div className="bg-white dark:bg-slate-800 rounded-lg border">
        <div className="px-4 py-3 border-b dark:border-slate-700 flex items-center justify-between">
          <h2 className="font-semibold">Settled Deliveries</h2>
          <span className="text-xs text-gray-500 dark:text-slate-400 dark:text-slate-500">{total} total</span>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 dark:bg-slate-700/50 text-gray-600 dark:text-slate-300">
            <tr>
              <th className="p-3">Delivery</th>
              <th className="p-3">Type</th>
              <th className="p-3">Merchant Payout</th>
              <th className="p-3">Courier Earning</th>
              <th className="p-3">Platform Fee</th>
              <th className="p-3">COD Owed</th>
              <th className="p-3">Settled At</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} className="border-t dark:border-slate-700 hover:bg-gray-50 dark:bg-slate-700/50 dark:hover:bg-slate-700/50">
                <td className="p-3 font-mono text-xs">{r.id.slice(0, 12)}</td>
                <td className="p-3">
                  {r.merchantOrderId ? (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-sky-100 text-sky-700 dark:text-sky-300">Merchant order</span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">Courier</span>
                  )}
                </td>
                <td className="p-3">{num(r.merchantPayout) ? `${num(r.merchantPayout).toLocaleString()} DZD` : '—'}</td>
                <td className="p-3">{num(r.courierEarning) ? `${num(r.courierEarning).toLocaleString()} DZD` : '—'}</td>
                <td className="p-3">{num(r.platformFee) ? `${num(r.platformFee).toLocaleString()} DZD` : '—'}</td>
                <td className="p-3">
                  {r.codOwedToSender ? (
                    <>
                      <span className="font-medium text-orange-600">{num(r.codOwedToSender).toLocaleString()} DZD</span>
                      {r.senderPaidAt && <span className="ml-1 text-xs text-green-600">paid</span>}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="p-3 text-gray-500 dark:text-slate-400 dark:text-slate-500">{new Date(r.settledAt).toLocaleDateString()}</td>
                <td className="p-3">
                  {r.codOwedToSender && !r.senderPaidAt && (
                    <button onClick={() => paySender(r.id)} className="text-green-600 text-xs underline">
                      Pay sender
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-gray-400 dark:text-slate-500 dark:text-slate-400 dark:text-slate-500">No settled deliveries yet</td></tr>
            )}
          </tbody>
        </table>
        {pages > 1 && (
          <div className="px-4 py-3 border-t dark:border-slate-700 flex items-center gap-2 justify-end">
            <button
              disabled={page <= 1}
              onClick={() => setPage(p => p - 1)}
              className="px-3 py-1 rounded border text-sm disabled:opacity-40"
            >
              Prev
            </button>
            <span className="text-sm text-gray-600 dark:text-slate-300">Page {page} / {pages}</span>
            <button
              disabled={page >= pages}
              onClick={() => setPage(p => p + 1)}
              className="px-3 py-1 rounded border text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
