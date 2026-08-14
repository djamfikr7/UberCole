'use client';

import { ThemeProvider } from '@ubercole/ui';

export function Providers({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
