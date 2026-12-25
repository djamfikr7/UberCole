'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Loader2, ScrollText, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

// ─── Audit chain verification (GET /admin-ext/audit-logs/verify) ────────────
// 200 = intact, 409 = tampering (same report shape, ok:false + breaks).

interface ChainBreak {
  kind: string;
  seq?: string;
  auditLogId?: string;
  detail: string;
}

interface ChainVerification {
  ok: boolean;
  algorithm: 'sha256' | 'md5';
  checked: number;
  auditRows: number;
  breaks: ChainBreak[];
  head: { lastSeq: string; lastHash: string } | null;
}

function isChainVerification(value: unknown): value is ChainVerification {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.ok === 'boolean' &&
    typeof v.algorithm === 'string' &&
    typeof v.checked === 'number' &&
    Array.isArray(v.breaks)
  );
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

  const verify = useMutation({
    mutationFn: async (): Promise<ChainVerification> => {
      try {
        return await api.get<ChainVerification>('/api/v1/admin-ext/audit-logs/verify');
      } catch (e) {
        // 409 is a successful verification that found tampering: the body is
        // the same report, delivered through ApiError.details.
        if (e instanceof ApiError && e.status === 409 && isChainVerification(e.details)) return e.details;
        throw e;
      }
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
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Audit Log</h1>
          <p className="mt-1 text-sm text-muted-foreground">Immutable trail of every administrative action</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => verify.mutate()} disabled={verify.isPending}>
          {verify.isPending ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
          Verify chain
        </Button>
      </header>

      {verify.data && <ChainReport report={verify.data} />}

      {verify.error && (
        <ErrorState
          title="Chain verification failed"
          description={verify.error instanceof ApiError ? verify.error.message : 'Unexpected error while verifying the audit chain.'}
          onRetry={() => verify.mutate()}
          className="rounded-lg border border-border bg-white dark:border-border dark:bg-card"
        />
      )}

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

// ─── Chain verification report ──────────────────────────────
function ChainReport({ report }: { report: ChainVerification }) {
  if (report.ok) {
    return (
      <div className="rounded-lg border border-secondary/30 bg-secondary/5 p-4 dark:border-secondary/40 dark:bg-secondary/10">
        <div className="flex items-center gap-2 text-sm font-semibold text-secondary">
          <ShieldCheck size={16} /> Chain intact
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Verified {report.checked} chain link{report.checked === 1 ? '' : 's'} against {report.auditRows} audit
          row{report.auditRows === 1 ? '' : 's'} using {report.algorithm.toUpperCase()}.
        </p>
        {report.head && (
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            head seq {report.head.lastSeq} · {report.head.lastHash.slice(0, 16)}…
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-danger/30 bg-danger/5 p-4 dark:border-danger/40 dark:bg-danger/10">
      <div className="flex items-center gap-2 text-sm font-semibold text-danger">
        <ShieldAlert size={16} /> Tampering detected
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {report.breaks.length} break point{report.breaks.length === 1 ? '' : 's'} found while checking {report.checked} chain
        link{report.checked === 1 ? '' : 's'} ({report.algorithm.toUpperCase()}).
      </p>
      <ul className="mt-3 space-y-2">
        {report.breaks.map((b, i) => (
          <li key={`${b.kind}-${b.seq ?? b.auditLogId ?? i}`} className="rounded-md border border-danger/20 bg-white px-3 py-2 dark:bg-card">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="danger">{b.kind.replace(/_/g, ' ')}</Badge>
              {b.seq && <span className="font-mono text-xs text-muted-foreground">seq {b.seq}</span>}
              {b.auditLogId && <span className="font-mono text-xs text-muted-foreground">audit {b.auditLogId.slice(0, 8)}</span>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{b.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
