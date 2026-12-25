/**
 * theme-provider.tsx — UberCole Design System v2 theme engine.
 *
 * Shared across all five apps:
 *  - web (Next.js + Expo web): toggles the `dark` class on documentElement,
 *    which flips every CSS-variable-driven token (Tailwind & NativeWind).
 *  - native (Expo): toggles the `dark` class on the root wrapper View and
 *    syncs the system color scheme (status bar).
 *
 * Modes: 'light' | 'dark' | 'system' (system resolves via matchMedia and
 * follows live changes). Persistence: localStorage on web, provided storage
 * on native.
 *
 * Default is 'dark': the Aurora identity is dark-first, and the design tokens
 * are specified dark by default. A persisted user choice still wins.
 */

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: ResolvedTheme;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const STORAGE_KEY = 'ubercole_theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function systemPrefersDark(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

interface ThemeProviderProps {
  children: ReactNode;
  /** Native-only: AsyncStorage/SecureStore-compatible get/set pair. */
  storage?: { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void> };
}

export function ThemeProvider({ children, storage }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>('dark');

  // Hydrate persisted mode once
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const raw =
          (typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null) ??
          (await storage?.get(STORAGE_KEY)) ??
          null;
        if (!cancelled && (raw === 'light' || raw === 'dark' || raw === 'system')) {
          setModeState(raw);
        }
      } catch {
        // fall back to system
      }
    };
    void load();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [systemDark, setSystemDark] = useState<boolean>(() => systemPrefersDark());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolved: ResolvedTheme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  const isDark = resolved === 'dark';

  // Apply the class + persist
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', isDark);
    }
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, mode);
      void storage?.set(STORAGE_KEY, mode);
    } catch {
      // non-fatal
    }
  }, [isDark, mode, storage]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      resolved,
      isDark,
      setMode: setModeState,
      toggle: () => setModeState((m) => (m === 'dark' ? 'light' : 'dark')),
    }),
    [mode, resolved, isDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
