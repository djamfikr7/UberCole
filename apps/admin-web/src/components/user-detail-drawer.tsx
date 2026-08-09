'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Ban, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Drawer, Modal } from '@/components/ui/overlay';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';

/**
 * User detail drawer + edit modal + suspend confirm — 1785334944.png (CRUD pattern).
 */

interface UserDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string;
  riderProfile?: { totalTrips?: number } | null;
  driverProfile?: { status?: string; ratingAvg?: number; totalTrips?: number } | null;
}

interface UserDetailResponse {
  user: UserDetail;
  recentTrips: { id: string; status: string; pickupAddress: string; destinationAddress: string; requestedAt: string; fareEstimate: string }[];
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-slate-500 dark:text-slate-400">{label}</span>
      <span className="min-w-0 text-right font-medium text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

export function UserDetailDrawer({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '' });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-user', userId],
    queryFn: () => api.get<UserDetailResponse>(`/api/v1/admin/users/${userId}`),
    enabled: !!userId,
  });

  const edit = useMutation({
    mutationFn: () => api.patch(`/api/v1/admin/users/${userId}`, form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      qc.invalidateQueries({ queryKey: ['users'] });
      setEditOpen(false);
      toast('User updated');
    },
    onError: () => toast('Update failed', 'error'),
  });

  const suspend = useMutation({
    mutationFn: (suspended: boolean) =>
      api.post(`/api/v1/admin/users/${userId}/suspend`, { suspended, reason: suspended ? 'Suspended via admin UI' : undefined }),
    onSuccess: (_d, suspended) => {
      qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      qc.invalidateQueries({ queryKey: ['users'] });
      toast(suspended ? 'User suspended' : 'User re-activated');
    },
    onError: () => toast('Action failed', 'error'),
  });

  const u = data?.user;
  const isSuspended = u?.status === 'SUSPENDED';

  return (
    <>
      <Drawer
        open={!!userId}
        onClose={onClose}
        title="User Details"
        footer={
          u && (
            <>
              <Button variant="outline" size="sm" onClick={() => { setForm({ fullName: u.fullName, phone: u.phone ?? '' }); setEditOpen(true); }}>
                <Pencil size={14} /> Edit
              </Button>
              {isSuspended ? (
                <Button variant="primary" size="sm" onClick={() => suspend.mutate(false)} disabled={suspend.isPending}>
                  <CheckCircle2 size={14} /> Re-activate
                </Button>
              ) : (
                <Button variant="danger" size="sm" onClick={() => setSuspendOpen(true)}>
                  <Ban size={14} /> Suspend
                </Button>
              )}
            </>
          )
        }
      >
        {isLoading || !u ? (
          <div className="flex justify-center py-16 text-slate-400">
            <Loader2 className="animate-spin" size={22} />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Identity */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-100 text-lg font-bold text-sky-600 dark:bg-sky-900/40 dark:text-sky-400">
                {u.fullName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold">{u.fullName}</p>
                <p className="truncate text-sm text-slate-500">{u.email}</p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 px-4 py-2 dark:border-slate-700">
              <Row label="Role" value={<Badge variant="info">{u.role}</Badge>} />
              <Row
                label="Status"
                value={<Badge variant={u.status === 'ACTIVE' ? 'success' : 'danger'}>{u.status}</Badge>}
              />
              <Row label="Phone" value={u.phone ?? '—'} />
              <Row label="Joined" value={new Date(u.createdAt).toLocaleDateString()} />
              {u.driverProfile && (
                <Row label="Driver rating" value={`${u.driverProfile.ratingAvg?.toFixed(1) ?? '—'} ★`} />
              )}
            </div>

            {/* Recent trips */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent Trips</h4>
              {data!.recentTrips.length === 0 ? (
                <p className="text-sm text-slate-400">No trips yet</p>
              ) : (
                <ul className="space-y-2">
                  {data!.recentTrips.slice(0, 6).map((t) => (
                    <li key={t.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {t.pickupAddress} → {t.destinationAddress}
                        </span>
                        <Badge
                          variant={t.status === 'COMPLETED' ? 'success' : ['CANCELLED', 'NO_DRIVER_FOUND'].includes(t.status) ? 'danger' : 'info'}
                        >
                          {t.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(t.requestedAt).toLocaleString()} · ${Number(t.fareEstimate ?? 0).toFixed(2)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Edit modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit User"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={() => edit.mutate()} disabled={edit.isPending}>
              {edit.isPending && <Loader2 size={14} className="animate-spin" />} Save changes
            </Button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); edit.mutate(); }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium">Full name</label>
            <Input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} required minLength={2} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Phone</label>
            <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+252 ..." />
          </div>
        </form>
      </Modal>

      {/* Suspend confirm */}
      <ConfirmDialog
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        onConfirm={async () => { await suspend.mutateAsync(true); }}
        title="Suspend user?"
        description={`${u?.fullName ?? 'This user'} will no longer be able to log in or request rides. You can re-activate them at any time.`}
        confirmLabel="Suspend"
      />
    </>
  );
}
