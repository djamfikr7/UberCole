'use client';
/**
 * DP-008 Shift Reports
 * Daily/weekly stats: trips completed, avg wait, cancellation rate, revenue.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

interface ShiftReport {
  date: string;
  totalTrips: number;
  completedTrips: number;
  cancelledTrips: number;
  avgWaitSeconds: number;
  avgFare: number;
  totalRevenue: number;
  activeDrivers: number;
  peakHour: string;
}

export default function ReportsPage() {
  const [reports, setReports] = useState<ShiftReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<'7d' | '30d'>('7d');

  const fetchReports = useCallback(async () => {
    try {
      const days = range === '7d' ? 7 : 30;
      const res = await api.get<{ reports: ShiftReport[] }>(`/api/v1/dispatch/reports?days=${days}`);
      setReports(res.reports ?? []);
    } catch { /* keep last */ } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const totals = reports.reduce((acc, r) => ({
    trips: acc.trips + r.totalTrips,
    completed: acc.completed + r.completedTrips,
    cancelled: acc.cancelled + r.cancelledTrips,
    revenue: acc.revenue + r.totalRevenue,
  }), { trips: 0, completed: 0, cancelled: 0, revenue: 0 });

  if (loading) return <div className="flex items-center justify-center h-screen text-text-tertiary">Loading reports...</div>;

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Shift Reports</h1>
        <div className="flex gap-2">
          {(['7d', '30d'] as const).map(r => (
            <button key={r} onClick={() => setRange(r)} className={`px-3 py-1.5 rounded text-sm ${range === r ? 'bg-primary text-primary-foreground' : 'bg-surface-card text-text-secondary'}`}>
              {r === '7d' ? 'Last 7 days' : 'Last 30 days'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        <div className="bg-surface-card rounded-lg p-4 border border-border">
          <p className="text-text-tertiary text-sm">Total Trips</p>
          <p className="text-2xl font-bold mt-1">{totals.trips}</p>
        </div>
        <div className="bg-surface-card rounded-lg p-4 border border-border">
          <p className="text-text-tertiary text-sm">Completion Rate</p>
          <p className="text-2xl font-bold mt-1 text-secondary dark:text-secondary">{totals.trips > 0 ? ((totals.completed / totals.trips) * 100).toFixed(0) : 0}%</p>
        </div>
        <div className="bg-surface-card rounded-lg p-4 border border-border">
          <p className="text-text-tertiary text-sm">Cancellations</p>
          <p className="text-2xl font-bold mt-1 text-danger dark:text-danger">{totals.cancelled}</p>
        </div>
        <div className="bg-surface-card rounded-lg p-4 border border-border">
          <p className="text-text-tertiary text-sm">Revenue</p>
          <p className="text-2xl font-bold mt-1 text-primary dark:text-primary">{totals.revenue.toFixed(0)} DZD</p>
        </div>
      </div>

      {/* Daily breakdown */}
      <table className="w-full text-sm">
        <thead className="text-left text-text-tertiary border-b border-border">
          <tr>
            <th className="p-3">Date</th><th className="p-3">Trips</th><th className="p-3">Completed</th>
            <th className="p-3">Cancelled</th><th className="p-3">Avg Wait</th><th className="p-3">Avg Fare</th>
            <th className="p-3">Revenue</th><th className="p-3">Drivers</th><th className="p-3">Peak</th>
          </tr>
        </thead>
        <tbody>
          {reports.map(r => (
            <tr key={r.date} className="border-b border-border hover:bg-surface-card/50">
              <td className="p-3">{new Date(r.date).toLocaleDateString()}</td>
              <td className="p-3">{r.totalTrips}</td>
              <td className="p-3 text-secondary dark:text-secondary">{r.completedTrips}</td>
              <td className="p-3 text-danger dark:text-danger">{r.cancelledTrips}</td>
              <td className="p-3">{Math.round(r.avgWaitSeconds / 60)}m {Math.round(r.avgWaitSeconds % 60)}s</td>
              <td className="p-3">{r.avgFare.toFixed(2)} DZD</td>
              <td className="p-3 font-medium">{r.totalRevenue.toFixed(2)} DZD</td>
              <td className="p-3">{r.activeDrivers}</td>
              <td className="p-3 text-text-tertiary">{r.peakHour}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {reports.length === 0 && <p className="text-text-tertiary text-center mt-8">No report data available.</p>}
    </div>
  );
}
