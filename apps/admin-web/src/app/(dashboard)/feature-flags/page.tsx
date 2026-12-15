'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Flag } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, CardSkeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

/**
 * A-019 Feature Flags — 1785335029.png
 * Redis-backed gradual-rollout toggles (FF-1..FF-3). Optimistic switch updates.
 */

type FlagMap = Record<string, boolean>;

interface FlagMeta {
  name: string;
  description: string;
  group: 'Core Platform' | 'Notification Channels' | 'V2 Roadmap';
}

const FLAG_META: Record<string, FlagMeta> = {
  surge_pricing: { name: 'Surge Pricing', description: 'Dynamic fare multipliers during high demand.', group: 'Core Platform' },
  wallet_payments: { name: 'Wallet Payments', description: 'Pay for trips from the in-app wallet balance.', group: 'Core Platform' },
  promo_codes: { name: 'Promo Codes', description: 'Allow riders to redeem promotional codes.', group: 'Core Platform' },
  in_app_messaging: { name: 'In-App Messaging', description: 'Rider ↔ driver chat within an active trip.', group: 'Core Platform' },
  driver_kyc: { name: 'Driver KYC', description: 'Require document verification before drivers go online.', group: 'Core Platform' },
  cancellation_fees: { name: 'Cancellation Fees', description: 'Charge riders for late cancellations.', group: 'Core Platform' },
  referral_program: { name: 'Referral Program', description: 'Reward users for inviting new riders and drivers.', group: 'Core Platform' },
  push_notifications: { name: 'Push Notifications', description: 'FCM push delivery. Requires FCM config.', group: 'Notification Channels' },
  sms_notifications: { name: 'SMS Notifications', description: 'Twilio SMS delivery. Requires Twilio config.', group: 'Notification Channels' },
  email_notifications: { name: 'Email Notifications', description: 'SES email delivery. Requires SES config.', group: 'Notification Channels' },
  multi_vehicle: { name: 'Multi-Vehicle Fleet', description: 'Drivers manage and switch between multiple vehicles.', group: 'V2 Roadmap' },
  scheduled_rides: { name: 'Scheduled Rides', description: 'Book trips in advance for a later pickup.', group: 'V2 Roadmap' },
  shared_rides: { name: 'Shared Rides', description: 'Pool multiple riders heading the same direction.', group: 'V2 Roadmap' },
  driver_schedule: { name: 'Driver Scheduling', description: 'Drivers set weekly availability windows.', group: 'V2 Roadmap' },
};

const GROUP_ORDER: FlagMeta['group'][] = ['Core Platform', 'Notification Channels', 'V2 Roadmap'];

function metaFor(key: string): FlagMeta {
  return FLAG_META[key] ?? { name: key, description: 'Custom feature flag.', group: 'Core Platform' };
}

export default function FeatureFlagsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: () => api.get<{ flags: FlagMap }>('/api/v1/admin-ext/feature-flags'),
  });

  const toggle = useMutation({
    mutationFn: ({ flag, enabled }: { flag: string; enabled: boolean }) =>
      api.put(`/api/v1/admin-ext/feature-flags/${flag}`, { enabled }),
    onMutate: async ({ flag, enabled }) => {
      await qc.cancelQueries({ queryKey: ['feature-flags'] });
      const prev = qc.getQueryData<{ flags: FlagMap }>(['feature-flags']);
      if (prev) qc.setQueryData(['feature-flags'], { flags: { ...prev.flags, [flag]: enabled } });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(['feature-flags'], ctx.prev);
      toast('Failed to update flag', 'error');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['feature-flags'] }),
  });

  const flags = data?.flags ?? {};
  const keys = Object.keys(flags);
  const enabledCount = keys.filter((k) => flags[k]).length;

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Feature Flags</h1>
          <p className="mt-1 text-sm text-muted-foreground">Gradual rollout toggles, applied in real time</p>
        </div>
        <Badge variant="info">{enabledCount} of {keys.length} enabled</Badge>
      </div>

      {error ? (
        <ErrorState title="Failed to load feature flags" onRetry={() => refetch()} className="rounded-lg border border-border bg-white dark:border-border dark:bg-card" />
      ) : isLoading ? (
        <div className="grid gap-3 md:grid-cols-2"><CardSkeleton /><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
      ) : keys.length === 0 ? (
        <EmptyState icon={<Flag size={20} />} title="No feature flags" description="Flags are seeded from the default set on startup." />
      ) : (
        <div className="space-y-6">
          {GROUP_ORDER.map((group) => {
            const groupKeys = keys.filter((k) => metaFor(k).group === group);
            if (groupKeys.length === 0) return null;
            return (
              <div key={group}>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group}</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {groupKeys.map((key) => (
                    <FlagCard key={key} flagKey={key} enabled={flags[key]} onToggle={(enabled) => toggle.mutate({ flag: key, enabled })} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function FlagCard({ flagKey, enabled, onToggle }: { flagKey: string; enabled: boolean; onToggle: (enabled: boolean) => void }) {
  const meta = metaFor(flagKey);
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-white p-4 dark:border-border dark:bg-card/60">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-foreground dark:text-foreground">{meta.name}</h3>
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground dark:bg-background dark:text-muted-foreground">{flagKey}</code>
        </div>
        <p className="mt-1 truncate text-sm text-muted-foreground dark:text-muted-foreground">{meta.description}</p>
      </div>
      <button
        role="switch"
        aria-checked={enabled}
        aria-label={`Toggle ${meta.name}`}
        onClick={() => onToggle(!enabled)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${enabled ? 'bg-secondary' : 'bg-elevated dark:bg-elevated'}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? 'left-[22px]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}
