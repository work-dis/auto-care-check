'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FORMAT_LOCALES, isLocale, translate, type Locale } from '@/i18n/catalog';
import { SUPPORTED_CURRENCIES, type SupportedCurrency } from '@/domain/money/currencies';

type Preferences = { locale: Locale; defaultCurrency: SupportedCurrency };
type ContextValue = Preferences & { t: (source: string, ...args: unknown[]) => string; formatLocale: string; ready: boolean; setPreferences: (value: Partial<Preferences>) => void };
const initial: Preferences = { locale: 'ru', defaultCurrency: 'RUB' };
const Context = createContext<ContextValue>({ ...initial, t: source => source, formatLocale: FORMAT_LOCALES.ru, ready: false, setPreferences: () => {} });
const isCurrency = (value: unknown): value is SupportedCurrency => typeof value === 'string' && (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
const STORAGE_KEY = 'autopulse-interface-preferences';

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [preferences, setState] = useState(initial);
  const [ready, setReady] = useState(false);
  const setPreferences = useCallback((value: Partial<Preferences>) => {
    setReady(true);
    setState(current => {
      const next = { ...current, ...(isLocale(value.locale) ? { locale: value.locale } : {}), ...(isCurrency(value.defaultCurrency) ? { defaultCurrency: value.defaultCurrency } : {}) };
      return next.locale === current.locale && next.defaultCurrency === current.defaultCurrency ? current : next;
    });
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const local = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}');
        setPreferences(local);
      } catch { setReady(true); /* ignore invalid cache */ }
    }, 0);
    return () => clearTimeout(timer);
  }, [setPreferences]);
  useEffect(() => { document.documentElement.lang = preferences.locale; }, [preferences.locale]);
  useEffect(() => {
    if (!ready) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); } catch { /* privacy mode */ }
  }, [preferences, ready]);
  const t = useCallback((source: string, ...args: unknown[]) => translate(source, preferences.locale, ...args), [preferences.locale]);
  const context = useMemo<ContextValue>(() => ({ ...preferences, ready, formatLocale: FORMAT_LOCALES[preferences.locale], t, setPreferences }), [preferences, ready, setPreferences, t]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}
export function usePreferences() { return useContext(Context); }
