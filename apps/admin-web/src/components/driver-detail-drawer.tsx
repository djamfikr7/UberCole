'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Ban, CheckCircle2, Star } from 'lucide-react';
import { api, kycDocumentUrl } from '@/lib/api-client';
import { Drawer, Modal } from '@/components/ui/overlay';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

/**
 * Driver detail drawer + suspend/lift actions — 1785334944.png (CRUD pattern).
 */

interface DriverDetail {
  id: string;
  status: string;
  ratingAvg: number;
  totalTrips: number;
  totalEarnings: string;
  acceptanceRate: number;
  cancellationRate: number;
  currentLat: number | null;
  currentLng: number | null;
  user: { fullName: string; phone: string; email: string; createdAt: string };
  vehicles: { id: string; make: string; model: string; year: number; plateNumber: string; type: string; status: string }[];
  activeVehicle: { id: string; plateNumber: string } | null;
  documents: { id: string; type: string; status: string; fileUrl: string; expiryDate: string | null }[];
  suspensions: { id: string; type: string; reason: string; startedAt: string; liftedAt: string | null }[];
}

interface DriverPerformance {
  performance?: {
    ratingAvg?: number;
    acceptanceRate?: number;
    cancellationRate?: number;
    completedTrips?: number;
  };
  earnings?: { driverEarningsTotal?: number };
  tripStats?: { tripCount?: number; completedCount?: number };
  recentTrips?: Array<{ id: string; status: string; pickupAddress: string; destinationAddress: string; requestedAt: string }>;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-muted-foreground dark:text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground dark:text-foreground">{value}</span>
    </div>
  );
}

function driverStatusVariant(s: string): 'success' | 'info' | 'danger' | 'warning' | 'neutral' {
  if (s === 'ONLINE') return 'success';
  if (s === 'ON_TRIP') return 'info';
  if (s.startsWith('SUSPENDED')) return 'danger';
  if (s === 'PENDING') return 'warning';
  return 'neutral';
}

