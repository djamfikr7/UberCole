'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface Doc {
  id: string; type: string; status: string; fileUrl: string;
  reviewedBy?: string; reviewedAt?: string; expiryDate?: string;
}
interface Vehicle {
  id: string; make: string; model: string; year: number; plateNumber: string;
  type: string; status: string;
}
interface PendingDriver {
  id: string;
  user: { fullName: string; phone: string; email: string; avatarUrl?: string };
  status: string;
  documents: Doc[];
  vehicles: Vehicle[];
}

export default function DriversApprovalPage() {
  const qc = useQueryClient();
  const [driversFilter] = useState<'pending' | 'all'>('pending');
  void driversFilter;

  const { data, isLoading } = useQuery({
    queryKey: ['drivers-pending'],
    queryFn: () => api.get<{ drivers: PendingDriver[] }>('/api/v1/admin/drivers/pending'),
  });

  const approve = useMutation({
    mutationFn: async ({ id, approved, reason }: { id: string; approved: boolean; reason?: string }) =>
      api.post(`/api/v1/admin/drivers/${id}/approve`, { approved, rejectionReason: reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['drivers-pending'] }),
  });

  const drivers = data?.drivers ?? [];
  const sorted = useMemo(() => {
    return [...drivers].sort((a, b) => b.id.localeCompare(a.id));
  }, [drivers]);

  return (
    <div>
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Driver Approval</h1>
        <div className="text-sm text-slate-500">{sorted.length} drivers awaiting review</div>
      </header>

      {isLoading && <p>Loading…</p>}

      {!isLoading && sorted.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 p-12 text-center text-slate-500">
          ✓ All caught up — no drivers awaiting approval.
        </div>
      )}

      {sorted.map((driver) => {
        const pendingDocs = driver.documents.filter((d) => d.status === 'PENDING');
        const hasAllDocs = driver.documents.length > 0;
        const hasVehicle = driver.vehicles.length > 0;

        return (
          <article key={driver.id} className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-4 mb-4">
            <header className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold">{driver.user.fullName}</h2>
                <p className="text-sm text-slate-500">{driver.user.email} · {driver.user.phone}</p>
              </div>
              <Badge variant={driver.status === 'ONLINE' ? 'success' : 'neutral'}>{driver.status}</Badge>
            </header>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-500 mb-2">Documents ({pendingDocs.length} pending)</h3>
                {driver.documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between text-sm py-1">
                    <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">
                      {doc.type}
                    </a>
                    <Badge variant={doc.status === 'PENDING' ? 'warning' : doc.status === 'APPROVED' ? 'success' : 'danger'}>
                      {doc.status}
                    </Badge>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-500 mb-2">Vehicles ({driver.vehicles.length})</h3>
                {driver.vehicles.map((v) => (
                  <div key={v.id} className="text-sm py-1">
                    {v.year} {v.make} {v.model} · <code className="text-xs">{v.plateNumber}</code>
                    <Badge variant={v.status === 'ACTIVE' ? 'success' : 'warning'}>{v.type}</Badge>
                  </div>
                ))}
              </div>
            </section>

            <footer className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-700 flex gap-2 justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={() => approve.mutate({ id: driver.id, approved: false, reason: 'Documents insufficient' })}
                disabled={approve.isPending}
              >
                Reject
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => approve.mutate({ id: driver.id, approved: true })}
                disabled={approve.isPending || !hasAllDocs || !hasVehicle}
                title={!hasAllDocs ? 'No documents uploaded' : !hasVehicle ? 'No vehicle' : 'Approve'}
              >
                Approve
              </Button>
            </footer>
          </article>
        );
      })}
    </div>
  );
}
