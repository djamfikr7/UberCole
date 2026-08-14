import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Variant = 'neutral' | 'success' | 'danger' | 'warning' | 'info';
const STYLES: Record<Variant, string> = {
  neutral: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  success: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  danger: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  info: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
};

export function Badge({ children, variant = 'neutral' }: { children: ReactNode; variant?: Variant }) {
  return (
    <span className={cn('inline-flex px-2 py-0.5 rounded-full text-xs font-medium', STYLES[variant])}>
      {children}
    </span>
  );
}
