/**
 * @ubercole/shared — React bindings for the i18n store (P05)
 *
 * Provides <I18nProvider> + useI18n() for React (Expo/Next) apps:
 *  - locale state synced with the shared store (subscribe/emit)
 *  - bound translator + DZD/units formatters
 *  - optional RTL callback (e.g. I18nManager.forceRTL) invoked on change
 *
 * Usage:
 *   <I18nProvider onLocaleChange={(l) => I18nManager.forceRTL(l === 'ar')}>
 *     <App />
 *   </I18nProvider>
 *
 *   const { locale, setLocale, t, formatCurrency } = useI18n();
 *   t('nav.home') / formatCurrency(350) → "350,00 DA"
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getLocale,
  initLocale,
  isRTL,
  setLocale as setStoreLocale,
  storeLocale,
  subscribeLocale,
  t as translate,
  formatCurrency,
  formatDate,
  formatDistance,
  formatDuration,
  formatNumber,
  formatTime,
  type Locale,
} from './i18n';

export interface I18nValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string, fallback?: string) => string;
  formatCurrency: (value: number) => string;
  formatDistance: (meters: number) => string;
  formatDuration: (seconds: number) => string;
  formatDate: (iso: string | Date) => string;
  formatTime: (iso: string | Date) => string;
  formatNumber: (value: number, maxFrac?: number) => string;
  isRTL: boolean;
}

const I18nContext = createContext<I18nValue | null>(null);

export interface I18nProviderProps {
  children: ReactNode;
  /** Called whenever the locale changes (e.g. force RTL layout). */
  onLocaleChange?: (locale: Locale) => void;
  /** Override the initial locale (defaults to persisted or DEFAULT_LOCALE). */
  initialLocale?: Locale;
}

export function I18nProvider({ children, onLocaleChange, initialLocale }: I18nProviderProps) {
  // Initial state: explicit override > persisted > default
  const [locale, setLocaleState] = useState<Locale>(() => {
    initLocale();
    if (initialLocale && initialLocale !== getLocale()) setStoreLocale(initialLocale);
    return getLocale();
  });

  useEffect(() => {
    // Keep React state in sync with the shared store (other sources may change it)
    const unsubscribe = subscribeLocale((l) => {
      setLocaleState(l);
      onLocaleChange?.(l);
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLocale = useCallback((l: Locale) => {
    setStoreLocale(l);
    storeLocale(l); // best-effort persistence
  }, []);

  const value = useMemo<I18nValue>(() => {
    const t = (key: string, fallback?: string) => translate(locale, key, fallback);
    return {
      locale,
      setLocale,
      t,
      formatCurrency: (v: number) => formatCurrency(v, locale),
      formatDistance: (m: number) => formatDistance(m, locale),
      formatDuration: (s: number) => formatDuration(s, locale),
      formatDate: (d: string | Date) => formatDate(d, locale),
      formatTime: (d: string | Date) => formatTime(d, locale),
      formatNumber: (v: number, maxFrac = 2) => formatNumber(v, locale, maxFrac),
      isRTL: isRTL(locale),
    };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Hook — throws if used outside <I18nProvider>. */
export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within <I18nProvider>');
  }
  return ctx;
}
