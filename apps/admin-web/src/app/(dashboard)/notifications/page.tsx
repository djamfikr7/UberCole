'use client';
/**
 * A-014 Push Notification Management
 * Compose & send broadcast notifications to riders/drivers.
 */
import { useState } from 'react';

export default function NotificationsPage() {
  const [form, setForm] = useState({ title: '', body: '', audience: 'ALL', targetRole: 'RIDER' });
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [history, setHistory] = useState<{ id: string; title: string; audience: string; sentAt: string; recipientCount: number }[]>([]);

  const send = async () => {
    if (!form.title.trim() || !form.body.trim()) return;
    setSending(true);
    try {
      const res = await fetch('/api/v1/admin/notifications/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      setSent(true);
      setForm({ title: '', body: '', audience: 'ALL', targetRole: 'RIDER' });
      if (data.notification) setHistory(prev => [data.notification, ...prev]);
    } catch { /* silent */ } finally {
      setSending(false);
      setTimeout(() => setSent(false), 3000);
    }
  };

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Push Notifications</h1>

      <div className="grid grid-cols-2 gap-8">
        {/* Compose */}
        <div className="bg-white rounded-lg border p-6">
          <h2 className="font-semibold mb-4">Compose Broadcast</h2>
          {sent && <div className="bg-green-50 text-green-700 rounded p-3 mb-4 text-sm">Notification sent successfully!</div>}

          <label className="block text-sm text-gray-600 mb-1">Title</label>
          <input className="w-full border rounded px-3 py-2 mb-4" placeholder="Notification title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />

          <label className="block text-sm text-gray-600 mb-1">Message</label>
          <textarea className="w-full border rounded px-3 py-2 mb-4 h-24" placeholder="Notification body..." value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />

          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">Audience</label>
              <select className="w-full border rounded px-3 py-2" value={form.audience} onChange={e => setForm({ ...form, audience: e.target.value })}>
                <option value="ALL">All Users</option>
                <option value="ACTIVE">Active Users</option>
                <option value="INACTIVE">Inactive Users</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">Target Role</label>
              <select className="w-full border rounded px-3 py-2" value={form.targetRole} onChange={e => setForm({ ...form, targetRole: e.target.value })}>
                <option value="RIDER">Riders</option>
                <option value="DRIVER">Drivers</option>
                <option value="BOTH">Both</option>
              </select>
            </div>
          </div>

          <button onClick={send} disabled={sending} className={`w-full py-3 rounded-md text-white font-medium ${sending ? 'bg-blue-300' : 'bg-blue-600 hover:bg-blue-700'}`}>
            {sending ? 'Sending...' : 'Send Notification'}
          </button>
        </div>

        {/* History */}
        <div className="bg-white rounded-lg border p-6">
          <h2 className="font-semibold mb-4">Recent Broadcasts</h2>
          {history.length === 0 ? (
            <p className="text-gray-400 text-sm">No broadcasts sent this session.</p>
          ) : (
            <div className="space-y-3">
              {history.map(n => (
                <div key={n.id} className="border rounded p-3">
                  <p className="font-medium text-sm">{n.title}</p>
                  <p className="text-xs text-gray-500">{n.audience} · {n.recipientCount} recipients · {new Date(n.sentAt).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
