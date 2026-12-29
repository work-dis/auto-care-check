import { translate, FORMAT_LOCALES, type Locale } from './catalog';

// Only reference data explicitly marked as system-owned is translated.
export function categoryLabel(category: { name: string; isSystem?: boolean }, locale: Locale): string {
  return category.isSystem ? translate(category.name, locale) : category.name;
}

// Status explanations are generated exclusively by the deadline engine, not user content.
export function statusReasonLabel(reason: string, locale: Locale): string {
  if (locale === 'ru') return reason;
  const number = (raw: string) => Number(raw).toLocaleString(FORMAT_LOCALES[locale]);
  const overdue = /^Просрочено на (\d+) (?:день|дня|дней|дн\.)(?: и (\d+) км)?$/.exec(reason);
  if (overdue) return overdue[2] ? translate('Просрочено на {0} дн. и {1} км', locale, number(overdue[1]), number(overdue[2])) : translate('Просрочено на {0} дн.', locale, number(overdue[1]));
  const overdueMileage = /^Просрочено на (\d+) км$/.exec(reason);
  if (overdueMileage) return translate('Просрочено на {0} км', locale, number(overdueMileage[1]));
  const due = /^(Скоро потребуется|Под присмотром|В норме): осталось (-?\d+) (дн\.|день|дня|дней|км)(?: или (-?\d+) км)?$/.exec(reason);
  if (due) {
    const time = due[3] !== 'км';
    const value = due[4] ? translate('{0} дн. или {1} км', locale, number(due[2]), number(due[4])) : translate(time ? '{0} дн.' : '{0} км', locale, number(due[2]));
    return translate('{0}: осталось {1}', locale, translate(due[1], locale), value);
  }
  return translate(reason, locale);
}
