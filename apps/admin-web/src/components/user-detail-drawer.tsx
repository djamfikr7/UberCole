'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Ban, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Drawer, Modal } from '@/components/ui/overlay';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

/**
 * User detail drawer + edit modal + suspend/ban lifecycle (GapAnalysis row 2).
 * Suspension supports TEMPORARY (durationHours) / PERMANENT with a required
 * reason; re-activation goes through /lift-suspension; ban/unban are separate.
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
      <span className="shrink-0 text-muted-foreground dark:text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground dark:text-foreground">{value}</span>
    </div>
  );
}

export function UserDetailDrawer({ userId, onClose }: { userId: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', phone: '' });
  const [suspendForm, setSuspendForm] = useState({ type: 'TEMPORARY' as 'TEMPORARY' | 'PERMANENT', reason: '', durationHours: '24' });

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
    mutationFn: (s: typeof suspendForm) =>
      api.post(`/api/v1/admin/users/${userId}/suspend`, {
        type: s.type,
        reason: s.reason.trim(),
        ...(s.type === 'TEMPORARY' ? { durationHours: Math.max(1, Number(s.durationHours) || 24) } : {}),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      qc.invalidateQueries({ queryKey: ['users'] });
      setSuspendOpen(false);
      toast('User suspended');
    },
    onError: () => toast('Action failed', 'error'),
  });

  const reactivate = useMutation({
    mutationFn: () => api.post(`/api/v1/admin/users/${userId}/lift-suspension`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      qc.invalidateQueries({ queryKey: ['users'] });
      toast('Suspension lifted');
    },
    onError: () => toast('Action failed', 'error'),
  });

  const toggleBan = useMutation({
    mutationFn: (ban: boolean) => api.post(`/api/v1/admin/users/${userId}/${ban ? 'ban' : 'unban'}`),
    onSuccess: (_d, ban) => {
      qc.invalidateQueries({ queryKey: ['admin-user', userId] });
      qc.invalidateQueries({ queryKey: ['users'] });
      toast(ban ? 'User banned' : 'User unbanned');
    },
    onError: () => toast('Action failed', 'error'),
  });

  const u = data?.user;
  const isSuspended = u?.status === 'SUSPENDED';
  const isBanned = u?.status === 'BANNED';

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
                <Button variant="primary" size="sm" onClick={() => reactivate.mutate()} disabled={reactivate.isPending}>
                  <CheckCircle2 size={14} /> Re-activate
                </Button>
              ) : !isBanned ? (
                <Button variant="danger" size="sm" onClick={() => { setSuspendForm({ type: 'TEMPORARY', reason: '', durationHours: '24' }); setSuspendOpen(true); }}>
                  <Ban size={14} /> Suspend
                </Button>
              ) : null}
              <Button
                variant={isBanned ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => toggleBan.mutate(!isBanned)}
                disabled={toggleBan.isPending}
              >
                {isBanned ? 'Unban' : 'Ban'}
              </Button>
            </>
          )
        }
      >
        {isLoading || !u ? (
          <div className="flex justify-center py-16 text-muted-foreground">
            <Loader2 className="animate-spin" size={22} />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Identity */}
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary dark:bg-primary/40 dark:text-primary">
                {u.fullName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold">{u.fullName}</p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
            </div>

            <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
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
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recent Trips</h4>
              {data?.recentTrips.length === 0 ? (
                <p className="text-sm text-muted-foreground">No trips yet</p>
              ) : (
                <ul className="space-y-2">
                  {data?.recentTrips.slice(0, 6).map((t) => (
                    <li key={t.id} className="rounded-lg border border-border px-3 py-2 text-sm dark:border-border">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-muted-foreground dark:text-muted-foreground">
                          {t.pickupAddress} → {t.destinationAddress}
                        </span>
                        <Badge
                          variant={t.status === 'COMPLETED' ? 'success' : ['CANCELLED', 'NO_DRIVER_FOUND'].includes(t.status) ? 'danger' : 'info'}
                        >
                          {t.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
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

      {/* Suspend modal — type + reason + duration (GapAnalysis row 2) */}
      <Modal
        open={suspendOpen}
        onClose={() => setSuspendOpen(false)}
        title="Suspend user"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSuspendOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              size="sm"
              disabled={suspendForm.reason.trim().length < 3 || suspend.isPending}
              onClick={() => suspend.mutate(suspendForm)}
            >
              {suspend.isPending && <Loader2 size={14} className="animate-spin" />} Suspend
            </Button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); if (suspendForm.reason.trim().length >= 3) suspend.mutate(suspendForm); }}
        >
          <div>
            <label className="mb-1 block text-sm font-medium">Suspension type</label>
            <div className="flex gap-1">
              {(['TEMPORARY', 'PERMANENT'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSuspendForm((s) => ({ ...s, type: t }))}
                  className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                    suspendForm.type === t
                      ? 'border-danger bg-danger text-danger-foreground'
                      : 'border-border text-muted-foreground hover:bg-background dark:border-border dark:text-muted-foreground'
                  }`}
                >
                  {t === 'TEMPORARY' ? 'Temporary' : 'Permanent'}
                </button>
              ))}
            </div>
          </div>

          {suspendForm.type === 'TEMPORARY' && (
            <div>
              <label className="mb-1 block text-sm font-medium">Duration (hours)</label>
              <Input
                type="number"
                min={1}
                value={suspendForm.durationHours}
                onChange={(e) => setSuspendForm((s) => ({ ...s, durationHours: e.target.value }))}
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium">Reason (required)</label>
            <Input
              placeholder="e.g. Repeated no-shows / policy violation"
              value={suspendForm.reason}
              onChange={(e) => setSuspendForm((s) => ({ ...s, reason: e.target.value }))}
              autoFocus
            />
          </div>
        </form>
      </Modal>
    </>
  );
}
