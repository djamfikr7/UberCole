'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Headphones, MapPinned, Radio, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api-client';

interface LoginResponse {
  user: { id: string; email?: string | null; fullName: string; role: string };
  accessToken: string;
  refreshToken: string;
}

/** Roles allowed into the dispatcher console (matches the backend guards). */
const ALLOWED_ROLES = ['DISPATCHER', 'ADMIN'];

export default function DispatcherLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('dispatcher@ubercole.test');
  const [password, setPassword] = useState('dispatcher12345');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<LoginResponse>(
        '/api/v1/auth/login',
        { email, password }
      );

      // Role gate: the dispatcher console is for dispatcher/admin staff only.
      // Check BEFORE storing anything so a rider/driver/merchant session is
      // never written into this app's storage or cookie.
      const role = res.user?.role;
      if (!role || !ALLOWED_ROLES.includes(role)) {
        setError(
          `This account has the ${role ?? 'unknown'} role and cannot access the dispatcher console. ` +
          'Sign in with a dispatcher or admin account.'
        );
        return;
      }
      if (!res.accessToken || !res.refreshToken) {
        setError('Login response was incomplete. Please try again.');
        return;
      }

      localStorage.setItem('dispatcher_access_token', res.accessToken);
      localStorage.setItem('dispatcher_refresh_token', res.refreshToken);
      // Set cookie for Next.js middleware auth guard
      document.cookie = `dispatcher_access_token=${res.accessToken}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
      router.push('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-surface-background lg:grid-cols-2">
      {/* Brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0A0810] p-10 text-white lg:flex">
        <div className="absolute -right-20 top-16 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-secondary/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-base font-black text-[#190610]">
            U
          </span>
          <div>
            <p className="text-base font-bold leading-tight">UberCole</p>
            <p className="text-[11px] uppercase tracking-wider text-white/60">Dispatch console</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight">Every trip on the map, in real time.</h1>
          <p className="mt-4 text-sm leading-relaxed text-white/70">
            Watch the fleet, assign drivers, and keep riders moving across the city.
          </p>

          <ul className="mt-8 space-y-4 text-sm">
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><MapPinned size={16} /></span>
              Live map and active rides
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><Radio size={16} /></span>
              Supply / demand and queue health
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><Headphones size={16} /></span>
              Manual assignment and escalation
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><ShieldCheck size={16} /></span>
              Role-guarded staff access
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-white/40">UberCole · Algeria-first ride &amp; delivery platform</p>
      </section>

      {/* Form panel */}
      <section className="flex items-center justify-center p-6">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-xl border border-border bg-surface-card p-8 shadow-sm"
        >
          <header className="mb-6">
            <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-black text-primary-foreground lg:hidden">
              U
            </span>
            <h1 className="text-xl font-bold text-text-primary">Dispatcher sign in</h1>
            <p className="mt-1 text-sm text-text-tertiary">Use a dispatcher or admin account.</p>
          </header>

          <div className="mb-4">
            <label htmlFor="dispatcher-email" className="mb-1 block text-sm text-text-secondary">Email</label>
            <input
              id="dispatcher-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="h-11 w-full rounded-lg border border-border bg-surface-input px-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="mb-4">
            <label htmlFor="dispatcher-password" className="mb-1 block text-sm text-text-secondary">Password</label>
            <input
              id="dispatcher-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              aria-describedby={error ? 'login-error' : undefined}
              className="h-11 w-full rounded-lg border border-border bg-surface-input px-3 text-text-primary focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {error && (
            <p id="login-error" role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-11 w-full rounded-lg bg-primary font-semibold text-primary-foreground transition-colors hover:bg-primary-dark disabled:opacity-50"
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}
