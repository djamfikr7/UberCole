import type { LucideIcon } from 'lucide-react';
import { Card } from './card';
import { Skeleton } from './state-views';
import { cn } from '@/lib/cn';

/**
 * KPI stat card — 1785327741.png (label above, large bold value, tinted icon).
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  iconClass,
  loading,
  className,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  iconClass?: string;
  loading?: boolean;
  className?: string;
}) {
  return (
    <Card className={cn('p-5', className)}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground dark:text-muted-foreground">{label}</p>
          {loading ? (
            <Skeleton className="mt-2 h-7 w-20" />
          ) : (
            <p className="mt-1 truncate text-2xl font-bold text-foreground dark:text-foreground">{value}</p>
          )}
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted dark:bg-elevated/60', iconClass)}>
          <Icon size={20} />
        </div>
      </div>
    </Card>
  );
}
