'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error } = useAuth();
  const [email, setEmail] = useState('admin@ubercole.test');
  const [password, setPassword] = useState('admin12345');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      console.log('[LOGIN] attempting login with', { email });
      await login({ email, password });
      console.log('[LOGIN] success, navigating to /');
      router.push('/');
    } catch (err) {
      console.error('[LOGIN] failed:', err);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <Card className="w-full max-w-md p-8">
        <header className="text-center mb-6">
          <h1 className="text-2xl font-bold">UberCole Admin</h1>
          <p className="text-slate-500 text-sm mt-1">Sign in to your account</p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium block mb-1">Email</label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          </div>
          <div>
            <label className="text-sm font-medium block mb-1">Password</label>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button type="submit" disabled={isLoading} fullWidth>
            {isLoading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <footer className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500">
          <p>MVP seed credentials prefilled. See wiki/Contributing for real onboarding.</p>
        </footer>
      </Card>
    </main>
  );
}
