'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, FileCheck2, ZoomIn, ZoomOut } from 'lucide-react';
import { api, kycDocumentUrl } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-005 Verification Queue — 1785335023.png
 * Status-badged document table + Document Viewer modal (zoom, approve/reject w/ reason).
 */

interface QueueDoc {
  id: string;
  type: string;
  status: string;
  fileUrl: string;
  createdAt: string;
  kind?: 'DRIVER' | 'MERCHANT';
  driver?: { id: string; user: { fullName: string; email: string } };
  merchant?: { id: string; name: string; kind: string; status: string; userId: string };
  owner?: { id: string; fullName: string; email: string; phone?: string } | null;
}

/** Neutral label for merchant documents, which have no `driver.user`. */
function docOwnerLabel(doc: QueueDoc): string {
  return doc.driver?.user?.fullName
    ?? doc.merchant?.name
    ?? doc.owner?.fullName
    ?? (doc.kind === 'MERCHANT' ? 'Merchant document' : 'Unknown applicant');
}

function docOwnerEmail(doc: QueueDoc): string | null {
  return doc.driver?.user?.email ?? doc.owner?.email ?? null;
}

interface QueueResponse {
  documents: QueueDoc[];
  total: number;
  page: number;
  limit: number;
}

const LIMIT = 10;

function docStatusVariant(s: string): 'warning' | 'info' | 'success' | 'danger' | 'neutral' {
  if (s === 'PENDING') return 'warning';
  if (s === 'UNDER_REVIEW') return 'info';
  if (s === 'APPROVED') return 'success';
  if (s === 'REJECTED') return 'danger';
  return 'neutral';
}

function docTypeLabel(t: string): string {
  return t.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function VerificationPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('PENDING');
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<QueueDoc | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['verification-queue', page, status],
    queryFn: () => api.get<QueueResponse>(`/api/v1/verification/queue?status=${status}&page=${page}&limit=${LIMIT}`),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['verification-queue'] });

  const approve = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/verification/${id}/approve`),
    onSuccess: () => { invalidate(); closeViewer(); toast('Document approved'); },
    onError: () => toast('Approval failed', 'error'),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.post(`/api/v1/verification/${id}/reject`, { reason }),
    onSuccess: () => { invalidate(); closeViewer(); toast('Document rejected'); },
    onError: () => toast('Rejection failed', 'error'),
  });

  // Revoke an APPROVED document → back to PENDING re-review (GapAnalysis: verification revoke)
  const revoke = useMutation({
    mutationFn: (id: string) =>
      api.post(`/api/v1/verification/${id}/revoke`, { target: 'PENDING', reason: 'Revoked by admin — re-review required' }),
    onSuccess: () => { invalidate(); closeViewer(); toast('Approval revoked — document back to review queue'); },
    onError: () => toast('Revoke failed', 'error'),
  });

  function openViewer(doc: QueueDoc) {
    setViewing(doc);
    setZoom(1);
    setRejecting(false);
    setRejectReason('');
  }

  function closeViewer() {
    setViewing(null);
    setRejecting(false);
    setRejectReason('');
  }

  const docs = (data?.documents ?? []).filter((d) => {
    const q = search.toLowerCase();
    return !q
      || docOwnerLabel(d).toLowerCase().includes(q)
      || (docOwnerEmail(d)?.toLowerCase().includes(q) ?? false);
  });
  const pages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;
  const pendingCount = data && status === 'PENDING' ? data.total : null;

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Verification Queue</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {pendingCount !== null ? `${pendingCount} documents pending review` : 'Review driver documents'}
          </p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search driver…" className="w-56 pl-9" />
          </div>
          <select
            className="h-10 rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState title="Failed to load queue" onRetry={() => refetch()} className="rounded-lg border border-border bg-white dark:border-border dark:bg-card" />
      ) : (
        <div className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
          {isLoading ? (
            <TableSkeleton rows={6} cols={4} />
          ) : docs.length === 0 ? (
            <EmptyState icon={<FileCheck2 size={26} />} title="All caught up" description={`No ${status.toLowerCase()} documents.`} />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR><TH>Driver</TH><TH>Document</TH><TH>Submitted</TH><TH>Status</TH><TH /></TR>
                </THead>
                <TBody>
                  {docs.map((doc) => (
                    <TR key={doc.id} className="cursor-pointer" onClick={() => openViewer(doc)}>
                      <TD>
                        <p className="font-medium">{docOwnerLabel(doc)}</p>
                        {docOwnerEmail(doc) && <p className="text-xs text-muted-foreground">{docOwnerEmail(doc)}</p>}
                      </TD>
                      <TD>{docTypeLabel(doc.type)}</TD>
                      <TD className="text-xs text-muted-foreground">{new Date(doc.createdAt).toLocaleString()}</TD>
                      <TD><Badge variant={docStatusVariant(doc.status)}>{doc.status.replace(/_/g, ' ')}</Badge></TD>
                      <TD>
                        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openViewer(doc); }}>
                          Review
                        </Button>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination page={page} pages={pages} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}

      {/* Document Viewer Modal */}
      <Modal
        open={!!viewing}
        onClose={closeViewer}
        title={viewing ? `${docTypeLabel(viewing.type)} — ${docOwnerLabel(viewing)}` : ''}
        className="max-w-2xl"
      >
        {viewing && (
          <div className="space-y-4">
            {/* Zoomable document preview */}
            <div className="relative overflow-hidden rounded-lg border border-border bg-muted dark:border-border dark:bg-card" style={{ height: 320 }}>
              <div className="absolute right-2 top-2 z-10 flex gap-1">
                <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="rounded-md bg-white/90 p-1.5 shadow hover:bg-white dark:bg-elevated/90" aria-label="Zoom out">
                  <ZoomOut size={16} />
                </button>
                <button onClick={() => setZoom((z) => Math.min(3, z + 0.25))} className="rounded-md bg-white/90 p-1.5 shadow hover:bg-white dark:bg-elevated/90" aria-label="Zoom in">
                  <ZoomIn size={16} />
                </button>
              </div>
              <div className="flex h-full items-center justify-center overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={kycDocumentUrl(viewing.fileUrl)}
                  alt={docTypeLabel(viewing.type)}
                  style={{ transform: `scale(${zoom})`, transition: 'transform 150ms ease-out' }}
                  className="max-h-full max-w-full object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <a href={kycDocumentUrl(viewing.fileUrl)} target="_blank" rel="noreferrer" className="absolute bottom-2 left-2 text-xs text-primary underline dark:text-primary">
                  Open original ↗
                </a>
              </div>
            </div>

            {/* Reject reason */}
            {rejecting && (
              <div>
                <label className="mb-1 block text-sm font-medium">Reject reason — please specify policy violation</label>
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Document expired / photo unreadable…"
                  autoFocus
                />
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2">
              {rejecting ? (
                <>
                  <Button variant="outline" size="sm" onClick={() => setRejecting(false)}>Cancel</Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={rejectReason.trim().length < 5 || reject.isPending}
                    onClick={() => reject.mutate({ id: viewing.id, reason: rejectReason.trim() })}
                  >
                    Confirm rejection
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" size="sm" onClick={() => setRejecting(true)}>Reject</Button>
                  <Button size="sm" disabled={approve.isPending || viewing.status === 'APPROVED'} onClick={() => approve.mutate(viewing.id)}>
                    Approve
                  </Button>
                  {viewing.status === 'APPROVED' && (
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={revoke.isPending}
                      onClick={() => revoke.mutate(viewing.id)}
                      title="Return an approved document to the review queue"
                    >
                      Revoke
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
