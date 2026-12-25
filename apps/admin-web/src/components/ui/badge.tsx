import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Variant = 'neutral' | 'success' | 'danger' | 'warning' | 'info';
const STYLES: Record<Variant, string> = {
  neutral: 'bg-muted text-foreground dark:bg-elevated dark:text-muted-foreground',
  success: 'bg-secondary/10 text-secondary dark:bg-secondary/40 dark:text-secondary',
  danger: 'bg-danger/10 text-danger dark:bg-danger/40 dark:text-danger',
  warning: 'bg-accent/15 text-accent dark:bg-accent/40 dark:text-accent',
  info: 'bg-primary/10 text-primary dark:bg-primary/40 dark:text-primary',
};

export function Badge({ children, variant = 'neutral' }: { children: ReactNode; variant?: Variant }) {
  return (
    <span className={cn('inline-flex px-2 py-0.5 rounded-full text-xs font-medium', STYLES[variant])}>
      {children}
    </span>
  );
}
