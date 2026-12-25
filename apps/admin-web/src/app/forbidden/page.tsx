'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';

/** Landing page for authenticated sessions without ADMIN role. */
export default function ForbiddenPage() {
  const router = useRouter();
  const { logout } = useAuth();

  useEffect(() => {
    // Clear the non-admin token so a reload does not loop back to /forbidden.
    void logout();
  }, [logout]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-4 text-center">
        <h1 className="text-2xl font-bold text-foreground">Admin access required</h1>
        <p className="text-sm text-muted-foreground">
          This console is restricted to ADMIN accounts. Sign in with an administrator account to continue.
        </p>
        <Button onClick={() => router.replace('/login')}>Back to sign in</Button>
      </div>
    </main>
  );
}
