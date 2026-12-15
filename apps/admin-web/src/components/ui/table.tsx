import type { ReactNode, HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border dark:border-border overflow-hidden">
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-background dark:bg-card text-left text-xs uppercase tracking-wide text-muted-foreground">{children}</thead>;
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="divide-y divide-border dark:divide-border bg-white dark:bg-background">{children}</tbody>;
}

export function TR({ children, ...rest }: HTMLAttributes<HTMLTableRowElement> & { children: ReactNode }) {
  return <tr className="hover:bg-background dark:hover:bg-card/40" {...rest}>{children}</tr>;
}

export function TH({ children, className, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { children?: ReactNode }) {
  return <th className={cn('px-4 py-3 font-medium', className)} {...rest}>{children}</th>;
}

export function TD({ children, className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { children?: ReactNode }) {
  return <td className={cn('px-4 py-3', className)} {...rest}>{children}</td>;
}
