'use client';

/**
 * A-016 System Settings
 * Platform-wide configuration: commission, payout day, cancellations,
 * maintenance mode, support contacts, currency and timezone.
 */

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Settings as SettingsIcon } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ErrorState, Skeleton } from '@/components/ui/state-views';
import { useToast } from '@/components/ui/toast';

interface Settings {
  commissionRate: number;
  maxCancellationPerDay: number;
  driverPayoutDay: string;
  maintenanceMode: boolean;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  timezone: string;
}

const DEFAULTS: Settings = {
  commissionRate: 20,
  maxCancellationPerDay: 3,
  driverPayoutDay: 'THURSDAY',
  maintenanceMode: false,
  supportEmail: 'support@ubercole.dz',
  supportPhone: '+213-555-000-000',
  currency: 'DZD',
  timezone: 'Africa/Algiers',
};

const PAYOUT_DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-foreground dark:text-foreground">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<Settings | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => api.get<{ settings: Settings }>('/api/v1/admin/settings'),
  });

  const settings = form ?? data?.settings ?? DEFAULTS;
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setForm({ ...settings, [key]: value });

  const save = useMutation({
    mutationFn: (payload: Settings) => api.put<{ saved: boolean; keys: string[] }>('/api/v1/admin/settings', payload),
    onSuccess: (_res, payload) => {
      qc.setQueryData(['admin-settings'], { settings: payload });
      setForm(null);
      toast('Settings saved');
    },
    onError: () => toast('Failed to save settings', 'error'),
  });

  return (
    <div className="max-w-3xl space-y-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Platform-wide configuration</p>
        </div>
        <SettingsIcon size={20} className="text-muted-foreground" />
      </header>

      {error ? (
        <ErrorState
          title="Failed to load settings"
          onRetry={() => refetch()}
          className="rounded-lg border border-border bg-white dark:border-border dark:bg-card"
        />
      ) : isLoading ? (
        <Card className="space-y-6 p-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-10 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <Card className="space-y-6 p-6">
          {/* Financial */}
          <section>
            <h2 className="mb-3 font-semibold text-foreground">Financial</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Commission Rate (%)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={settings.commissionRate}
                  onChange={(e) => update('commissionRate', Number(e.target.value))}
                />
              </Field>
              <Field label="Driver Payout Day">
                <select
                  className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:border-border dark:bg-card"
                  value={settings.driverPayoutDay}
                  onChange={(e) => update('driverPayoutDay', e.target.value)}
                >
                  {PAYOUT_DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </Field>
            </div>
          </section>

          {/* Operations */}
          <section>
            <h2 className="mb-3 font-semibold text-foreground">Operations</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Max Cancellations/Day (rider)">
                <Input
                  type="number"
                  min={0}
                  value={settings.maxCancellationPerDay}
                  onChange={(e) => update('maxCancellationPerDay', Number(e.target.value))}
                />
              </Field>
              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-3 pb-2">
                  <input
                    type="checkbox"
                    checked={settings.maintenanceMode}
                    onChange={(e) => update('maintenanceMode', e.target.checked)}
                    className="h-5 w-5 accent-primary"
                  />
                  <span className="text-sm text-foreground">
                    Maintenance Mode
                    {settings.maintenanceMode && <span className="ml-1 font-bold text-danger">(ON)</span>}
                  </span>
                </label>
              </div>
            </div>
          </section>

          {/* Support */}
          <section>
            <h2 className="mb-3 font-semibold text-foreground">Support</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Support Email">
                <Input
                  type="email"
                  value={settings.supportEmail}
                  onChange={(e) => update('supportEmail', e.target.value)}
                />
              </Field>
              <Field label="Support Phone">
                <Input value={settings.supportPhone} onChange={(e) => update('supportPhone', e.target.value)} />
              </Field>
            </div>
          </section>

          {/* Locale */}
          <section>
            <h2 className="mb-3 font-semibold text-foreground">Locale</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Field label="Currency">
                <Input value={settings.currency} onChange={(e) => update('currency', e.target.value)} />
              </Field>
              <Field label="Timezone">
                <Input value={settings.timezone} onChange={(e) => update('timezone', e.target.value)} />
              </Field>
            </div>
          </section>

          <Button fullWidth onClick={() => save.mutate(settings)} disabled={save.isPending}>
            {save.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {save.isPending ? 'Saving…' : 'Save Settings'}
          </Button>
        </Card>
      )}
    </div>
  );
}
