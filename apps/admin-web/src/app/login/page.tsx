'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Car, ShieldCheck, Wallet } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading, error } = useAuth();
  const [email, setEmail] = useState('admin@ubercole.test');
  const [password, setPassword] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login({ email, password });
      router.push('/');
    } catch {
      /* error rendered from the auth hook */
    }
  }

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Brand panel */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#0A0810] p-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/30 blur-3xl" />
        <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-secondary/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-lg font-black text-[#190610]">
            U
          </span>
          <div>
            <p className="text-lg font-bold leading-tight">UberCole</p>
            <p className="text-xs uppercase tracking-wider text-white/60">Admin console</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-bold leading-tight">
            Run the whole platform from one place.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-white/70">
            Riders, drivers, trips, trust &amp; safety, settlements and payouts — every
            operational decision with live data behind it.
          </p>

          <ul className="mt-8 space-y-4 text-sm">
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <Car size={16} />
              </span>
              Live fleet and trip monitoring
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <Wallet size={16} />
              </span>
              Cash-first payments, wallet and payouts
            </li>
            <li className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10">
                <ShieldCheck size={16} />
              </span>
              Explainable trust &amp; safety enforcement
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-white/40">UberCole · Algeria-first ride &amp; delivery platform</p>
      </section>

      {/* Form panel */}
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-xl font-black text-primary-foreground">
              U
            </span>
          </div>

          <header className="mb-6">
            <h2 className="text-2xl font-bold text-foreground">Sign in</h2>
            <p className="mt-1 text-sm text-muted-foreground">Use your admin account to continue.</p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="mb-1 block text-sm font-medium text-foreground">
                Email
              </label>
              <Input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="[EMAIL_1]"
                autoComplete="email"
                className="h-11"
              />
            </div>
            <div>
              <label htmlFor="admin-password" className="mb-1 block text-sm font-medium text-foreground">
                Password
              </label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="h-11"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <Button type="submit" disabled={isLoading} fullWidth className="h-11">
              {isLoading ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <footer className="mt-8 border-t border-border pt-6 text-xs text-muted-foreground">
            <p>MVP seed credentials are documented in wiki/KNOWLEDGE-BASE.md.</p>
          </footer>
        </div>
      </section>
    </main>
  );
}
