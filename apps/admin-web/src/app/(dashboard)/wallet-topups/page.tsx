'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface TopUpUser {
  fullName: string;
  phone: string | null;
  email: string | null;
}

interface WalletTopUp {
  id: string;
  amount: string;
  paymentMethod: string;
  status: 'PENDING' | 'CONFIRMED' | 'REJECTED';
  reference: string | null;
  note: string | null;
  rejectionReason: string | null;
  confirmedAt: string | null;
  createdAt: string;
  user: TopUpUser;
}

type StatusFilter = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'ALL';
const FILTERS: StatusFilter[] = ['PENDING', 'CONFIRMED', 'REJECTED', 'ALL'];

const STATUS_VARIANT: Record<WalletTopUp['status'], 'warning' | 'success' | 'danger'> = {
  PENDING: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'danger',
};

export default function WalletTopUpsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>('PENDING');

  const { data, isLoading } = useQuery({
    queryKey: ['wallet-topups', status],
    queryFn: () =>
      api.get<{ topUps: WalletTopUp[]; pagination: { total: number } }>(
        `/api/v1/admin/wallet-topups?status=${status}`,
      ),
  });

  const confirm = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/wallet-topups/${id}/confirm`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wallet-topups'] }),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      api.post(`/api/v1/admin/wallet-topups/${id}/reject`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wallet-topups'] }),
  });

  const topUps = data?.topUps ?? [];

  function handleReject(id: string) {
    const reason = window.prompt('Rejection reason (optional):') ?? undefined;
    reject.mutate({ id, reason: reason?.trim() || undefined });
  }

  return (
    <div>
      <header className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">Wallet Top-Ups</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Cash top-up requests. Confirm only after cash is received — confirmation credits the rider wallet.
          </p>
        </div>
        <div className="text-sm text-muted-foreground">{data?.pagination?.total ?? 0} requests</div>
      </header>

      {/* Status filter */}
      <div className="flex gap-2 mb-4">
        {FILTERS.map((f) => (
          <Button key={f} size="sm" variant={status === f ? 'primary' : 'outline'} onClick={() => setStatus(f)}>
            {f}
          </Button>
        ))}
      </div>

      {isLoading && <p>Loading…</p>}

      {!isLoading && topUps.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-12 text-center text-muted-foreground">
          No {status === 'ALL' ? '' : `${status.toLowerCase()} `}top-up requests.
        </div>
      )}

      <div className="bg-white dark:bg-card rounded-lg border border-border dark:border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-background dark:bg-background/40 text-muted-foreground text-left">
            <tr>
              <th className="px-4 py-2 font-medium">User</th>
              <th className="px-4 py-2 font-medium">Amount</th>
              <th className="px-4 py-2 font-medium">Reference</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium">Requested</th>
              <th className="px-4 py-2 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {topUps.map((t) => (
              <tr key={t.id} className="border-t border-border dark:border-border">
                <td className="px-4 py-3">
                  <div className="font-medium">{t.user.fullName}</div>
                  <div className="text-xs text-muted-foreground">{t.user.email ?? t.user.phone ?? '—'}</div>
                </td>
                <td className="px-4 py-3 font-semibold">${Number(t.amount).toFixed(2)}</td>
                <td className="px-4 py-3">
                  <code className="text-xs">{t.reference ?? '—'}</code>
                  {t.note && <div className="text-xs text-muted-foreground mt-1">{t.note}</div>}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={STATUS_VARIANT[t.status]}>{t.status}</Badge>
                  {t.status === 'REJECTED' && t.rejectionReason && (
                    <div className="text-xs text-danger mt-1">{t.rejectionReason}</div>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{new Date(t.createdAt).toLocaleString()}</td>
                <td className="px-4 py-3">
                  {t.status === 'PENDING' ? (
                    <div className="flex gap-2 justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleReject(t.id)}
                        disabled={reject.isPending || confirm.isPending}
                      >
                        Reject
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => confirm.mutate(t.id)}
                        disabled={reject.isPending || confirm.isPending}
                      >
                        Confirm
                      </Button>
                    </div>
                  ) : (
                    <div className="text-right text-xs text-muted-foreground">
                      {t.confirmedAt ? new Date(t.confirmedAt).toLocaleString() : '—'}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
