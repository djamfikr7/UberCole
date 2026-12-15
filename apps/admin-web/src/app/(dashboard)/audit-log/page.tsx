'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, ScrollText, Search } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';

/**
 * A-018 Audit Log Viewer — 1785335029.png
 * Searchable, filterable, paginated trail of every admin action.
 */

interface AuditEntry {
  id: string;
  adminId: string;
  action: string;
  resource: string;
  resourceId: string | null;
  changes: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

interface AuditResponse {
  logs: AuditEntry[];
  total: number;
  page: number;
  limit: number;
}

const RESOURCES = ['User', 'DriverProfile', 'Trip', 'Payment', 'Promotion', 'PricingRule', 'WalletTopUp', 'FeatureFlag', 'Notification', 'VerificationDocument'];

function actionVariant(action: string): 'success' | 'info' | 'danger' | 'warning' | 'neutral' {
  if (/^(CREATE|APPROVE|CONFIRM|LIFT)/.test(action)) return 'success';
  if (/^UPDATE/.test(action)) return 'info';
  if (/^(DELETE|REJECT|SUSPEND)/.test(action)) return 'danger';
  if (/^(SEND|FEATURE_FLAG)/.test(action)) return 'warning';
  return 'neutral';
}

function shortId(id: string | null): string {
  return id ? id.slice(0, 8) : '—';
}

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const [resource, setResource] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const limit = 25;
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', page, resource, dateFrom, dateTo],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (resource) params.set('resource', resource);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      return api.get<AuditResponse>(`/api/v1/admin-ext/audit-logs?${params}`);
    },
  });

  const logs = useMemo(() => {
    const all = data?.logs ?? [];
    if (!search.trim()) return all;
    const q = search.toLowerCase();
    return all.filter((l) =>
      l.action.toLowerCase().includes(q) ||
      l.adminId.toLowerCase().includes(q) ||
      (l.resourceId ?? '').toLowerCase().includes(q) ||
      JSON.stringify(l.changes ?? {}).toLowerCase().includes(q)
    );
  }, [data, search]);

  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-4 p-6">
      <div>
        <h1 className="text-2xl font-bold">Audit Log</h1>
        <p className="mt-1 text-sm text-muted-foreground">Immutable trail of every administrative action</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search action, admin, changes…"
            className="w-72 pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="h-10 rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
          value={resource}
          onChange={(e) => { setResource(e.target.value); setPage(1); }}
        >
          <option value="">All resources</option>
          {RESOURCES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <Input
          type="date"
          aria-label="From date"
          className="h-10 w-40"
          value={dateFrom}
          onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
        />
        <Input
          type="date"
          aria-label="To date"
          className="h-10 w-40"
          value={dateTo}
          onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
        />
        <span className="text-xs text-muted-foreground">{total} events</span>
      </div>

      {error ? (
        <ErrorState title="Failed to load audit log" onRetry={() => refetch()} className="rounded-lg border border-border bg-white dark:border-border dark:bg-card" />
      ) : (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
          {isLoading ? (
            <TableSkeleton rows={8} cols={6} />
          ) : logs.length === 0 ? (
            <EmptyState icon={<ScrollText size={20} />} title="No audit events" description={search ? 'Nothing matches your search on this page.' : 'Admin actions will appear here.'} />
          ) : (
            <>
              <Table>
                <THead>
                  <TR>
                    <TH className="w-8" /><TH>Time</TH><TH>Admin</TH><TH>Action</TH><TH>Resource</TH><TH>IP</TH>
                  </TR>
                </THead>
                <TBody>
                  {logs.map((l) => (
                    <LogRow key={l.id} entry={l} expanded={expanded === l.id} onToggle={() => setExpanded(expanded === l.id ? null : l.id)} />
                  ))}
                </TBody>
              </Table>
              <div className="border-t border-border px-4 py-3 dark:border-border">
                <Pagination page={page} pages={pages} onPageChange={setPage} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function LogRow({ entry: l, expanded, onToggle }: { entry: AuditEntry; expanded: boolean; onToggle: () => void }) {
  const hasChanges = l.changes && Object.keys(l.changes).length > 0;
  return (
    <>
      <TR className={hasChanges ? 'cursor-pointer' : undefined}>
        <TD>
          {hasChanges && (
            <button onClick={onToggle} aria-label="Toggle details" className="text-muted-foreground hover:text-muted-foreground">
              {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          )}
        </TD>
        <TD className="whitespace-nowrap text-xs text-muted-foreground">{new Date(l.createdAt).toLocaleString()}</TD>
        <TD className="font-mono text-xs text-muted-foreground">{shortId(l.adminId)}</TD>
        <TD><Badge variant={actionVariant(l.action)}>{l.action}</Badge></TD>
        <TD>
          <span className="font-medium">{l.resource}</span>{' '}
          <span className="font-mono text-xs text-muted-foreground">({shortId(l.resourceId)})</span>
        </TD>
        <TD className="font-mono text-xs text-muted-foreground">{l.ipAddress ?? '—'}</TD>
      </TR>
      {expanded && hasChanges && (
        <TR>
          <TD colSpan={6} className="bg-background dark:bg-background/50">
            <pre className="whitespace-pre-wrap font-mono text-xs text-muted-foreground dark:text-muted-foreground">{JSON.stringify(l.changes, null, 2)}</pre>
          </TD>
        </TR>
      )}
    </>
  );
}
