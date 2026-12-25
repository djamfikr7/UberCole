'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle, Ban, Eye, Gauge, ScanLine, ShieldAlert, ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';
import { TrustDetailDrawer } from '@/components/trust-detail-drawer';
import { cn } from '@/lib/cn';
import {
  scoreBarClass, scoreTextClass, severityVariant, stageVariant,
  type TrustDriver, type TrustDriversResponse, type TrustScanResponse, type TrustSummary,
} from '@/lib/trust';

/**
 * Trust & Safety — the gradual driver-trust ladder.
 * Live scan (read-only) of a page of drivers, per-driver explainable detail,
 * and a guarded fleet scan that can apply suspensions.
 */

const SUMMARY_CARDS: { key: keyof TrustSummary; label: string; icon: typeof ShieldCheck; iconClass?: string }[] = [
  { key: 'scanned', label: 'Scanned', icon: ScanLine },
  { key: 'normal', label: 'Normal', icon: ShieldCheck, iconClass: 'text-secondary' },
  { key: 'watch', label: 'Watch', icon: Eye, iconClass: 'text-primary' },
  { key: 'warning', label: 'Warning', icon: AlertTriangle, iconClass: 'text-accent' },
  { key: 'probation', label: 'Probation', icon: Gauge, iconClass: 'text-accent' },
  { key: 'review', label: 'Suspension review', icon: ShieldAlert, iconClass: 'text-danger' },
  { key: 'suspended', label: 'Suspended', icon: Ban, iconClass: 'text-danger' },
];

function worstSeverityVariant(driver: TrustDriver): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  if (driver.flags.length === 0) return 'success';
  const ranks = { HIGH: 3, MEDIUM: 2, LOW: 1 } as const;
  const worst = driver.flags.reduce((max, flag) => (ranks[flag.severity] > ranks[max] ? flag.severity : max), 'LOW' as 'LOW' | 'MEDIUM' | 'HIGH');
  return severityVariant(worst);
}

export default function TrustPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['trust-drivers'],
    queryFn: () => api.get<TrustDriversResponse>('/api/v1/admin/trust/drivers?limit=100'),
  });

  const scan = useMutation({
    mutationFn: () => api.post<TrustScanResponse>('/api/v1/admin/trust/scan', { apply: true }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['trust-drivers'] });
      qc.invalidateQueries({ queryKey: ['trust-driver'] });
      toast(
        res.applied > 0
          ? `Scan complete — ${res.applied} driver${res.applied === 1 ? '' : 's'} suspended`
          : 'Scan complete — no suspensions applied',
      );
    },
    onError: () => toast('Scan & enforce failed', 'error'),
  });

  const summary = data?.summary;
  const drivers = data?.drivers ?? [];

  return (
    <div className="space-y-4 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Trust &amp; Safety</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Explainable driver risk scores, flags and staged enforcement
          </p>
        </div>
        <Button variant="danger" onClick={() => setConfirmOpen(true)} disabled={scan.isPending}>
          <ScanLine size={14} /> Scan &amp; enforce
        </Button>
      </header>

      {/* Summary counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        {SUMMARY_CARDS.map((card) => (
          <StatCard
            key={card.key}
            label={card.label}
            value={summary ? String(summary[card.key]) : '0'}
            icon={card.icon}
            iconClass={card.iconClass}
            loading={isLoading}
          />
        ))}
      </div>

      {error ? (
        <ErrorState
          title="Failed to load trust scan"
          description="The trust engine did not answer. Check that the backend is running."
          onRetry={() => refetch()}
          className="rounded-lg border border-border bg-white dark:border-border dark:bg-card"
        />
      ) : (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
          {isLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : drivers.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={26} className="text-secondary" />}
              title="No drivers to assess"
              description="The scan returned no driver profiles."
            />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR>
                    <TH>Driver</TH><TH>Status</TH><TH>Score</TH><TH>Stage</TH><TH>Flags</TH><TH>Recommended</TH>
                  </TR>
                </THead>
                <TBody>
                  {drivers.map((d) => (
                    <TR key={d.driverProfileId} className="cursor-pointer" onClick={() => setSelectedId(d.driverProfileId)}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-xs font-bold text-secondary dark:bg-secondary/40 dark:text-secondary">
                            {d.fullName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium">{d.fullName}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">{d.driverProfileId.slice(0, 8)}</p>
                          </div>
                        </div>
                      </TD>
                      <TD><Badge variant="neutral">{d.status.replace(/_/g, ' ')}</Badge></TD>
                      <TD>
                        <div className="flex items-center gap-2">
                          <span className={cn('w-7 font-mono text-sm font-semibold', scoreTextClass(d.score))}>{d.score}</span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted dark:bg-elevated">
                            <div className={cn('h-full rounded-full', scoreBarClass(d.score))} style={{ width: `${d.score}%` }} />
                          </div>
                        </div>
                      </TD>
                      <TD><Badge variant={stageVariant(d.stage)}>{d.stage.replace(/_/g, ' ')}</Badge></TD>
                      <TD>
                        {d.flags.length === 0 ? (
                          <span className="text-xs text-muted-foreground">none</span>
                        ) : (
                          <Badge variant={worstSeverityVariant(d)}>{d.flags.length} flag{d.flags.length === 1 ? '' : 's'}</Badge>
                        )}
                      </TD>
                      <TD className="text-xs text-muted-foreground">{d.recommendedAction.replace(/_/g, ' ')}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </div>
      )}

      <TrustDetailDrawer driverId={selectedId} onClose={() => setSelectedId(null)} />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Scan & enforce the trust ladder?"
        description="This scans up to 100 drivers and applies the results. Drivers at SUSPENSION REVIEW may be suspended immediately — temporarily, or permanently after repeated offences. Warning and probation stages are only recorded in the audit trail. Continue?"
        confirmLabel="Scan & enforce"
        onConfirm={async () => {
          try {
            await scan.mutateAsync();
          } catch {
            /* reported by the mutation's onError toast */
          }
        }}
      />
    </div>
  );
}
