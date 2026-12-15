'use client';
/**
 * A-016 System Settings
 * Platform-wide configuration: commission rate, support hours, maintenance mode.
 */
import { useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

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
  commissionRate: 20, maxCancellationPerDay: 3, driverPayoutDay: 'THURSDAY',
  maintenanceMode: false, supportEmail: 'support@ubercole.dz', supportPhone: '+213-555-000-000',
  currency: 'DZD', timezone: 'Africa/Algiers',
};

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get<{ settings: Settings }>('/api/v1/admin/settings')
      .then(d => { if (d.settings) setSettings(d.settings); })
      .catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await api.put('/api/v1/admin/settings', settings);
    } catch {
      // non-blocking; saved flag below reflects optimism only on success path
      setSaving(false);
      return;
    }
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="p-8 max-w-3xl">
      <h1 className="text-2xl font-bold mb-6">System Settings</h1>
      {saved && <div className="bg-secondary/5 text-secondary rounded p-3 mb-4 text-sm">Settings saved successfully!</div>}

      <div className="bg-white rounded-lg border p-6 space-y-6">
        {/* Financial */}
        <section>
          <h2 className="font-semibold text-foreground mb-3">Financial</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Commission Rate (%)</label>
              <input className="w-full border rounded px-3 py-2" type="number" value={settings.commissionRate} onChange={e => setSettings({ ...settings, commissionRate: +e.target.value })} />
            </div>
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Driver Payout Day</label>
              <select className="w-full border rounded px-3 py-2" value={settings.driverPayoutDay} onChange={e => setSettings({ ...settings, driverPayoutDay: e.target.value })}>
                {['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'SUNDAY'].map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
        </section>

        {/* Operations */}
        <section>
          <h2 className="font-semibold text-foreground mb-3">Operations</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Max Cancellations/Day (rider)</label>
              <input className="w-full border rounded px-3 py-2" type="number" value={settings.maxCancellationPerDay} onChange={e => setSettings({ ...settings, maxCancellationPerDay: +e.target.value })} />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-3 cursor-pointer">
                <input type="checkbox" checked={settings.maintenanceMode} onChange={e => setSettings({ ...settings, maintenanceMode: e.target.checked })} className="w-5 h-5" />
                <span className="text-sm text-foreground">Maintenance Mode {settings.maintenanceMode && <span className="text-danger font-bold">(ON)</span>}</span>
              </label>
            </div>
          </div>
        </section>

        {/* Support */}
        <section>
          <h2 className="font-semibold text-foreground mb-3">Support</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Support Email</label>
              <input className="w-full border rounded px-3 py-2" value={settings.supportEmail} onChange={e => setSettings({ ...settings, supportEmail: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Support Phone</label>
              <input className="w-full border rounded px-3 py-2" value={settings.supportPhone} onChange={e => setSettings({ ...settings, supportPhone: e.target.value })} />
            </div>
          </div>
        </section>

        {/* Locale */}
        <section>
          <h2 className="font-semibold text-foreground mb-3">Locale</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Currency</label>
              <input className="w-full border rounded px-3 py-2" value={settings.currency} onChange={e => setSettings({ ...settings, currency: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm text-muted-foreground mb-1">Timezone</label>
              <input className="w-full border rounded px-3 py-2" value={settings.timezone} onChange={e => setSettings({ ...settings, timezone: e.target.value })} />
            </div>
          </div>
        </section>

        <button onClick={save} disabled={saving} className={`w-full py-3 rounded-md text-primary-foreground font-medium ${saving ? 'bg-primary' : 'bg-primary hover:bg-primary-dark'}`}>
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </div>
  );
}
