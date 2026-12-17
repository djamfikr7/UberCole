'use client';

/**
 * A-013 Support Ticket Management
 * Ticket queue with priority/SLA, detail thread, reply and resolve.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LifeBuoy, Loader2, MessageSquare, Send } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';

interface SupportMessage {
  id: string;
  content: string;
  senderRole: string;
  createdAt: string;
}

interface Ticket {
  id: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  userId: string;
  assignedTo: string | null;
  createdAt: string;
  messages?: SupportMessage[];
}

type TicketDetail = Ticket & { messages: SupportMessage[] };

interface TicketsResponse {
  tickets: Ticket[];
  total: number;
  page: number;
  limit: number;
}

function priorityVariant(p: string): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  if (p === 'urgent') return 'danger';
  if (p === 'high') return 'warning';
  if (p === 'medium') return 'info';
  return 'neutral';
}

function statusVariant(s: string): 'neutral' | 'success' | 'danger' | 'warning' | 'info' {
  if (s === 'open') return 'warning';
  if (s === 'in_progress') return 'info';
  if (s === 'resolved') return 'success';
  return 'neutral';
}

export default function SupportPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const tickets = useQuery({
    queryKey: ['support-tickets'],
    queryFn: () => api.get<TicketsResponse>('/api/v1/support/tickets?limit=50'),
  });

  const detail = useQuery({
    queryKey: ['support-ticket', selectedId],
    queryFn: () => api.get<{ ticket: TicketDetail }>(`/api/v1/support/tickets/${selectedId}`),
    enabled: !!selectedId,
  });

  const sendReply = useMutation({
    mutationFn: ({ id, content }: { id: string; content: string }) =>
      api.post(`/api/v1/support/tickets/${id}/reply`, { content }),
    onSuccess: () => {
      setReply('');
      qc.invalidateQueries({ queryKey: ['support-ticket', selectedId] });
      qc.invalidateQueries({ queryKey: ['support-tickets'] });
      toast('Reply sent');
    },
    onError: () => toast('Reply failed', 'error'),
  });

  const resolve = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/support/tickets/${id}/resolve`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['support-tickets'] });
      setSelectedId(null);
      toast('Ticket resolved');
    },
    onError: () => toast('Failed to resolve ticket', 'error'),
  });

  const rows = tickets.data?.tickets ?? [];
  const ticket = detail.data?.ticket;

  return (
    <div className="space-y-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Support</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ticket queue, conversations and resolution</p>
        </div>
        <Badge variant="info">{tickets.data?.total ?? 0} tickets</Badge>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Ticket queue */}
        <Card className="overflow-hidden lg:col-span-1">
          <div className="border-b border-border px-4 py-3 dark:border-border">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Queue</h2>
          </div>

          {tickets.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2 rounded-lg border border-border p-3 dark:border-border">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : tickets.error ? (
            <ErrorState title="Failed to load tickets" onRetry={() => tickets.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState icon={<LifeBuoy size={22} />} title="No tickets" description="Rider and driver tickets will appear here." />
          ) : (
            <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto dark:divide-border">
              {rows.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      'w-full px-4 py-3 text-left transition-colors hover:bg-background dark:hover:bg-card/60',
                      selectedId === t.id && 'bg-primary/5 dark:bg-primary/10'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={priorityVariant(t.priority)}>{t.priority}</Badge>
                      <span className="text-xs text-muted-foreground">{t.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="mt-1 truncate text-sm font-medium">{t.subject}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {t.category.replace(/_/g, ' ')} · {new Date(t.createdAt).toLocaleDateString()}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Conversation */}
        <Card className="lg:col-span-2">
          {!selectedId ? (
            <EmptyState
              icon={<MessageSquare size={24} />}
              title="Select a ticket"
              description="Pick a ticket from the queue to read the thread and reply."
              className="h-full"
            />
          ) : detail.isLoading ? (
            <div className="space-y-4 p-6">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
              <div className="space-y-2 pt-4">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-4/5" />
                <Skeleton className="h-14 w-full" />
              </div>
            </div>
          ) : detail.error ? (
            <ErrorState title="Failed to load ticket" onRetry={() => detail.refetch()} />
          ) : ticket ? (
            <div className="flex h-full flex-col">
              <div className="border-b border-border px-5 py-4 dark:border-border">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">{ticket.subject}</h2>
                  <Badge variant={statusVariant(ticket.status)}>{ticket.status.replace(/_/g, ' ')}</Badge>
                  <Badge variant={priorityVariant(ticket.priority)}>{ticket.priority}</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {ticket.category.replace(/_/g, ' ')} · opened {new Date(ticket.createdAt).toLocaleString()}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">{ticket.description}</p>
              </div>

              <div className="max-h-[46vh] flex-1 space-y-3 overflow-y-auto px-5 py-4">
                {ticket.messages.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No messages yet.</p>
                ) : (
                  ticket.messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        'max-w-[85%] rounded-lg border px-3 py-2 text-sm',
                        m.senderRole === 'admin'
                          ? 'ml-auto border-primary/20 bg-primary/5 dark:border-primary/30 dark:bg-primary/10'
                          : 'mr-auto border-border bg-background dark:border-border dark:bg-card'
                      )}
                    >
                      <p>{m.content}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {m.senderRole} · {new Date(m.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-2 border-t border-border px-5 py-4 dark:border-border">
                <Input
                  placeholder="Type a reply…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && reply.trim() && selectedId && !sendReply.isPending) {
                      sendReply.mutate({ id: selectedId, content: reply.trim() });
                    }
                  }}
                />
                <Button
                  onClick={() => selectedId && sendReply.mutate({ id: selectedId, content: reply.trim() })}
                  disabled={!reply.trim() || sendReply.isPending}
                >
                  {sendReply.isPending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  Send
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => selectedId && resolve.mutate(selectedId)}
                  disabled={resolve.isPending || ticket.status === 'resolved'}
                >
                  {resolve.isPending && <Loader2 size={14} className="animate-spin" />}
                  Resolve
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
