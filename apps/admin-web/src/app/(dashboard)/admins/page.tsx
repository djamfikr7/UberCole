'use client';
/**
 * A-017 Admin User Management
 * Create/manage admin & dispatcher accounts, assign roles.
 */
import { useEffect, useState } from 'react';

interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export default function AdminsPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', role: 'ADMIN' });

  useEffect(() => {
    fetch('/api/v1/admin/users', { headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` } })
      .then(r => r.json()).then(d => { setAdmins(d.users || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const create = async () => {
    await fetch('/api/v1/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify(form),
    });
    setShowForm(false);
    window.location.reload();
  };

  const toggleActive = async (user: AdminUser) => {
    await fetch(`/api/v1/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
      body: JSON.stringify({ isActive: !user.isActive }),
    });
    setAdmins(prev => prev.map(a => a.id === user.id ? { ...a, isActive: !a.isActive } : a));
  };

  const roleColor: Record<string, string> = { ADMIN: 'bg-purple-100 text-purple-700', DISPATCHER: 'bg-blue-100 text-blue-700', SUPER_ADMIN: 'bg-red-100 text-red-700' };

  if (loading) return <div className="p-8 text-gray-500">Loading...</div>;

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Admin Users</h1>
        <button onClick={() => setShowForm(!showForm)} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm">{showForm ? 'Cancel' : '+ New Admin'}</button>
      </div>

      {showForm && (
        <div className="bg-white rounded-lg border p-4 mb-6 grid grid-cols-4 gap-4">
          <input className="border rounded px-3 py-2" placeholder="Full Name" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} />
          <input className="border rounded px-3 py-2" placeholder="Email" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          <input className="border rounded px-3 py-2" placeholder="Password" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
          <select className="border rounded px-3 py-2" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
            <option value="ADMIN">Admin</option>
            <option value="DISPATCHER">Dispatcher</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>
          <button onClick={create} className="col-span-4 px-4 py-2 bg-green-600 text-white rounded-md">Create User</button>
        </div>
      )}

      <table className="w-full bg-white rounded-lg border">
        <thead className="bg-gray-50 text-left text-sm text-gray-600">
          <tr><th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3">Last Login</th><th className="p-3">Actions</th></tr>
        </thead>
        <tbody>
          {admins.map(a => (
            <tr key={a.id} className="border-t">
              <td className="p-3 font-medium">{a.fullName}</td>
              <td className="p-3">{a.email}</td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${roleColor[a.role] || 'bg-gray-100'}`}>{a.role}</span></td>
              <td className="p-3"><span className={`px-2 py-1 rounded-full text-xs ${a.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{a.isActive ? 'Active' : 'Disabled'}</span></td>
              <td className="p-3 text-sm text-gray-500">{a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString() : 'Never'}</td>
              <td className="p-3">
                <button onClick={() => toggleActive(a)} className={`text-sm underline ${a.isActive ? 'text-red-600' : 'text-green-600'}`}>{a.isActive ? 'Disable' : 'Enable'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
