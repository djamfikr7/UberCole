'use client';
/**
 * A-019 Feature Flags Management
 * Toggle feature flags for gradual rollout.
 */
import { useEffect, useState } from 'react';

interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  rolloutPercent: number;
  updatedAt: string;
}

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/admin/feature-flags', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setFlags(d.flags || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const toggle = async (flag: FeatureFlag) => {
    const updated = { ...flag, enabled: !flag.enabled };
    setFlags(prev => prev.map(f => f.id === flag.id ? updated : f));
    await fetch(`/api/v1/admin/feature-flags/${flag.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ enabled: updated.enabled }),
    });
  };

  const setRollout = async (flag: FeatureFlag, pct: number) => {
    setFlags(prev => prev.map(f => f.id === flag.id ? { ...f, rolloutPercent: pct } : f));
    await fetch(`/api/v1/admin/feature-flags/${flag.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ rolloutPercent: pct }),
    });
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Feature Flags</h1>

      <div className="space-y-4">
        {flags.map(flag => (
          <div key={flag.id} className="bg-white rounded-lg border p-5 flex items-center justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <h3 className="font-semibold">{flag.name}</h3>
                <code className="text-xs bg-gray-100 px-2 py-0.5 rounded">{flag.key}</code>
              </div>
              <p className="text-sm text-gray-500 mt-1">{flag.description}</p>
              <p className="text-xs text-gray-400 mt-1">Updated {new Date(flag.updatedAt).toLocaleString()}</p>
            </div>
            <div className="flex items-center gap-6">
              {/* Rollout slider */}
              <div className="text-center">
                <input
                  type="range" min={0} max={100} step={5}
                  value={flag.rolloutPercent}
                  onChange={e => setRollout(flag, +e.target.value)}
                  className="w-24"
                  disabled={!flag.enabled}
                />
                <p className="text-xs text-gray-500 mt-1">{flag.rolloutPercent}% rollout</p>
              </div>
              {/* Toggle */}
              <button
                onClick={() => toggle(flag)}
                className={`relative w-12 h-6 rounded-full transition-colors ${flag.enabled ? 'bg-green-500' : 'bg-gray-300'}`}
              >
                <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${flag.enabled ? 'left-6' : 'left-0.5'}`} />
              </button>
            </div>
          </div>
        ))}
        {flags.length === 0 && <p className="text-gray-400">No feature flags configured.</p>}
      </div>
    </div>
  );
}
