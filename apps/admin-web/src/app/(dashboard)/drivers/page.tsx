'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Car, Star, CheckCircle2 } from 'lucide-react';
import { api, kycDocumentUrl } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, TableSkeleton } from '@/components/ui/state-views';
import { DriverDetailDrawer } from '@/components/driver-detail-drawer';
import { cn } from '@/lib/cn';

/**
 * Drivers — 1785334944.png (List View + Detail Drawer) + approval queue.
 * Tabs: All Drivers | Pending Approval | Suspended.
 */

type Tab = 'all' | 'pending' | 'suspended';

interface DriverRow {
  id: string;
  status: string;
  ratingAvg: number;
  totalTrips: number;
  user: { fullName: string; phone: string; email: string };
  activeVehicle: { make: string; model: string; year: number; plateNumber: string; type: string } | null;
  documents: { id: string; type: string; status: string }[];
}

interface DriversResponse {
  drivers: DriverRow[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

interface PendingDriver {
  id: string;
  user: { fullName: string; phone: string; email: string };
  status: string;
  documents: { id: string; type: string; status: string; fileUrl: string }[];
  vehicles: { id: string; make: string; model: string; year: number; plateNumber: string; type: string; status: string }[];
}

function statusVariant(s: string): 'success' | 'info' | 'danger' | 'warning' | 'neutral' {
  if (s === 'ONLINE') return 'success';
  if (s === 'ON_TRIP' || s === 'BUSY') return 'info';
  if (s.startsWith('SUSPENDED')) return 'danger';
  return 'neutral';
}

// Required onboarding documents for a standard driver. INTERCITY_PERMIT is
// required only when publishing an intercity SharedRoute (ADR-0018), not here.
const REQUIRED_DOCUMENT_TYPES = [
  'DRIVERS_LICENSE',
  'VEHICLE_INSURANCE',
  'VEHICLE_REGISTRATION',
  'PROFILE_PHOTO',
  'VEHICLE_PHOTO',
] as const;

export default function DriversPage() {
  const [tab, setTab] = useState<Tab>('all');

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Drivers</h1>
        <p className="mt-1 text-sm text-muted-foreground">Directory, approvals, and suspensions</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-lg border border-border bg-white p-1 dark:border-border dark:bg-card w-fit">
        {([
          ['all', 'All Drivers'],
          ['pending', 'Pending Approval'],
          ['suspended', 'Suspended'],
        ] as [Tab, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
              tab === key
                ? 'bg-background text-white dark:bg-primary'
                : 'text-muted-foreground hover:bg-muted dark:text-muted-foreground dark:hover:bg-elevated'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'all' && <AllDriversTab />}
      {tab === 'pending' && <PendingTab />}
      {tab === 'suspended' && <SuspendedTab />}
    </div>
  );
}

// ─── All Drivers ─────────────────────────────────────────────
function AllDriversTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-drivers', page, search],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) qs.set('q', search);
      return api.get<DriversResponse>(`/api/v1/admin/drivers?${qs}`);
    },
  });

  return (
    <>
      <div className="relative w-72">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search drivers…" className="pl-9" />
      </div>

      <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : !data || data.drivers.length === 0 ? (
          <EmptyState icon={<Car size={26} />} title="No drivers found" description={search ? `No matches for “${search}”.` : 'No driver accounts yet.'} />
        ) : (
          <div className="p-4">
            <Table>
              <THead>
                <TR><TH>Driver</TH><TH>Status</TH><TH>Vehicle</TH><TH>Rating</TH><TH>Trips</TH><TH>Docs</TH></TR>
              </THead>
              <TBody>
                {data.drivers.map((d) => (
                  <TR key={d.id} className="cursor-pointer" onClick={() => setSelectedId(d.id)}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-xs font-bold text-secondary dark:bg-secondary/40 dark:text-secondary">
                          {d.user.fullName.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium">{d.user.fullName}</p>
                          <p className="truncate text-xs text-muted-foreground">{d.user.phone}</p>
                        </div>
                      </div>
                    </TD>
                    <TD><Badge variant={statusVariant(d.status)}>{d.status.replace(/_/g, ' ')}</Badge></TD>
                    <TD className="text-sm text-muted-foreground">
                      {d.activeVehicle ? `${d.activeVehicle.year} ${d.activeVehicle.make} ${d.activeVehicle.model}` : '—'}
                    </TD>
                    <TD>
                      <span className="flex items-center gap-1 text-sm font-medium">
                        {d.ratingAvg.toFixed(1)} <Star size={13} className="text-accent" />
                      </span>
                    </TD>
                    <TD className="text-sm text-muted-foreground">{d.totalTrips}</TD>
                    <TD>
                      {d.documents.length > 0 ? (
                        <Badge variant={d.documents.some((doc) => doc.status === 'PENDING') ? 'warning' : 'success'}>
                          {d.documents.length} docs
                        </Badge>
                      ) : (
                        <Badge variant="neutral">none</Badge>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={data.pagination.page} pages={data.pagination.pages} onPageChange={setPage} />
          </div>
        )}
      </div>

      <DriverDetailDrawer driverId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}

// ─── Pending Approval ────────────────────────────────────────
function PendingTab() {
  const qc = useQueryClient();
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

  if (isLoading) return <TableSkeleton rows={4} cols={4} />;

  if (drivers.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 size={26} className="text-secondary" />}
        title="All caught up"
        description="No drivers awaiting approval."
        className="rounded-lg border border-dashed border-border bg-white dark:border-border dark:bg-card/40"
      />
    );
  }

  return (
    <div className="space-y-4">
      {drivers.map((driver) => {
        // The pending queue is the review surface: the approve endpoint
        // attests pending documents and activates pending vehicles. Require
        // every document type to be submitted, not already pre-approved.
        const submittedDocTypes = new Set(
          driver.documents
            .filter((d) => d.status === 'PENDING' || d.status === 'APPROVED')
            .map((d) => d.type),
        );
        const missingDocs = REQUIRED_DOCUMENT_TYPES.filter((t) => !submittedDocTypes.has(t));
        const hasAllDocs = missingDocs.length === 0;
        // The admin approval endpoint promotes PENDING vehicles to ACTIVE.
        const hasVehicle = driver.vehicles.some((v) => v.status === 'PENDING' || v.status === 'ACTIVE');
        return (
          <Card key={driver.id} className="p-4">
            <header className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold">{driver.user.fullName}</h2>
                <p className="text-sm text-muted-foreground">{driver.user.email} · {driver.user.phone}</p>
              </div>
              <Badge variant="warning">PENDING</Badge>
            </header>

            <section className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Documents ({driver.documents.filter((d) => d.status === 'PENDING').length} pending)
                </h3>
                {driver.documents.length === 0 && <p className="text-sm text-muted-foreground">None uploaded</p>}
                {driver.documents.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-1 text-sm">
                    <a href={kycDocumentUrl(doc.fileUrl)} target="_blank" rel="noreferrer" className="text-primary hover:underline dark:text-primary">{doc.type}</a>
                    <Badge variant={doc.status === 'PENDING' ? 'warning' : doc.status === 'APPROVED' ? 'success' : 'danger'}>{doc.status}</Badge>
                  </div>
                ))}
              </div>
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vehicles ({driver.vehicles.length})</h3>
                {driver.vehicles.length === 0 && <p className="text-sm text-muted-foreground">None registered</p>}
                {driver.vehicles.map((v) => (
                  <div key={v.id} className="py-1 text-sm">
                    {v.year} {v.make} {v.model} · <code className="text-xs">{v.plateNumber}</code>{' '}
                    <Badge variant={v.status === 'ACTIVE' ? 'success' : 'warning'}>{v.type}</Badge>
                  </div>
                ))}
              </div>
            </section>

            <footer className="mt-4 flex justify-end gap-2 border-t border-border pt-3 dark:border-border">
              {missingDocs.length > 0 && (
                <p className="mr-auto self-center text-xs text-muted-foreground" role="status">
                  Missing required documents: {missingDocs.join(', ')}
                </p>
              )}
              {!hasVehicle && (
                <p className="mr-auto self-center text-xs text-muted-foreground" role="status">
                  Add a pending or active vehicle before approval.
                </p>
              )}
              <Button size="sm" variant="outline" onClick={() => approve.mutate({ id: driver.id, approved: false, reason: 'Documents insufficient' })} disabled={approve.isPending}>
                Reject
              </Button>
              <Button
                size="sm"
                onClick={() => approve.mutate({ id: driver.id, approved: true })}
                disabled={approve.isPending || !hasAllDocs || !hasVehicle}
                title={
                  missingDocs.length > 0
                    ? `Required documents not submitted: ${missingDocs.join(', ')}`
                    : !hasVehicle
                      ? 'No pending or active vehicle'
                      : 'Approve'
                }
              >
                Approve
              </Button>
            </footer>
          </Card>
        );
      })}
    </div>
  );
}

// ─── Suspended ───────────────────────────────────────────────
function SuspendedTab() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['drivers-suspended'],
    queryFn: () => api.get<{ drivers: (DriverRow & { suspensions: { id: string; reason: string; type: string; startedAt: string }[] })[] }>('/api/v1/admin/drivers/suspended'),
  });

  const lift = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/drivers/${id}/lift-suspension`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['drivers-suspended'] });
      qc.invalidateQueries({ queryKey: ['admin-drivers'] });
    },
  });

  const drivers = data?.drivers ?? [];

  if (isLoading) return <TableSkeleton rows={4} cols={5} />;

  if (drivers.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 size={26} className="text-secondary" />}
        title="No suspended drivers"
        description="Nothing to review here."
        className="rounded-lg border border-dashed border-border bg-white dark:border-border dark:bg-card/40"
      />
    );
  }

  return (
    <>
      <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
        <div className="p-4">
          <Table>
            <THead>
              <TR><TH>Driver</TH><TH>Status</TH><TH>Reason</TH><TH>Since</TH><TH /></TR>
            </THead>
            <TBody>
              {drivers.map((d) => (
                <TR key={d.id} className="cursor-pointer" onClick={() => setSelectedId(d.id)}>
                  <TD className="font-medium">{d.user.fullName}</TD>
                  <TD><Badge variant="danger">{d.status.replace(/_/g, ' ')}</Badge></TD>
                  <TD className="max-w-xs truncate text-sm text-muted-foreground">{d.suspensions[0]?.reason ?? '—'}</TD>
                  <TD className="text-xs text-muted-foreground">{d.suspensions[0] ? new Date(d.suspensions[0].startedAt).toLocaleDateString() : '—'}</TD>
                  <TD>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={(e) => { e.stopPropagation(); lift.mutate(d.id); }}
                      disabled={lift.isPending}
                    >
                      Lift
                    </Button>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      </div>

      <DriverDetailDrawer driverId={selectedId} onClose={() => setSelectedId(null)} />
    </>
  );
}
