'use client';

/**
 * A-015 Ratings Moderation
 * Review feed (all / low / flagged), flag an inappropriate review or remove it.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Flag, Loader2, Star, Trash2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';

interface Review {
  id: string;
  stars: number;
  comment: string | null;
  flagged: boolean;
  fromUser: { fullName: string; role: string };
  toUser: { fullName: string };
  trip: { pickupAddress: string; destinationAddress: string } | null;
  createdAt: string;
}

type Tab = 'all' | 'low' | 'flagged';

const TABS: [Tab, string][] = [
  ['all', 'All reviews'],
  ['low', 'Low (1–2★)'],
  ['flagged', 'Flagged'],
];

function Stars({ count }: { count: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${count} of 5 stars`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} size={13} className={cn('text-accent', i < count ? 'fill-current' : 'opacity-25')} />
      ))}
    </span>
  );
}

export default function RatingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>('all');
  const [removeId, setRemoveId] = useState<string | null>(null);

  const params = tab === 'low' ? '?maxStars=2' : tab === 'flagged' ? '?flagged=true' : '';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-ratings', tab],
    queryFn: () => api.get<{ ratings: Review[] }>(`/api/v1/admin/ratings${params}`),
  });

  const flag = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/ratings/${id}/flag`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ratings'] });
      toast('Review flagged');
    },
    onError: () => toast('Failed to flag review', 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/admin/ratings/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-ratings'] });
      toast('Review removed');
    },
    onError: () => toast('Failed to remove review', 'error'),
  });

  const reviews = data?.ratings ?? [];

  return (
    <div className="space-y-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Ratings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Moderate rider and driver reviews</p>
        </div>
        <Badge variant="info">{reviews.length} shown</Badge>
      </header>

      <div className="flex w-fit gap-1 rounded-lg border border-border bg-white p-1 dark:border-border dark:bg-card">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
              tab === key
                ? 'bg-background text-white dark:bg-primary'
                : 'text-muted-foreground hover:bg-muted dark:text-muted-foreground dark:hover:bg-elevated'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState
          title="Failed to load ratings"
          onRetry={() => refetch()}
          className="rounded-lg border border-border bg-white dark:border-border dark:bg-card"
        />
      ) : isLoading ? (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
          <TableSkeleton rows={5} cols={4} />
        </div>
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<Star size={24} />}
          title="No reviews found"
          description={tab === 'flagged' ? 'No reviews have been flagged.' : tab === 'low' ? 'No low-rated reviews.' : 'Reviews will appear here once riders and drivers rate each other.'}
          className="rounded-lg border border-dashed border-border bg-white dark:border-border dark:bg-card/40"
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <Card key={r.id} className={cn('p-4', r.flagged && 'border-danger/40 bg-danger/5 dark:border-danger/40')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars count={r.stars} />
                    <span className="text-xs text-muted-foreground">
                      {r.fromUser.fullName} ({r.fromUser.role}) → {r.toUser.fullName}
                    </span>
                    {r.flagged && <Badge variant="danger">flagged</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {r.comment || <em className="text-muted-foreground">No comment</em>}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.trip ? `${r.trip.pickupAddress} → ${r.trip.destinationAddress} · ` : ''}
                    {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  {!r.flagged && (
                    <Button size="sm" variant="outline" onClick={() => flag.mutate(r.id)} disabled={flag.isPending}>
                      {flag.isPending && flag.variables === r.id ? <Loader2 size={13} className="animate-spin" /> : <Flag size={13} />}
                      Flag
                    </Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => setRemoveId(r.id)} disabled={remove.isPending}>
                    <Trash2 size={13} /> Remove
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!removeId}
        onClose={() => setRemoveId(null)}
        title="Remove this review?"
        description="The review is permanently deleted. This cannot be undone."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removeId) return;
          try {
            await remove.mutateAsync(removeId);
          } catch {
            /* reported by the mutation's onError toast */
          }
        }}
      />
    </div>
  );
}
