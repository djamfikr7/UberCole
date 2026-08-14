'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Send } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-014 Notification Composer — 1785335029.png
 * Compose a broadcast, preview it live, and review send history (from the audit log).
 */

interface BroadcastForm {
  title: string;
  body: string;
  targetRole: 'RIDER' | 'DRIVER' | 'ALL';
  audience: 'ACTIVE' | 'ALL';
  cityId: string;
}

interface City {
  id: string;
  name: string;
}

const EMPTY: BroadcastForm = { title: '', body: '', targetRole: 'ALL', audience: 'ACTIVE', cityId: '' };

interface HistoryEntry {
  id: string;
  createdAt: string;
  changes: { title?: string; targetRole?: string; audience?: string; recipientCount?: number } | null;
}

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<BroadcastForm>(EMPTY);
  const [confirming, setConfirming] = useState(false);

  const { data: history, isLoading: historyLoading, error: historyError, refetch } = useQuery({
    queryKey: ['broadcast-history'],
    queryFn: () =>
      api.get<{ logs: HistoryEntry[] }>('/api/v1/admin-ext/audit-logs?action=SEND_BROADCAST&limit=10'),
  });

  // City targeting (GapAnalysis: broadcast lacked city filter)
  const { data: cities } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get<{ cities: City[] }>('/api/v1/cities'),
  });

  const send = useMutation({
    mutationFn: (body: BroadcastForm) =>
      api.post<{ recipientCount: number }>('/api/v1/admin/notifications/broadcast', body),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['broadcast-history'] });
      setForm(EMPTY);
      toast(`Sent to ${res.recipientCount} recipient${res.recipientCount === 1 ? '' : 's'}`);
    },
    onError: () => toast('Broadcast failed', 'error'),
  });

  const roleLabel = { RIDER: 'Riders', DRIVER: 'Drivers', ALL: 'Riders & Drivers' }[form.targetRole];
  const canSend = form.title.trim().length > 0 && form.body.trim().length > 0;

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Notifications</h1>
        <p className="mt-1 text-sm text-slate-500">Broadcast a message to riders and drivers</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Composer */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="mb-4 flex items-center gap-2">
            <Bell size={16} className="text-slate-400" />
            <h2 className="text-sm font-semibold">Compose broadcast</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium">Title</label>
              <Input
                placeholder="e.g. Scheduled maintenance tonight"
                maxLength={200}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-sm font-medium">Message</label>
                <span className="text-xs text-slate-400">{form.body.length}/1000</span>
              </div>
              <textarea
                className="h-28 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800"
                placeholder="Write the notification body…"
                maxLength={1000}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Audience role</label>
              <div className="flex gap-1">
                {(['ALL', 'RIDER', 'DRIVER'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setForm({ ...form, targetRole: r })}
                    className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      form.targetRole === r
                        ? 'border-sky-500 bg-sky-500 text-white'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {{ ALL: 'Everyone', RIDER: 'Riders', DRIVER: 'Drivers' }[r]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">Account status</label>
              <div className="flex gap-1">
                {(['ACTIVE', 'ALL'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setForm({ ...form, audience: a })}
                    className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      form.audience === a
                        ? 'border-sky-500 bg-sky-500 text-white'
                        : 'border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {a === 'ACTIVE' ? 'Active accounts' : 'All accounts'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">City (optional)</label>
              <select
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
                value={form.cityId}
                onChange={(e) => setForm({ ...form, cityId: e.target.value })}
              >
                <option value="">All cities</option>
                {(cities?.cities ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <Button className="w-full" disabled={!canSend} onClick={() => setConfirming(true)}>
              <Send size={14} /> Send Broadcast
            </Button>
          </div>
        </section>

        {/* Live preview + history */}
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800/40">
            <h2 className="mb-3 text-sm font-semibold">Live preview</h2>
            <div className="rounded-2xl bg-slate-100 p-4 dark:bg-slate-900">
              <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-white">
                    <Bell size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold">{form.title || 'Notification title'}</p>
                      <Badge variant="info">{roleLabel}</Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {form.body || 'Your message preview appears here as you type.'}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">UberCole · now</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800/40">
            <h2 className="mb-3 text-sm font-semibold">Recent broadcasts</h2>
            {historyError ? (
              <ErrorState title="Failed to load history" onRetry={() => refetch()} />
            ) : historyLoading ? (
              <TableSkeleton rows={3} cols={2} />
            ) : !history?.logs.length ? (
              <EmptyState icon={<Bell size={20} />} title="No broadcasts yet" description="Sent broadcasts will appear here." />
            ) : (
              <div className="space-y-2">
                {history.logs.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 dark:border-slate-700">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{h.changes?.title ?? 'Untitled'}</p>
                      <p className="text-xs text-slate-400">
                        {h.changes?.targetRole ?? 'ALL'} · {new Date(h.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="success">{h.changes?.recipientCount ?? 0} sent</Badge>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          await send.mutateAsync(form);
        }}
        title="Send this broadcast?"
        description={`"${form.title}" will be delivered to ${roleLabel.toLowerCase()} (${form.audience === 'ACTIVE' ? 'active accounts' : 'all accounts'})${form.cityId ? ' in the selected city' : ' in all cities'}. This cannot be recalled.`}
        confirmLabel={send.isPending ? 'Sending…' : 'Send'}
      />
    </div>
  );
}
