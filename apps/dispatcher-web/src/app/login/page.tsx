'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api-client';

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
      const res = await api.post<{ accessToken: string; refreshToken: string }>(
        '/api/v1/auth/login',
        { email, password }
      );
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
    <main className="min-h-screen flex items-center justify-center bg-surface-background">
      <form onSubmit={handleSubmit} className="w-96 bg-surface-card p-8 rounded-lg space-y-4">
        <h1 className="text-xl font-bold text-text-primary">UberCole Dispatcher</h1>
        <div>
          <label className="text-sm block mb-1 text-text-secondary">Email</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
            className="w-full h-10 px-3 rounded bg-surface-input border border-border text-text-primary" />
        </div>
        <div>
          <label className="text-sm block mb-1 text-text-secondary">Password</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
            className="w-full h-10 px-3 rounded bg-surface-input border border-border text-text-primary" />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button type="submit" disabled={loading} className="w-full h-10 bg-primary hover:bg-primary rounded font-semibold text-primary-foreground disabled:opacity-50">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
