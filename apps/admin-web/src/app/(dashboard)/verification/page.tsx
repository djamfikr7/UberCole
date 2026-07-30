'use client';
/**
 * A-005 Driver Verification Queue
 * Pending documents table with approve/reject actions.
 */
import { useEffect, useState } from 'react';

interface Doc {
  id: string; type: string; status: string; fileUrl: string;
  driver: { user: { fullName: string; email: string } };
  createdAt: string;
}

export default function VerificationPage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/v1/verification/queue', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setDocs(d.documents || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const approve = async (id: string) => {
    await fetch(`/api/v1/verification/${id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    setDocs(prev => prev.filter(d => d.id !== id));
  };

  const reject = async (id: string) => {
    const reason = rejectReason[id] || 'Document does not meet requirements';
    await fetch(`/api/v1/verification/${id}/reject`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` }, body: JSON.stringify({ reason }) });
    setDocs(prev => prev.filter(d => d.id !== id));
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Driver Verification Queue</h1>
      {docs.length === 0 ? (
        <p className="text-gray-500">No pending documents. All caught up! ✓</p>
      ) : (
        <div className="space-y-4">
          {docs.map(doc => (
            <div key={doc.id} className="bg-white rounded-lg border p-4 flex items-center justify-between">
              <div>
                <p className="font-medium">{doc.driver?.user?.fullName || 'Unknown'}</p>
                <p className="text-sm text-gray-500">{doc.type.replace(/_/g, ' ')} · {new Date(doc.createdAt).toLocaleDateString()}</p>
                <a href={doc.fileUrl} target="_blank" className="text-sm text-blue-600 underline">View Document</a>
              </div>
              <div className="flex gap-2">
                <button onClick={() => approve(doc.id)} className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700">Approve</button>
                <button onClick={() => reject(doc.id)} className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700">Reject</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
