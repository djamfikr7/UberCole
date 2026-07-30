'use client';
/**
 * A-013 Support Ticket Management
 * Ticket queue with priority/SLA, detail thread, assign, resolve, close.
 */
import { useEffect, useState } from 'react';

interface Ticket {
  id: string; subject: string; category: string; priority: string;
  status: string; userId: string; createdAt: string;
  messages?: { id: string; content: string; senderRole: string; createdAt: string }[];
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/v1/support/tickets', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setTickets(d.tickets || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const openTicket = async (id: string) => {
    const res = await fetch(`/api/v1/support/tickets/${id}`, { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    const data = await res.json();
    setSelected(data.ticket);
  };

  const sendReply = async () => {
    if (!selected || !reply.trim()) return;
    await fetch(`/api/v1/support/tickets/${selected.id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ content: reply }),
    });
    setReply('');
    openTicket(selected.id);
  };

  const resolve = async (id: string) => {
    await fetch(`/api/v1/support/tickets/${id}/resolve`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    setTickets(prev => prev.map(t => t.id === id ? { ...t, status: 'resolved' } : t));
    setSelected(null);
  };

  const priorityColor: Record<string, string> = { urgent: 'bg-red-100 text-red-700', high: 'bg-orange-100 text-orange-700', medium: 'bg-yellow-100 text-yellow-700', low: 'bg-gray-100 text-gray-600' };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6">Support Tickets</h1>
      <div className="grid grid-cols-3 gap-6">
        {/* Ticket list */}
        <div className="col-span-1 space-y-2 max-h-[70vh] overflow-y-auto">
          {tickets.map(t => (
            <div key={t.id} onClick={() => openTicket(t.id)} className={`bg-white rounded-lg border p-3 cursor-pointer hover:border-blue-400 ${selected?.id === t.id ? 'border-blue-500 ring-1' : ''}`}>
              <div className="flex justify-between items-center">
                <span className={`px-2 py-0.5 rounded-full text-xs ${priorityColor[t.priority]}`}>{t.priority}</span>
                <span className="text-xs text-gray-400">{t.status}</span>
              </div>
              <p className="font-medium text-sm mt-1 truncate">{t.subject}</p>
              <p className="text-xs text-gray-500">{t.category} · {new Date(t.createdAt).toLocaleDateString()}</p>
            </div>
          ))}
        </div>

        {/* Ticket detail */}
        <div className="col-span-2">
          {selected ? (
            <div className="bg-white rounded-lg border p-6">
              <h2 className="text-lg font-bold mb-2">{selected.subject}</h2>
              <p className="text-sm text-gray-500 mb-4">{selected.category} · Priority: {selected.priority} · Status: {selected.status}</p>
              <div className="space-y-3 mb-4 max-h-60 overflow-y-auto">
                {selected.messages?.map(m => (
                  <div key={m.id} className={`p-3 rounded-lg ${m.senderRole === 'admin' ? 'bg-blue-50 ml-8' : 'bg-gray-50 mr-8'}`}>
                    <p className="text-sm">{m.content}</p>
                    <p className="text-xs text-gray-400 mt-1">{m.senderRole} · {new Date(m.createdAt).toLocaleString()}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input className="flex-1 border rounded px-3 py-2" placeholder="Type reply..." value={reply} onChange={e => setReply(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendReply()} />
                <button onClick={sendReply} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm">Send</button>
                <button onClick={() => resolve(selected.id)} className="px-4 py-2 bg-green-600 text-white rounded-md text-sm">Resolve</button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-64 text-gray-400">Select a ticket to view details</div>
          )}
        </div>
      </div>
    </div>
  );
}
