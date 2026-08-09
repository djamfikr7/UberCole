'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trophy, Siren, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, CardSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-020 Loyalty Tiers + SOS Queue (P04/P02).
 *
 * - Tier table: rider/driver BRONZE→PLATINUM thresholds + privileges
 *   (fee reduction %, max trip distance, heatmap access, reward %).
 *   Changes upsert via POST /admin/loyalty/tiers.
 * - SOS queue: open/acknowledged SOS events with acknowledge action
 *   (POST /admin/sos/:id/acknowledge).
 */

interface LoyaltyTier {
  id: string;
  role: 'RIDER' | 'DRIVER';
  tier: string;
  minRating: number;
  minTrips30d: number;
  minSpend30d: number;
  feeReductionPct: number;
  maxTripDistanceKm: number;
  heatmapAccess: boolean;
  rewardPct: number;
  isActive: boolean;
}

interface SosEvent {
  id: string;
  userId: string;
  tripId: string | null;
  type: string;
  status: string;
  lat: number;
  lng: number;
  note: string | null;
  createdAt: string;
}

const TIER_ORDER = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];
const TIER_BADGE: Record<string, string> = {
  BRONZE: 'bg-amber-100 text-amber-800',
  SILVER: 'bg-slate-200 text-slate-700',
  GOLD: 'bg-yellow-100 text-yellow-800',
  PLATINUM: 'bg-violet-100 text-violet-800',
};

export default function LoyaltyPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'loyalty', 'tiers'],
    queryFn: async () => {
      const res = await api.get<{ tiers: LoyaltyTier[] }>('/api/v1/admin/loyalty/tiers');
      return res.tiers;
    },
  });

  const { data: sosData, refetch: refetchSos } = useQuery({
    queryKey: ['admin', 'sos'],
    queryFn: async () => {
      const res = await api.get<{ events: SosEvent[] }>('/api/v1/admin/sos');
      return res.events;
    },
    refetchInterval: 8000,
  });

  const saveTier = useMutation({
    mutationFn: (t: LoyaltyTier) =>
      api.post('/api/v1/admin/loyalty/tiers', {
        role: t.role,
        tier: t.tier,
        minRating: t.minRating,
        minTrips30d: t.minTrips30d,
        minSpend30d: Number(t.minSpend30d),
        feeReductionPct: t.feeReductionPct,
        maxTripDistanceKm: t.maxTripDistanceKm,
        heatmapAccess: t.heatmapAccess,
        rewardPct: t.rewardPct,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'loyalty', 'tiers'] });
      toast('Tier updated', 'success');
    },
    onError: () => toast('Failed to update tier', 'error'),
  });

  const acknowledgeSos = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/admin/sos/${id}/acknowledge`, {}),
    onSuccess: () => {
      void refetchSos();
      toast('SOS acknowledged', 'success');
    },
    onError: () => toast('Failed to acknowledge SOS', 'error'),
  });

  const patch = (t: LoyaltyTier, field: keyof LoyaltyTier, value: number | boolean) => {
    void saveTier.mutate({ ...t, [field]: value });
  };

  const sorted = data ? [...data].sort((a, b) => a.role.localeCompare(b.role) || TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier)) : [];

  return (
    <div className="space-y-8">
      {/* ── Loyalty tiers ─────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Trophy size={18} className="text-amber-500" />
          <h2 className="text-lg font-semibold">Loyalty Tiers (P04)</h2>
        </div>

        {isLoading ? (
          <CardSkeleton />
        ) : error ? (
          <ErrorState onRetry={() => void refetch()} />
        ) : sorted.length === 0 ? (
          <EmptyState title="No tiers configured yet" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800 text-left">
                <tr className="text-slate-500 text-xs uppercase tracking-wider">
                  <th className="px-4 py-2">Role</th>
                  <th className="px-4 py-2">Tier</th>
                  <th className="px-4 py-2">Min rating</th>
                  <th className="px-4 py-2">Trips/30d</th>
                  <th className="px-4 py-2">Spend/30d</th>
                  <th className="px-4 py-2">Fee ↓ %</th>
                  <th className="px-4 py-2">Max km</th>
                  <th className="px-4 py-2">Heatmap</th>
                  <th className="px-4 py-2">Reward %</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((t) => (
                  <tr key={t.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-2 font-medium">{t.role}</td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TIER_BADGE[t.tier] ?? ''}`}>{t.tier}</span>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step="0.1" min={0} max={5}
                        defaultValue={t.minRating}
                        className="w-16 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v) && v !== t.minRating) patch(t, 'minRating', v); }}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step={1} min={0}
                        defaultValue={t.minTrips30d}
                        className="w-16 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v) && v !== t.minTrips30d) patch(t, 'minTrips30d', v); }}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step={500} min={0}
                        defaultValue={Number(t.minSpend30d)}
                        className="w-20 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v) && v !== Number(t.minSpend30d)) patch(t, 'minSpend30d', v); }}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step={1} min={0} max={50}
                        defaultValue={t.feeReductionPct}
                        className="w-14 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v) && v !== t.feeReductionPct) patch(t, 'feeReductionPct', v); }}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step={10} min={10} max={500}
                        defaultValue={t.maxTripDistanceKm}
                        className="w-16 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseInt(e.target.value, 10); if (!Number.isNaN(v) && v !== t.maxTripDistanceKm) patch(t, 'maxTripDistanceKm', v); }}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <button
                        onClick={() => patch(t, 'heatmapAccess', !t.heatmapAccess)}
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${t.heatmapAccess ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                      >
                        {t.heatmapAccess ? 'Yes' : 'No'}
                      </button>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="number" step={1} min={0} max={20}
                        defaultValue={t.rewardPct}
                        className="w-14 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-sky-500"
                        onBlur={(e) => { const v = parseFloat(e.target.value); if (!Number.isNaN(v) && v !== t.rewardPct) patch(t, 'rewardPct', v); }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-500 mt-2">
          Edits upsert instantly (blur to save). Fee ↓ reduces the rider booking fee; Reward % is the driver payout bonus funded from the platform fee.
        </p>
      </section>

      {/* ── SOS queue ─────────────────────────────────────────── */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Siren size={18} className="text-red-500" />
          <h2 className="text-lg font-semibold">SOS Queue (P02)</h2>
        </div>

        {sosData === undefined ? (
          <CardSkeleton />
        ) : sosData.length === 0 ? (
          <EmptyState title="No open SOS events" />
        ) : (
          <div className="space-y-2">
            {sosData.map((s) => (
              <div key={s.id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.status === 'OPEN' ? 'danger' : 'warning'}>{s.status}</Badge>
                    <span className="font-medium">{s.type}</span>
                    <span className="text-xs text-slate-500">{new Date(s.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    User {s.userId.slice(-6)} · {s.lat.toFixed(4)}, {s.lng.toFixed(4)}
                    {s.tripId ? ` · trip ${s.tripId.slice(-6)}` : ''}
                    {s.note ? ` · ${s.note}` : ''}
                  </p>
                </div>
                {s.status === 'OPEN' && (
                  <button
                    onClick={() => void acknowledgeSos.mutate(s.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 size={14} />
                    Acknowledge
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