export function DriverDetailDrawer({ driverId, onClose }: { driverId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendType, setSuspendType] = useState<'TEMPORARY' | 'PERMANENT'>('TEMPORARY');
  const [reason, setReason] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-driver', driverId],
    queryFn: () => api.get<{ driver: DriverDetail }>(`/api/v1/admin/drivers/${driverId}`),
    enabled: !!driverId,
  });

  // Performance scorecard (GapAnalysis row 4 — rich endpoint was never consumed)
  const { data: perf } = useQuery({
    queryKey: ['admin-driver-performance', driverId],
    queryFn: () => api.get<DriverPerformance>(`/api/v1/admin/drivers/${driverId}/performance`),
    enabled: !!driverId,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-driver', driverId] });
    qc.invalidateQueries({ queryKey: ['admin-drivers'] });
  };

  const suspend = useMutation({
    mutationFn: () => api.post(`/api/v1/admin/drivers/${driverId}/suspend`, { type: suspendType, reason }),
    onSuccess: () => { invalidate(); setSuspendOpen(false); setReason(''); toast('Driver suspended'); },
    onError: () => toast('Suspension failed', 'error'),
  });

  const lift = useMutation({
    mutationFn: () => api.post(`/api/v1/admin/drivers/${driverId}/lift-suspension`),
    onSuccess: () => { invalidate(); toast('Suspension lifted'); },
    onError: () => toast('Lift failed', 'error'),
  });

  const d = data?.driver;
  const activeSuspension = d?.suspensions.find((s) => s.liftedAt === null);
  const isSuspended = !!activeSuspension;

  return (
    <>
      <Drawer
        open={!!driverId}
        onClose={onClose}
        title="Driver Details"
        footer={
          d && (
            isSuspended ? (
              <Button variant="primary" size="sm" onClick={() => lift.mutate()} disabled={lift.isPending}>
                {lift.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Lift Suspension
              </Button>
            ) : (
              <Button variant="danger" size="sm" onClick={() => setSuspendOpen(true)}>
                <Ban size={14} /> Suspend
              </Button>
            )
          )
        }
      >
        {isLoading || !d ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="animate-spin" size={22} />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Identity */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary/10 text-lg font-bold text-secondary dark:bg-secondary/40 dark:text-secondary">
                {d.user.fullName.charAt(0)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{d.user.fullName}</p>
                <p className="truncate text-sm text-muted-foreground">{d.user.email} · {d.user.phone}</p>
              </div>
              <Badge variant={driverStatusVariant(d.status)}>{d.status.replace(/_/g, ' ')}</Badge>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-border p-3 text-center dark:border-border">
                <p className="flex items-center justify-center gap-1 text-lg font-bold">{d.ratingAvg.toFixed(1)} <Star size={14} className="text-accent" /></p>
                <p className="text-xs text-muted-foreground">Rating</p>
              </div>
              <div className="rounded-lg border border-border p-3 text-center dark:border-border">
                <p className="text-lg font-bold">{d.totalTrips}</p>
                <p className="text-xs text-muted-foreground">Trips</p>
              </div>
              <div className="rounded-lg border border-border p-3 text-center dark:border-border">
                <p className="text-lg font-bold">${Number(d.totalEarnings ?? 0).toFixed(0)}</p>
                <p className="text-xs text-muted-foreground">Earned</p>
              </div>
            </div>

            <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
              <Row label="Acceptance rate" value={`${Math.round(d.acceptanceRate)}%`} />
              <Row label="Cancellation rate" value={`${Math.round(d.cancellationRate)}%`} />
              <Row label="Active vehicle" value={d.activeVehicle ? <code className="text-xs">{d.activeVehicle.plateNumber}</code> : '—'} />
              <Row label="Joined" value={new Date(d.user.createdAt).toLocaleDateString()} />
            </div>

            {/* Performance scorecard (GapAnalysis row 4 — rich endpoint now consumed) */}
            {perf && (
              <div className="rounded-lg border border-border p-4 dark:border-border">
                <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Performance Scorecard</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md bg-background p-3 dark:bg-card">
                    <p className="text-lg font-bold text-secondary">${Number(perf.earnings?.driverEarningsTotal ?? 0).toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">Driver earnings</p>
                  </div>
                  <div className="rounded-md bg-background p-3 dark:bg-card">
                    <p className="text-lg font-bold">{perf.tripStats?.completedCount ?? 0}<span className="text-sm text-muted-foreground">/{perf.tripStats?.tripCount ?? 0}</span></p>
                    <p className="text-xs text-muted-foreground">Completed / total trips</p>
                  </div>
                </div>
                {perf.recentTrips && perf.recentTrips.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Recent trips</p>
                    {perf.recentTrips.slice(0, 4).map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-muted-foreground dark:text-muted-foreground">
                          {t.pickupAddress} → {t.destinationAddress}
                        </span>
                        <Badge variant={t.status === 'COMPLETED' ? 'success' : t.status === 'CANCELLED' ? 'danger' : 'info'}>
                          {t.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Vehicles */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehicles ({d.vehicles.length})</h4>
              {d.vehicles.length === 0 ? (
                <p className="text-sm text-muted-foreground">No vehicles registered</p>
              ) : (
                <ul className="space-y-2">
                  {d.vehicles.map((v) => (
                    <li key={v.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm dark:border-border">
                      <span>{v.year} {v.make} {v.model} · <code className="text-xs">{v.plateNumber}</code></span>
                      <Badge variant={v.status === 'ACTIVE' ? 'success' : 'neutral'}>{v.type}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Documents */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Documents ({d.documents.length})</h4>
              {d.documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">No documents uploaded</p>
              ) : (
                <ul className="space-y-2">
                  {d.documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm dark:border-border">
                      <a href={kycDocumentUrl(doc.fileUrl)} target="_blank" rel="noreferrer" className="text-primary hover:underline dark:text-primary">{doc.type}</a>
                      <Badge variant={doc.status === 'APPROVED' ? 'success' : doc.status === 'PENDING' ? 'warning' : 'danger'}>{doc.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Suspension history */}
            {d.suspensions.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Suspensions</h4>
                <ul className="space-y-2">
                  {d.suspensions.map((s) => (
                    <li key={s.id} className="rounded-lg border border-border px-3 py-2 text-sm dark:border-border">
                      <div className="flex items-center justify-between">
                        <Badge variant={s.liftedAt ? 'neutral' : 'danger'}>{s.type}</Badge>
                        <span className="text-xs text-muted-foreground">{new Date(s.startedAt).toLocaleDateString()}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{s.reason}</p>
                      {s.liftedAt && <p className="text-xs text-secondary">Lifted {new Date(s.liftedAt).toLocaleDateString()}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Suspend modal (reason required by API) */}
      <Modal
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title="Suspend Driver"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSuspendOpen(false)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={() => suspend.mutate()} disabled={suspend.isPending || reason.trim().length < 5}>
              {suspend.isPending && <Loader2 size={14} className="animate-spin" />} Suspend driver
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Type</label>
            <select
              className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
              value={suspendType}
              onChange={(e) => setSuspendType(e.target.value as 'TEMPORARY' | 'PERMANENT')}
            >
              <option value="TEMPORARY">Temporary</option>
              <option value="PERMANENT">Permanent</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Reason (required, min 5 chars)</label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Repeated ride cancellations" />
          </div>
        </div>
      </Modal>
    </>
  );
}
