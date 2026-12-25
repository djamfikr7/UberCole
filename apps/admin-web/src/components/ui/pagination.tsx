'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Pagination — 1785327741.png ("Pagination: 1/3" with numbered pages + Next).
 */
export function Pagination({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  if (pages <= 1) return null;

  // Compact window of page numbers around the current page (max 5 shown).
  const windowSize = 5;
  let start = Math.max(1, page - Math.floor(windowSize / 2));
  const end = Math.min(pages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const nums = Array.from({ length: end - start + 1 }, (_, i) => start + i);

  return (
    <div className="flex items-center justify-between gap-3 px-1 pt-3 text-sm">
      <span className="text-muted-foreground dark:text-muted-foreground">
        Page {page} of {pages}
      </span>
      <div className="flex items-center gap-1">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent dark:border-border dark:text-muted-foreground dark:hover:bg-card"
          aria-label="Previous page"
        >
          <ChevronLeft size={16} />
        </button>
        {nums.map((n) => (
          <button
            key={n}
            onClick={() => onPageChange(n)}
            className={cn(
              'h-8 min-w-8 rounded-md px-2 font-medium',
              n === page
                ? 'bg-background text-white dark:bg-primary dark:text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted dark:text-muted-foreground dark:hover:bg-card'
            )}
          >
            {n}
          </button>
        ))}
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pages}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted disabled:opacity-40 disabled:hover:bg-transparent dark:border-border dark:text-muted-foreground dark:hover:bg-card"
          aria-label="Next page"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
