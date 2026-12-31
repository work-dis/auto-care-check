'use client';

import { useEffect } from 'react';
import { usePreferences } from '@/components/LocaleProvider';

const RESOURCE = '/dor-ny2027/';
const STYLE_ID = 'dor-ny2027-styles';
const SCRIPT_ID = 'dor-ny2027-script';

/**
 * One isolated visual greeting per document launch, after locale and hydration
 * are ready. Neither the app's auth nor data are passed to the greeting.
 */
export default function DorNewYearGreeting() {
  const { locale, ready } = usePreferences();

  useEffect(() => {
    const date = new Date();
    if (!ready || date.getFullYear() !== 2027 || date.getMonth() !== 0 ||
        document.getElementById(STYLE_ID) || document.getElementById(SCRIPT_ID)) return;

    // Wait for styling before allowing the greeting to show. The IDs make
    // this idempotent across React Strict Mode and client-side navigation.
    const style = document.createElement('link');
    style.id = STYLE_ID;
    style.rel = 'stylesheet';
    style.href = RESOURCE + 'dor-new-year.css';
    style.addEventListener('load', () => {
      if (document.getElementById(SCRIPT_ID)) return;
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = RESOURCE + 'dor-new-year.js';
      script.dataset.app = 'autopulse';
      script.dataset.locale = locale;
      script.async = true;
      document.head.appendChild(script);
    }, { once: true });
    document.head.appendChild(style);
  }, [locale, ready]);

  return null;
}
