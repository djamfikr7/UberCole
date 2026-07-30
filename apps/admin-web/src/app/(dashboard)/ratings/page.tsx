'use client';
/**
 * A-015 Ratings Moderation
 * View low ratings, flag inappropriate reviews, respond.
 */
import { useEffect, useState } from 'react';

interface Review {
  id: string;
  stars: number;
  comment: string | null;
  flagged: boolean;
  fromUser: { fullName: string; role: string };
  toUser: { fullName: string };
  trip: { pickupAddress: string; destinationAddress: string };
  createdAt: string;
}

export default function RatingsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'all' | 'flagged' | 'low'>('all');

  useEffect(() => {
    const params = tab === 'low' ? '?maxStars=2' : tab === 'flagged' ? '?flagged=true' : '';
    fetch(`/api/v1/admin/ratings${params}`, { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setReviews(d.ratings || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [tab]);

  const flag = async (id: string) => {
    await fetch(`/api/v1/admin/ratings/${id}/flag`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    setReviews(prev => prev.map(r => r.id === id ? { ...r, flagged: true } : r));
  };

  const remove = async (id: string) => {
    if (!confirm('Remove this review permanently?')) return;
    await fetch(`/api/v1/admin/ratings/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    setReviews(prev => prev.filter(r => r.id !== id));
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Ratings Moderation</h1>

      <div className="flex gap-2 mb-6">
        {(['all', 'low', 'flagged'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-md text-sm capitalize ${tab === t ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}>{t === 'low' ? 'Low (1-2★)' : t}</button>
        ))}
      </div>

      <div className="space-y-4">
        {reviews.map(r => (
          <div key={r.id} className={`bg-white rounded-lg border p-4 ${r.flagged ? 'border-red-200 bg-red-50' : ''}`}>
            <div className="flex justify-between items-start">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-yellow-500">{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}</span>
                  <span className="text-xs text-gray-400">{r.fromUser.fullName} ({r.fromUser.role}) → {r.toUser.fullName}</span>
                </div>
                <p className="text-sm text-gray-600 mt-1">{r.comment || <em className="text-gray-300">No comment</em>}</p>
                <p className="text-xs text-gray-400 mt-1">{r.trip.pickupAddress} → {r.trip.destinationAddress} · {new Date(r.createdAt).toLocaleDateString()}</p>
              </div>
              <div className="flex gap-2">
                {!r.flagged && <button onClick={() => flag(r.id)} className="px-3 py-1 text-xs bg-orange-100 text-orange-700 rounded">Flag</button>}
                <button onClick={() => remove(r.id)} className="px-3 py-1 text-xs bg-red-100 text-red-700 rounded">Remove</button>
              </div>
            </div>
          </div>
        ))}
        {reviews.length === 0 && <p className="text-gray-400">No reviews found.</p>}
      </div>
    </div>
  );
}
