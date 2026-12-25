'use client';

import { MapPin, Flag } from 'lucide-react';
import { Drawer } from '@/components/ui/overlay';
import { Badge } from '@/components/ui/badge';

/**
 * Trip detail drawer (read-only) — 1785334944.png (Detail Drawer pattern).
 * Receives the full trip row from the list (no extra fetch needed).
 */

export interface TripDetail {
  id: string;
  status: string;
  pickupAddress: string;
  destinationAddress: string;
  vehicleType: string;
  fareEstimate: string;
  fareFinal: string | null;
  baseFare: string;
  distanceFare: string;
  timeFare: string;
  surgeMultiplier: number;
  distanceMeters: number | null;
  estimatedDurationSec: number | null;
  requestedAt: string;
  completedAt: string | null;
  rider?: { fullName: string; phone?: string } | null;
  driver?: { user?: { fullName: string } | null } | null;
  payment?: { amount: string; status: string; method: string } | null;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-muted-foreground dark:text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium text-foreground dark:text-foreground">{value}</span>
    </div>
  );
}

function fmtDuration(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
}

export function TripDetailDrawer({ trip: t, onClose }: { trip: TripDetail | null; onClose: () => void }) {
  return (
    <Drawer open={!!t} onClose={onClose} title="Trip Details">
      {!t ? null : (
        <div className="space-y-5">
          {/* Status + route */}
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-muted-foreground">{t.id}</span>
            <Badge
              variant={
                t.status === 'COMPLETED' ? 'success'
                : ['CANCELLED', 'NO_DRIVER_FOUND'].includes(t.status) ? 'danger'
                : ['MATCHING', 'MATCHED', 'DRIVER_ARRIVING', 'ARRIVED', 'IN_PROGRESS'].includes(t.status) ? 'info'
                : 'neutral'
              }
            >
              {t.status.replace(/_/g, ' ')}
            </Badge>
          </div>

          <div className="rounded-lg border border-border p-4 dark:border-border">
            <div className="flex gap-3">
              <div className="flex flex-col items-center pt-1">
                <MapPin size={16} className="text-primary" />
                <div className="my-1 w-px flex-1 border-l border-dashed border-border dark:border-border" />
                <Flag size={16} className="text-danger" />
              </div>
              <div className="min-w-0 flex-1 space-y-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Pickup</p>
                  <p className="font-medium">{t.pickupAddress}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Destination</p>
                  <p className="font-medium">{t.destinationAddress}</p>
                </div>
              </div>
            </div>
          </div>

          {/* People */}
          <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
            <Row label="Rider" value={t.rider?.fullName ?? '—'} />
            <Row label="Driver" value={t.driver?.user?.fullName ?? '—'} />
            <Row label="Vehicle" value={t.vehicleType} />
            <Row label="Distance" value={t.distanceMeters ? `${(t.distanceMeters / 1000).toFixed(1)} km` : '—'} />
            <Row label="Est. duration" value={fmtDuration(t.estimatedDurationSec)} />
            <Row label="Requested" value={new Date(t.requestedAt).toLocaleString()} />
            {t.completedAt && <Row label="Completed" value={new Date(t.completedAt).toLocaleString()} />}
          </div>

          {/* Fare breakdown */}
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fare Breakdown</h4>
            <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
              <Row label="Base fare" value={`$${Number(t.baseFare ?? 0).toFixed(2)}`} />
              <Row label="Distance fare" value={`$${Number(t.distanceFare ?? 0).toFixed(2)}`} />
              <Row label="Time fare" value={`$${Number(t.timeFare ?? 0).toFixed(2)}`} />
              <Row label="Surge" value={`×${t.surgeMultiplier}`} />
              <div className="my-1 border-t border-border dark:border-border" />
              <Row label="Estimate" value={`$${Number(t.fareEstimate ?? 0).toFixed(2)}`} />
              <Row label="Final" value={<span className="text-base font-bold">${Number(t.fareFinal ?? t.fareEstimate ?? 0).toFixed(2)}</span>} />
            </div>
          </div>

          {/* Payment */}
          {t.payment && (
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment</h4>
              <div className="rounded-lg border border-border px-4 py-2 dark:border-border">
                <Row label="Method" value={<Badge variant={t.payment.method === 'CASH' ? 'warning' : 'info'}>{t.payment.method}</Badge>} />
                <Row label="Amount" value={`$${Number(t.payment.amount ?? 0).toFixed(2)}`} />
                <Row
                  label="Status"
                  value={<Badge variant={t.payment.status === 'SUCCESS' ? 'success' : t.payment.status === 'FAILED' ? 'danger' : 'neutral'}>{t.payment.status}</Badge>}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
