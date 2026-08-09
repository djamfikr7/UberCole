'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Search, Users as UsersIcon } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';
import { UserDetailDrawer } from '@/components/user-detail-drawer';

/**
 * Users list — 1785334944.png (List View). Rows open the detail drawer.
 */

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
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['users', page, search, role],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) qs.set('q', search);
      if (role) qs.set('role', role);
      return api.get<ListResponse>(`/api/v1/admin/users?${qs}`);
    },
  });

  return (
    <div className="space-y-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Users</h1>
          <p className="mt-1 text-sm text-slate-500">{data?.pagination.total ?? '—'} registered accounts</p>
        </div>
        <div className="flex gap-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search by name…"
              className="w-64 pl-9"
            />
          </div>
          <select
            className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-800"
            value={role}
            onChange={(e) => { setRole(e.target.value); setPage(1); }}
          >
            <option value="">All roles</option>
            <option value="RIDER">Riders</option>
            <option value="DRIVER">Drivers</option>
            <option value="ADMIN">Admins</option>
            <option value="DISPATCHER">Dispatchers</option>
          </select>
        </div>
      </div>

      {error ? (
        <ErrorState title="Failed to load users" onRetry={() => refetch()} className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800" />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/40">
          {isLoading ? (
            <TableSkeleton rows={8} cols={5} />
          ) : !data || data.users.length === 0 ? (
            <EmptyState icon={<UsersIcon size={26} />} title="No users found" description={search ? `No matches for “${search}”.` : 'No accounts match the current filters.'} />
          ) : (
            <div className="p-4">
              <Table>
                <THead>
                  <TR><TH>Name</TH><TH>Contact</TH><TH>Role</TH><TH>Status</TH><TH>Joined</TH></TR>
                </THead>
                <TBody>
                  {data.users.map((u) => (
                    <TR key={u.id} className="cursor-pointer" onClick={() => setSelectedId(u.id)}>
                      <TD>
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-600 dark:bg-sky-900/40 dark:text-sky-400">
                            {u.fullName.charAt(0)}
                          </div>
                          <span className="font-medium">{u.fullName}</span>
                        </div>
                      </TD>
                      <TD className="text-slate-500">{u.email ?? u.phone ?? '—'}</TD>
                      <TD><Badge variant="info">{u.role}</Badge></TD>
                      <TD>
                        <Badge variant={u.status === 'ACTIVE' ? 'success' : u.status === 'SUSPENDED' ? 'danger' : 'neutral'}>
                          {u.status}
                        </Badge>
                      </TD>
                      <TD className="text-xs text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
              <Pagination page={data.pagination.page} pages={data.pagination.pages} onPageChange={setPage} />
            </div>
          )}
        </div>
      )}

      <UserDetailDrawer userId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
