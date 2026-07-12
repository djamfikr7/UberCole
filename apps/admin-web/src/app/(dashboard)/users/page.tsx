'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface User {
  id: string; email: string; phone?: string; fullName: string;
  role: string; status: string; createdAt: string;
}

interface ListResponse {
  users: User[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

export default function UsersPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<string>('');
  const qc = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['users', page, search, role],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) qs.set('q', search);
      if (role) qs.set('role', role);
      return api.get<ListResponse>(`/api/v1/admin/users?${qs}`);
    },
  });

  const suspend = useMutation({
    mutationFn: async ({ id, suspended }: { id: string; suspended: boolean }) =>
      api.post(`/api/v1/admin/users/${id}/suspend`, { suspended, reason: suspended ? 'Suspended via admin UI' : undefined }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  if (isLoading) return <p className="p-6">Loading…</p>;
  if (error) return <p className="p-6 text-red-600">Failed to load users</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Users</h1>
        <div className="flex gap-2">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" className="w-64" />
          <select className="h-10 px-3 rounded-md border border-slate-300 bg-white text-sm" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            <option value="RIDER">Riders</option>
            <option value="DRIVER">Drivers</option>
            <option value="ADMIN">Admins</option>
            <option value="DISPATCHER">Dispatchers</option>
          </select>
        </div>
      </div>

      <Table>
        <THead>
          <TR><TH>Name</TH><TH>Email / Phone</TH><TH>Role</TH><TH>Status</TH><TH>Joined</TH><TH>Actions</TH></TR>
        </THead>
        <TBody>
          {data?.users.length === 0 && (
            <TR><TD className="text-center py-8 text-slate-500">No users found</TD><TD></TD><TD></TD><TD></TD><TD></TD><TD></TD></TR>
          )}
          {data?.users.map((u) => (
            <TR key={u.id}>
              <TD>{u.fullName}</TD>
              <TD className="text-slate-500">{u.email ?? u.phone ?? '—'}</TD>
              <TD><Badge variant="info">{u.role}</Badge></TD>
              <TD>
                <Badge variant={u.status === 'ACTIVE' ? 'success' : u.status === 'SUSPENDED' ? 'danger' : 'neutral'}>
                  {u.status}
                </Badge>
              </TD>
              <TD className="text-slate-500 text-xs">{new Date(u.createdAt).toLocaleDateString()}</TD>
              <TD>
                {u.status === 'ACTIVE' ? (
                  <Button size="sm" variant="danger" onClick={() => suspend.mutate({ id: u.id, suspended: true })}>
                    Suspend
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => suspend.mutate({ id: u.id, suspended: false })}>
                    Activate
                  </Button>
                )}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>

      <footer className="mt-4 flex items-center justify-between text-sm text-slate-500">
        <span>Total: {data?.pagination.total ?? 0}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</Button>
          <span>Page {page} of {data?.pagination.pages ?? 1}</span>
          <Button size="sm" variant="outline" disabled={page >= (data?.pagination.pages ?? 1)} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </footer>
    </div>
  );
}
