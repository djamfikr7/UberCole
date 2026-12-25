'use client';
/**
 * DS template: Broadcast Composer
 * Send broadcast notifications to drivers/riders with preview.
 */
import { useState } from 'react';
import { api } from '@/lib/api-client';

type TargetRole = 'DRIVER' | 'RIDER' | 'ALL';

export default function BroadcastPage() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetRole, setTargetRole] = useState<TargetRole>('DRIVER');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const send = async () => {
    if (!title.trim() || !body.trim()) return;
    setSending(true);
    setResult(null);
    try {
      const res = await api.post<{ message: string; recipientCount: number }>('/api/v1/dispatch/broadcast', {
        title: title.trim(),
        body: body.trim(),
        targetRole,
      });
      setResult({ ok: true, message: res.message });
      setTitle('');
      setBody('');
    } catch (e: unknown) {
      setResult({ ok: false, message: e instanceof Error ? e.message : 'Failed to send broadcast' });
    } finally {
      setSending(false);
    }
  };

  const audienceLabel = targetRole === 'DRIVER' ? 'all drivers' : targetRole === 'RIDER' ? 'all riders' : 'all users';

  return (
    <div className="min-h-screen bg-surface-background text-text-primary p-6">
      <header className="mb-8">
        <h1 className="text-2xl font-bold">Broadcast Composer</h1>
        <p className="text-sm text-text-tertiary mt-1">Send push/in-app notifications to users</p>
      </header>

      <div className="max-w-2xl">
        {/* Target selector */}
        <div className="mb-6">
          <label className="block text-sm text-text-secondary mb-2">Audience</label>
          <div className="flex gap-2">
            {(['DRIVER', 'RIDER', 'ALL'] as const).map(role => (
              <button
                key={role}
                onClick={() => setTargetRole(role)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${targetRole === role ? 'bg-primary text-primary-foreground' : 'bg-surface-card text-text-secondary hover:bg-surface-input'}`}
              >
                {role === 'DRIVER' ? 'Drivers' : role === 'RIDER' ? 'Riders' : 'All Users'}
              </button>
            ))}
          </div>
        </div>

        {/* Message form */}
        <div className="bg-surface-card rounded-xl border border-border p-6 mb-6">
          <div className="mb-4">
            <label className="block text-sm text-text-secondary mb-1">Title</label>
            <input
              className="w-full bg-surface-input border border-border rounded-lg px-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary focus:border-primary focus:outline-none"
              placeholder="e.g. High demand downtown"
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={200}
            />
          </div>
          <div className="mb-4">
            <label className="block text-sm text-text-secondary mb-1">Message</label>
            <textarea
              className="w-full bg-surface-input border border-border rounded-lg px-4 py-2.5 text-sm text-text-primary placeholder-text-tertiary focus:border-primary focus:outline-none resize-none h-28"
              placeholder="Message to all drivers in zone..."
              value={body}
              onChange={e => setBody(e.target.value)}
              maxLength={1000}
            />
            <p className="text-xs text-text-tertiary mt-1">{body.length}/1000</p>
          </div>

          {/* Preview */}
          {title.trim() && body.trim() && (
            <div className="mb-4 p-3 bg-surface-background rounded-lg border border-border">
              <p className="text-xs text-text-tertiary mb-1">Preview — sending to {audienceLabel}:</p>
              <p className="text-sm font-medium text-text-primary">{title}</p>
              <p className="text-sm text-text-secondary mt-0.5">{body}</p>
            </div>
          )}

          <button
            onClick={send}
            disabled={sending || !title.trim() || !body.trim()}
            className="px-8 py-2.5 bg-secondary text-secondary-foreground rounded-lg text-sm font-semibold hover:bg-secondary disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {sending ? 'Sending...' : 'Send Broadcast'}
          </button>
        </div>

        {/* Result */}
        {result && (
          <div className={`rounded-lg p-4 text-sm ${result.ok ? 'bg-secondary/70 dark:bg-secondary/30 border border-secondary dark:border-secondary text-secondary dark:text-secondary' : 'bg-danger/70 dark:bg-danger/30 border border-danger dark:border-danger text-danger dark:text-danger'}`}>
            {result.ok ? '✓ ' : '✗ '}{result.message}
          </div>
        )}
      </div>
    </div>
  );
}
