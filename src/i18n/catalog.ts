export const LOCALES = ['ru', 'pl', 'en', 'de'] as const;
export type Locale = typeof LOCALES[number];
export const LOCALE_LABELS: Record<Locale, string> = { ru: 'Русский', pl: 'Polski', en: 'English', de: 'Deutsch' };
export const FORMAT_LOCALES: Record<Locale, string> = { ru: 'ru-RU', pl: 'pl-PL', en: 'en-GB', de: 'de-DE' };
export const isLocale = (value: unknown): value is Locale => typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
import { messages } from './messages';
import { settingsMessages } from './settings-messages';
import { authMessages } from './auth-messages';

// Translate explicitly identified interface messages, never arbitrary user-entered values.
export function translate(source: string, locale: Locale, ...args: unknown[]): string {
  const pattern = locale === 'ru' ? source : settingsMessages[source]?.[locale] ?? authMessages[source]?.[locale] ?? messages[source]?.[locale] ?? source;
  return args.length ? pattern.replace(/\{(\d+)\}/g, (_, index) => String(args[Number(index)] ?? '')) : pattern.replace(/&quot;/g, '"');
}
