'use client';
/**
 * DP-005 Alerts & Incidents
 * Real-time alerts for stuck trips, SOS, long waits, system issues.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import { getSocket } from '@/lib/socket-client';

interface Alert {
  id: string;
  type: 'STUCK_TRIP' | 'SOS' | 'LONG_WAIT' | 'DRIVER_OFFLINE' | 'SYSTEM' | 'SURGE';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  tripId?: string;
  driverId?: string;
  acknowledged: boolean;
  createdAt: string;
}

const SEVERITY_STYLES: Record<string, string> = {
  critical: 'border-red-500 bg-red-950/50',
  warning: 'border-yellow-500 bg-yellow-950/50',
  info: 'border-blue-500 bg-blue-950/50',
};

const TYPE_ICONS: Record<string, string> = {
  STUCK_TRIP: '🚨', SOS: '🆘', LONG_WAIT: '⏱️', DRIVER_OFFLINE: '📴', SYSTEM: '⚙️', SURGE: '📈',
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);

  // Live SOS queue (P02) — direct from /admin/sos, dispatcher-scoped.
  const [sosEvents, setSosEvents] = useState<{ id: string; type: string; status: string; lat: number; lng: number; tripId: string | null; note: string | null; createdAt: string }[]>([]);

  const fetchSos = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.get<{ events: Array<{ id: string; type: string; status: string; lat: number; lng: number; tripId: string | null; note: string | null; createdAt: string }> }>('/api/v1/admin/sos');
      setSosEvents(res.events ?? []);
      return true;
    } catch { /* keep last */ return false; }
  }, []);

  useEffect(() => {
    // Exponential poll backoff: 2s on success, double per consecutive failure up to 30s.
    let pollDelay = 2000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const ok = await fetchSos();
      pollDelay = ok ? 2000 : Math.min(pollDelay * 2, 30000);
      timer = setTimeout(tick, pollDelay);
    };
    void tick();
    return () => { if (timer) clearTimeout(timer); };
  }, [fetchSos]);

  const acknowledgeSos = async (id: string) => {
    try {
      await api.post(`/api/v1/admin/sos/${id}/acknowledge`, {});
      void fetchSos();
    } catch { /* ignore */ }
  };

  const fetchAlerts = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api.get<{ alerts: Alert[] }>('/api/v1/dispatch/alerts');
      setAlerts(res.alerts ?? []);
      return true;
    } catch { /* keep last */ return false; } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Exponential poll backoff: 2s on success, double per consecutive failure up to 30s.
    let pollDelay = 2000;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const ok = await fetchAlerts();
      pollDelay = ok ? 2000 : Math.min(pollDelay * 2, 30000);
      timer = setTimeout(tick, pollDelay);
    };
    void tick();

    const socket = getSocket();
    const onAlert = (alert: Alert) => {
      setAlerts(prev => [alert, ...prev]);
    };
    socket.on('dispatch:alert', onAlert);

    return () => { if (timer) clearTimeout(timer); socket.off('dispatch:alert', onAlert); };
  }, [fetchAlerts]);

  const acknowledge = async (id: string) => {
    await api.post(`/api/v1/dispatch/alerts/${id}/acknowledge`);
    setAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
  };

  const active = alerts.filter(a => !a.acknowledged);
  const past = alerts.filter(a => a.acknowledged);

  if (loading) return <div className="flex items-center justify-center h-screen text-slate-400">Loading alerts...</div>;

  return (
    <div className="min-h-screen bg-slate-900 text-white p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Alerts & Incidents</h1>
        <p className="text-sm text-slate-400 mt-1">{active.length} active alert{active.length !== 1 ? 's' : ''}</p>
      </header>

      {/* Live SOS queue (P02) */}
      {sosEvents.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-red-400 mb-3">🆘 Live SOS ({sosEvents.filter((s) => s.status === 'OPEN').length})</h2>
          <div className="space-y-2">
            {sosEvents.map((s) => (
              <div key={s.id} className="rounded-lg border border-red-700/60 bg-red-950/40 p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-semibold ${s.status === 'OPEN' ? 'bg-red-600 text-white' : 'bg-slate-600 text-slate-200'}`}>{s.status}</span>
                    <span className="font-semibold">{s.type}</span>
                    <span className="text-xs text-slate-400">{new Date(s.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    📍 {s.lat.toFixed(4)}, {s.lng.toFixed(4)}{s.tripId ? ` · trip ${s.tripId.slice(-6)}` : ''}{s.note ? ` · ${s.note}` : ''}
                  </p>
                </div>
                {s.status === 'OPEN' && (
                  <button onClick={() => void acknowledgeSos(s.id)} className="px-3 py-1.5 bg-emerald-700 rounded text-sm hover:bg-emerald-600">
                    Acknowledge
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active alerts */}
      <div className="space-y-3 mb-8">
        {active.map(a => (
          <div key={a.id} className={`rounded-lg border-l-4 p-4 ${SEVERITY_STYLES[a.severity]}`}>
            <div className="flex justify-between items-start">
              <div className="flex items-start gap-3">
                <span className="text-2xl">{TYPE_ICONS[a.type] || '⚠️'}</span>
                <div>
                  <p className="font-semibold">{a.title}</p>
                  <p className="text-sm text-slate-300 mt-1">{a.message}</p>
                  <p className="text-xs text-slate-500 mt-2">{new Date(a.createdAt).toLocaleString()}</p>
                </div>
              </div>
              <button onClick={() => acknowledge(a.id)} className="px-3 py-1.5 bg-slate-700 rounded text-sm hover:bg-slate-600">
                Acknowledge
              </button>
            </div>
          </div>
        ))}
        {active.length === 0 && <p className="text-slate-500 text-center py-8">No active alerts. All clear.</p>}
      </div>

      {/* Acknowledged */}
      {past.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-slate-400 mb-3">Acknowledged</h2>
          <div className="space-y-2 opacity-60">
            {past.slice(0, 10).map(a => (
              <div key={a.id} className="rounded-lg border border-slate-700 p-3 flex items-center gap-3">
                <span>{TYPE_ICONS[a.type] || '⚠️'}</span>
                <span className="text-sm text-slate-300">{a.title}</span>
                <span className="text-xs text-slate-500 ml-auto">{new Date(a.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
