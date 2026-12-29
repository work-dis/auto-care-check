import { describe, expect, it } from 'vitest';
import { translate, LOCALES, FORMAT_LOCALES } from '../i18n/catalog';
import { categoryLabel, statusReasonLabel } from '../i18n/domain-labels';
import { formatMoney } from '../domain/money/currencies';

describe('AutoPulse interface locales', () => {
  it('provides the four selected interface languages', () => {
    expect(LOCALES).toEqual(['ru', 'pl', 'en', 'de']);
    expect(translate('Мой гараж', 'pl')).toBe('Mój garaż');
    expect(translate('Мой гараж', 'en')).toBe('My garage');
    expect(translate('Мой гараж', 'de')).toBe('Meine Garage');
    expect(translate('Мой гараж', 'ru')).toBe('Мой гараж');
    expect(translate('Валюта по умолчанию', 'de')).toBe('Standardwährung');
    expect(FORMAT_LOCALES.pl).toBe('pl-PL');
  });
  it('translates computed status details without editing source data', () => {
    expect(statusReasonLabel('Просрочено на 2 дня и 50 км', 'en')).toBe('Overdue by 2 days and 50 km');
    expect(statusReasonLabel('В норме: осталось 22 дн. или 50 км', 'pl')).toBe('W normie: pozostało 22 dni lub 50 km');
    expect(categoryLabel({ name: 'Шины и колёса', isSystem: true }, 'de')).toBe('Reifen und Räder');
    expect(categoryLabel({ name: 'Шины и колёса', isSystem: false }, 'de')).toBe('Шины и колёса');
  });
  it('keeps expense currency separate from interface locale', () => {
    expect(formatMoney(50, 'EUR', FORMAT_LOCALES.pl)).toContain('€');
    expect(formatMoney(50, 'PLN', FORMAT_LOCALES.pl)).toContain('zł');
  });
});
