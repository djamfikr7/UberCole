'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Minus, ShieldCheck, UserCog, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Table, THead, TBody, TR, TH, TD } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/state-views';

/**
 * A-017 Admins & Roles — 1785335029.png (Roles & Permissions)
 * Staff account directory + capability matrix derived from actual route authorization.
 */

interface StaffUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  role: 'ADMIN' | 'DISPATCHER';
  status: string;
  createdAt: string;
}

interface UsersResponse {
  users: StaffUser[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

const ROLE_VARIANT: Record<string, 'warning' | 'info' | 'neutral'> = {
  ADMIN: 'warning',
  DISPATCHER: 'info',
};

// Capability matrix — mirrors the backend authorize() guards.
type Access = 'yes' | 'no' | 'partial';
interface Capability {
  label: string;
  admin: Access;
  dispatcher: Access;
  note?: string;
}
const CAPABILITIES: Capability[] = [
  { label: 'User management (edit / suspend)', admin: 'yes', dispatcher: 'no' },
  { label: 'Driver approval & suspension', admin: 'yes', dispatcher: 'no' },
  { label: 'Verification queue review', admin: 'yes', dispatcher: 'yes' },
  { label: 'Trip monitoring & history', admin: 'yes', dispatcher: 'yes' },
  { label: 'Manual dispatch & reassignment', admin: 'yes', dispatcher: 'yes' },
  { label: 'Surge zone management', admin: 'yes', dispatcher: 'partial', note: 'Dispatchers view zones; editing is admin-only' },
  { label: 'Pricing rule configuration', admin: 'yes', dispatcher: 'no' },
  { label: 'Promotion management', admin: 'yes', dispatcher: 'no' },
  { label: 'Broadcast notifications', admin: 'yes', dispatcher: 'no' },
  { label: 'Feature flag toggles', admin: 'yes', dispatcher: 'no' },
  { label: 'Audit log access', admin: 'yes', dispatcher: 'no' },
];

function AccessIcon({ access }: { access: Access }) {
  if (access === 'yes') return <Check size={16} className="text-secondary" aria-label="Allowed" />;
  if (access === 'partial') return <Minus size={16} className="text-accent" aria-label="Partial" />;
  return <X size={16} className="text-muted-foreground dark:text-muted-foreground" aria-label="Denied" />;
}

export default function AdminsPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['staff-users'],
    queryFn: () => api.get<UsersResponse>('/api/v1/admin/users?limit=200'),
  });

  const staff = useMemo(
    () => (data?.users ?? []).filter((u) => u.role === 'ADMIN' || u.role === 'DISPATCHER'),
    [data]
  );

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Admins & Roles</h1>
        <p className="mt-1 text-sm text-muted-foreground">Staff accounts and what each role can do</p>
      </div>

      {/* Staff accounts */}
      <section className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 dark:border-border">
          <UserCog size={16} className="text-muted-foreground" />
          <h2 className="text-sm font-semibold">Staff accounts</h2>
          <Badge variant="neutral">{staff.length}</Badge>
        </div>
        {error ? (
          <ErrorState title="Failed to load staff" onRetry={() => refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={3} cols={5} />
        ) : staff.length === 0 ? (
          <EmptyState icon={<UserCog size={20} />} title="No staff accounts" description="Admin and dispatcher accounts will appear here." />
        ) : (
          <Table>
            <THead>
              <TR><TH>Name</TH><TH>Email</TH><TH>Role</TH><TH>Status</TH><TH>Since</TH></TR>
            </THead>
            <TBody>
              {staff.map((u) => (
                <TR key={u.id}>
                  <TD className="font-medium">{u.fullName}</TD>
                  <TD className="text-muted-foreground">{u.email ?? u.phone ?? '—'}</TD>
                  <TD><Badge variant={ROLE_VARIANT[u.role] ?? 'neutral'}>{u.role}</Badge></TD>
                  <TD><Badge variant={u.status === 'ACTIVE' ? 'success' : 'neutral'}>{u.status}</Badge></TD>
                  <TD className="text-xs text-muted-foreground">{new Date(u.createdAt).toLocaleDateString()}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </section>

      {/* Roles & permissions matrix */}
      <section className="rounded-lg border border-border bg-white dark:border-border dark:bg-card/40">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 dark:border-border">
          <ShieldCheck size={16} className="text-muted-foreground" />
          <h2 className="text-sm font-semibold">Roles & permissions</h2>
        </div>
        <Table>
          <THead>
            <TR>
              <TH>Capability</TH>
              <TH className="text-center">Admin</TH>
              <TH className="text-center">Dispatcher</TH>
            </TR>
          </THead>
          <TBody>
            {CAPABILITIES.map((c) => (
              <TR key={c.label}>
                <TD>
                  <span className="font-medium">{c.label}</span>
                  {c.note && <p className="text-xs text-muted-foreground">{c.note}</p>}
                </TD>
                <TD className="text-center"><AccessIcon access={c.admin} /></TD>
                <TD className="text-center"><AccessIcon access={c.dispatcher} /></TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <div className="flex items-center gap-4 border-t border-border px-4 py-3 text-xs text-muted-foreground dark:border-border">
          <span className="flex items-center gap-1"><Check size={14} className="text-secondary" /> Full access</span>
          <span className="flex items-center gap-1"><Minus size={14} className="text-accent" /> Limited</span>
          <span className="flex items-center gap-1"><X size={14} className="text-muted-foreground" /> No access</span>
        </div>
      </section>
    </div>
  );
}
