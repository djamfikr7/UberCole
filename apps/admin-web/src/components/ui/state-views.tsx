'use client';

import type { ReactNode } from 'react';
import { Inbox, AlertCircle, WifiOff, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/cn';

/**
 * State views — design/mockups/screen-templates/1785334964.png
 * Empty / Loading / Error / Offline patterns shared across all admin screens.
 */

// ─── Empty State ─────────────────────────────────────────────
export function EmptyState({
  icon,
  title = 'No items yet',
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-14 px-6 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground dark:bg-card dark:text-muted-foreground">
        {icon ?? <Inbox size={26} />}
      </div>
      <p className="text-sm font-semibold text-foreground dark:text-foreground">{title}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground dark:text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Error State ─────────────────────────────────────────────
export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center py-14 px-6 text-center', className)}>
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-danger/5 text-danger dark:bg-danger/30 dark:text-danger">
        <AlertCircle size={26} />
      </div>
      <p className="text-sm font-semibold text-foreground dark:text-foreground">{title}</p>
      {description && <p className="mt-1 text-sm text-muted-foreground dark:text-muted-foreground">{description}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </Button>
      )}
    </div>
  );
}

// ─── Loading Skeleton ────────────────────────────────────────
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-muted dark:bg-elevated', className)} />;
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className={cn('h-4 flex-1', c === 0 && 'max-w-[120px]')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-lg border border-border bg-white p-5 dark:border-border dark:bg-card', className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-7 w-16" />
    </div>
  );
}

// ─── Offline Banner ──────────────────────────────────────────
export function OfflineBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm dark:border-border dark:bg-card">
      <WifiOff size={16} className="shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="font-medium text-foreground dark:text-muted-foreground">Offline — limited functionality</p>
        <p className="text-xs text-muted-foreground dark:text-muted-foreground">Cached content available</p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="ml-auto shrink-0 text-sm font-medium text-primary underline dark:text-primary">
          Retry now
        </button>
      )}
    </div>
  );
}
