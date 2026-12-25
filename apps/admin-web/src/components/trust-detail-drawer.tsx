'use client';

import { useQuery } from '@tanstack/react-query';
import { Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Drawer } from '@/components/ui/overlay';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/state-views';
import { cn } from '@/lib/cn';
import {
  humanize,
  scoreBarClass,
  scoreTextClass,
  severityVariant,
  stageVariant,
  type TrustDriver,
} from '@/lib/trust';

/**
 * Trust & Safety detail drawer — one driver's explainable score:
 * stage, risk flags, reasons and the per-component breakdown.
 */

const COMPONENT_MAX: Record<string, number> = {
  rating: 30,
  acceptance: 10,
  cancellation: 15,
  cash: 20,
  complaints: 10,
  flags: 15,
  suspensions: 8,
};

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-muted-foreground dark:text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground dark:text-foreground">{value}</span>
    </div>
  );
}

function ScoreBar({ score, className }: { score: number; className?: string }) {
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-muted dark:bg-elevated', className)}>
      <div className={cn('h-full rounded-full transition-all', scoreBarClass(score))} style={{ width: `${Math.min(100, Math.max(0, score))}%` }} />
    </div>
  );
}

export function TrustDetailDrawer({ driverId, onClose }: { driverId: string | null; onClose: () => void }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['trust-driver', driverId],
    queryFn: () => api.get<{ driver: TrustDriver }>(`/api/v1/admin/trust/drivers/${driverId}`),
    enabled: !!driverId,
  });

  const d = data?.driver;

  return (
    <Drawer open={!!driverId} onClose={onClose} title="Trust Assessment" width="max-w-lg">
      {isLoading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="animate-spin" size={22} />
        </div>
      ) : error ? (
        <ErrorState title="Failed to load assessment" description="The trust engine did not answer." onRetry={() => refetch()} />
      ) : !d ? (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
          <ShieldAlert size={24} className="mb-2" />
          <p className="text-sm">No assessment available for this driver.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Identity + stage */}
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary/10 text-lg font-bold text-secondary dark:bg-secondary/40 dark:text-secondary">
              {d.fullName.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{d.fullName}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">{d.driverProfileId}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge variant={stageVariant(d.stage)}>{humanize(d.stage)}</Badge>
              <Badge variant="neutral">{d.status.replace(/_/g, ' ')}</Badge>
            </div>
          </div>

          {/* Score */}
          <div className="rounded-lg border border-border p-4 dark:border-border">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Trust score</p>
                <p className={cn('mt-1 text-3xl font-bold', scoreTextClass(d.score))}>
                  {d.score}
                  <span className="text-base font-normal text-muted-foreground"> / 100</span>
                </p>
              </div>
              <Badge variant={d.recommendedAction === 'NONE' ? 'success' : d.recommendedAction.endsWith('SUSPENSION') ? 'danger' : 'warning'}>
                {humanize(d.recommendedAction)}
              </Badge>
            </div>
            <ScoreBar score={d.score} className="mt-3" />
            {d.applied && (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-danger">
                <ShieldAlert size={13} /> {d.applied.type} suspension applied ({d.applied.suspensionId.slice(0, 8)})
              </p>
            )}
          </div>

          {/* Risk flags */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Risk flags ({d.flags.length})
            </h4>
            {d.flags.length === 0 ? (
              <p className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground dark:border-border">
                <ShieldCheck size={15} className="text-secondary" /> No risk flags raised.
              </p>
            ) : (
              <ul className="space-y-2">
                {d.flags.map((flag) => (
                  <li key={flag.code} className="rounded-lg border border-border px-3 py-2 dark:border-border">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{humanize(flag.code)}</span>
                      <Badge variant={severityVariant(flag.severity)}>{flag.severity}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{flag.detail}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Reasons */}
          {d.reasons.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Why</h4>
              <ul className="space-y-1">
                {d.reasons.map((reason, i) => (
                  <li key={`${reason}-${i}`} className="flex gap-2 text-sm text-muted-foreground">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                    {reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Component breakdown */}
          <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
            <h4 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Score components</h4>
            {Object.entries(d.components).map(([key, value]) => {
              const max = COMPONENT_MAX[key] ?? Math.max(1, Math.abs(value));
              const pct = Math.min(100, (Math.abs(value) / max) * 100);
              return (
                <div key={key} className="py-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="capitalize text-muted-foreground">{key}</span>
                    <span className={cn('font-mono font-medium', value < 0 ? 'text-danger' : 'text-foreground')}>
                      {value > 0 ? '+' : ''}{value}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted dark:bg-elevated">
                    <div className={cn('h-full rounded-full', value < 0 ? 'bg-danger' : 'bg-primary')} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
            <Row label="User ID" value={<code className="text-xs">{d.userId}</code>} />
            <Row label="Driver status" value={d.status.replace(/_/g, ' ')} />
          </div>
        </div>
      )}
    </Drawer>
  );
}
