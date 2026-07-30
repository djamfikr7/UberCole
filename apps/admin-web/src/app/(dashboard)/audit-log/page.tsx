'use client';
/**
 * A-018 Audit Log Viewer
 * Searchable, filterable audit trail of admin actions.
 */
import { useEffect, useState } from 'react';

interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  adminName: string;
  details: string;
  ip: string;
  createdAt: string;
}

export default function AuditLogPage() {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: '50' });
    if (search) params.set('q', search);
    if (entity !== 'all') params.set('entity', entity);
    fetch(`/api/v1/admin/audit-log?${params}`, { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setEntries(d.entries || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [search, entity, page]);

  const actionColor: Record<string, string> = {
    CREATE: 'text-green-600', UPDATE: 'text-blue-600', DELETE: 'text-red-600',
    APPROVE: 'text-green-600', REJECT: 'text-red-600', LOGIN: 'text-gray-600',
  };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Audit Log</h1>

      <div className="flex gap-4 mb-6">
        <input className="border rounded px-3 py-2 w-72" placeholder="Search actions, admins..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        <select className="border rounded px-3 py-2" value={entity} onChange={e => { setEntity(e.target.value); setPage(1); }}>
          <option value="all">All Entities</option>
          <option value="user">Users</option>
          <option value="driver">Drivers</option>
          <option value="trip">Trips</option>
          <option value="payment">Payments</option>
          <option value="promotion">Promotions</option>
          <option value="pricing">Pricing</option>
        </select>
      </div>

      <table className="w-full bg-white rounded-lg border text-sm">
        <thead className="bg-gray-50 text-left text-gray-600">
          <tr>
            <th className="p-3">Time</th><th className="p-3">Admin</th><th className="p-3">Action</th>
            <th className="p-3">Entity</th><th className="p-3">Details</th><th className="p-3">IP</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(e => (
            <tr key={e.id} className="border-t hover:bg-gray-50">
              <td className="p-3 whitespace-nowrap text-gray-500">{new Date(e.createdAt).toLocaleString()}</td>
              <td className="p-3 font-medium">{e.adminName}</td>
              <td className={`p-3 font-mono font-bold ${actionColor[e.action] || 'text-gray-600'}`}>{e.action}</td>
              <td className="p-3">{e.entity} <span className="text-gray-400 font-mono text-xs">({e.entityId.slice(0, 8)})</span></td>
              <td className="p-3 text-gray-500 max-w-xs truncate">{e.details}</td>
              <td className="p-3 font-mono text-xs text-gray-400">{e.ip}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex justify-center gap-4 mt-6">
        <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-4 py-2 border rounded disabled:opacity-40">Prev</button>
        <span className="py-2 text-sm text-gray-500">Page {page}</span>
        <button onClick={() => setPage(p => p + 1)} className="px-4 py-2 border rounded">Next</button>
      </div>
    </div>
  );
}
