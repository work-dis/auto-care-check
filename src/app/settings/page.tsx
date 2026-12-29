'use client';

import { useState, useEffect } from 'react';
import { AlertTriangle, KeyRound, LogOut, Settings, ShieldAlert, Trash2, Save } from 'lucide-react';
import { usePreferences } from '@/components/LocaleProvider';
import { LOCALES, LOCALE_LABELS, type Locale, isLocale } from '@/i18n/catalog';
import { SUPPORTED_CURRENCIES, type SupportedCurrency } from '@/domain/money/currencies';
import { useToast } from '@/components/ToastProvider';
import PushNotificationButton from '@/components/PushNotificationButton';

export default function SettingsPage() {
  const { showToast } = useToast();
  const { locale, defaultCurrency, t, formatLocale, setPreferences } = usePreferences();
  const [formData, setFormData] = useState({
    username: '',
    name: '',
    email: '',
    locale: locale,
    defaultCurrency: defaultCurrency,
    timezone: 'UTC',
    defaultReminderTime: '09:00',
    quietHoursStart: '',
    quietHoursEnd: '',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmValue, setDeleteConfirmValue] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });

  useEffect(() => {
    async function loadPreferences() {
      try {
        const res = await fetch('/api/me');
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setFormData({
              username: data.user.username || '',
              name: data.user.name || '',
              email: data.user.email || '',
              locale: isLocale(data.user.locale) ? data.user.locale : 'ru',
              defaultCurrency: SUPPORTED_CURRENCIES.includes(data.user.defaultCurrency) ? data.user.defaultCurrency : 'RUB',
              timezone: data.user.timezone || 'UTC',
              defaultReminderTime: data.user.defaultReminderTime || '09:00',
              quietHoursStart: data.user.quietHoursStart || '',
              quietHoursEnd: data.user.quietHoursEnd || '',
            });
          }
        }
      } catch (err) {
        console.error('Failed to load settings:', err);
      } finally {
        setIsLoading(false);
      }
    }

    loadPreferences();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setIsSaving(true);

    const payload = {
      locale: formData.locale,
      defaultCurrency: formData.defaultCurrency,
      timezone: formData.timezone,
      defaultReminderTime: formData.defaultReminderTime,
      quietHoursStart: formData.quietHoursStart || null,
      quietHoursEnd: formData.quietHoursEnd || null,
    };

    try {
      const res = await fetch('/api/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setPreferences({ locale: formData.locale, defaultCurrency: formData.defaultCurrency });
        showToast(t("Настройки успешно сохранены"), 'success');
      } else {
        const data = await res.json();
        setErrors(data.error?.fieldErrors || { general: data.error?.message || t("Не удалось обновить настройки") });
      }
    } catch (err) {
      console.error(err);
      setErrors({ general: t("Сетевая ошибка при сохранении") });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    try {
      setIsLoggingOut(true);
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.assign('/login');
    }
  };

  const handleProfileSave = async () => {
    setIsSavingProfile(true);
    try {
      const response = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: formData.name, email: formData.email || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || t("Не удалось обновить профиль"));
      showToast(t("Профиль обновлён"), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("Ошибка обновления профиля"), 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsChangingPassword(true);
    try {
      const response = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'password', ...passwords }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || t("Не удалось сменить пароль"));
      setPasswords({ currentPassword: '', newPassword: '' });
      showToast(t("Пароль изменён, прежние сеансы завершены"), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("Ошибка смены пароля"), 'error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmValue !== formData.username) {
      setErrors((prev) => ({
        ...prev,
        deleteAccount: t("Введите логин аккаунта точно, чтобы подтвердить удаление."),
      }));
      return;
    }

    try {
      setIsDeleting(true);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.deleteAccount;
        return next;
      });

      const response = await fetch('/api/me', {
        method: 'DELETE',
      });

      if (!response.ok) {
        const data = await response.json();
        setErrors((prev) => ({
          ...prev,
          deleteAccount: data.error?.message || t("Не удалось удалить аккаунт"),
        }));
        return;
      }

      showToast(t("Аккаунт удалён"), 'success');
      window.location.assign('/login');
    } catch (error) {
      console.error(error);
      setErrors((prev) => ({
        ...prev,
        deleteAccount: t("Сетевая ошибка при удалении аккаунта"),
      }));
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-t-teal-500 border-neutral-800"></div>
      </div>
    );
  }

  const timezones = [
    { value: 'Europe/Warsaw', label: t("Варшава") },
    { value: 'Europe/Berlin', label: t("Берлин") },
    { value: 'Europe/London', label: t("Лондон") },
    { value: 'America/New_York', label: t("Нью-Йорк") },
    { value: 'UTC', label: t("UTC (Всемирное время)") },
    { value: 'Europe/Moscow', label: t("Москва (MSK, UTC+3)") },
    { value: 'Europe/Minsk', label: t("Минск (UTC+3)") },
    { value: 'Europe/Kaliningrad', label: t("Калининград (UTC+2)") },
    { value: 'Europe/Samara', label: t("Самара (SAMT, UTC+4)") },
    { value: 'Asia/Yekaterinburg', label: t("Екатеринбург (YEKT, UTC+5)") },
    { value: 'Asia/Omsk', label: t("Омск (OMST, UTC+6)") },
    { value: 'Asia/Novosibirsk', label: t("Новосибирск (KRAT, UTC+7)") },
    { value: 'Asia/Irkutsk', label: t("Иркутск (IRKT, UTC+8)") },
    { value: 'Asia/Yakutsk', label: t("Якутск (YAKT, UTC+9)") },
    { value: 'Asia/Vladivostok', label: t("Владивосток (VLAT, UTC+10)") },
    { value: 'Asia/Magadan', label: t("Магадан (SRET, UTC+11)") },
    { value: 'Asia/Kamchatka', label: t("Камчатка (PETT, UTC+12)") },
  ];

  return (
    <div className="space-y-6 max-w-2xl pb-24 md:pb-10">
      <div>
        <h1 className="text-3xl font-extrabold text-white flex items-center gap-3">
          <Settings className="h-8 w-8 text-teal-400" />
          {t("Настройки аккаунта")}
        </h1>
        <p className="mt-2 text-sm text-neutral-400 leading-relaxed">
          {t("Управляйте профилем, уведомлениями и действиями аккаунта. Опасные действия спрятаны внизу страницы.")}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">

        {errors.general && (
          <div className="flex items-center gap-3 rounded-lg border border-red-500/20 bg-red-950/20 p-4 text-sm text-red-300">
            <ShieldAlert className="h-5 w-5 text-red-400 shrink-0" />
            <span>{errors.general}</span>
          </div>
        )}

        <div className="rounded-xl border border-neutral-850 bg-[#121214] p-6 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-white">{t("Профиль")}</h2>
            <p className="mt-1 text-xs text-neutral-400">
              {t("Базовая информация текущего аккаунта.")}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                {t("Имя")}
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))}
                className="min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                {t("Логин")}
              </label>
              <input
                type="text"
                value={formData.username}
                readOnly
                className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-neutral-400 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(event) => setFormData((current) => ({ ...current, email: event.target.value }))}
              placeholder="name@example.com"
              className="min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleProfileSave()}
            disabled={isSavingProfile}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-neutral-700 px-4 text-sm font-semibold text-neutral-200 hover:border-teal-500/40 hover:text-teal-300 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {isSavingProfile ? t("Сохраняем…") : t("Сохранить профиль")}
          </button>
        </div>

        <div className="rounded-xl border border-neutral-850 bg-[#121214] p-6 space-y-4">
          <h2 className="text-sm font-bold text-white">{t("Язык и валюта")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-neutral-400">
              {t("Язык интерфейса")}
              <select aria-label={t("Язык интерфейса")} value={formData.locale}
                onChange={event => { const value = event.currentTarget.value as Locale; setFormData(current => ({...current, locale: value})); }}
                className="mt-2 min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-white">
                {LOCALES.map(value => <option key={value} value={value}>{LOCALE_LABELS[value]}</option>)}
              </select>
            </label>
            <label className="block text-xs font-semibold text-neutral-400">
              {t("Валюта по умолчанию")}
              <select aria-label={t("Валюта по умолчанию")} value={formData.defaultCurrency}
                onChange={event => { const value = event.currentTarget.value as SupportedCurrency; setFormData(current => ({...current, defaultCurrency: value})); }}
                className="mt-2 min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-white">
                {SUPPORTED_CURRENCIES.map(value => <option key={value} value={value}>{value} — {new Intl.DisplayNames([formatLocale], {type:'currency'}).of(value)}</option>)}
              </select>
            </label>
          </div>
          <p className="text-xs text-neutral-500">{t("Для новых расходов, заправок и бюджетов. Существующие записи не пересчитываются.")}</p>
        </div>

        {/* Panel Container */}
        <div className="rounded-xl border border-neutral-850 bg-[#121214] p-6 space-y-5">
          {/* Timezone */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
              {t("Часовой пояс")}
            </label>
            <select
              value={formData.timezone}
              onChange={(e) => setFormData((prev) => ({ ...prev, timezone: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
            >
              {timezones.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
            {errors.timezone && <p className="mt-1 text-xs text-red-400">{errors.timezone}</p>}
          </div>

          {/* Default Daily Reminder Time */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
              {t("Стандартное время ежедневной проверки (ЧЧ:ММ)")}
            </label>
            <input
              type="time"
              value={formData.defaultReminderTime}
              onChange={(e) => setFormData((prev) => ({ ...prev, defaultReminderTime: e.target.value }))}
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
              required
            />
            <p className="mt-1 text-[10px] text-neutral-500">
              {t("Время, в которое воркер будет планировать отправку ежедневных напоминаний.")}
            </p>
            {errors.defaultReminderTime && <p className="mt-1 text-xs text-red-400">{errors.defaultReminderTime}</p>}
          </div>

          {/* Quiet Hours */}
          <div className="border-t border-neutral-900 pt-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">{t("Режим «Не беспокоить» (тихие часы)")}</h3>
              <p className="mt-1 text-xs text-neutral-400">
                {t("Уведомления, сгенерированные в этот промежуток времени, будут отложены до окончания тихих часов.")}
              </p>
            </div>

            <div className="grid gap-4 grid-cols-2">
              <div>
                <label className="block text-[10px] uppercase font-semibold text-neutral-500 mb-1.5">
                  {t("Начало тихих часов")}
                </label>
                <input
                  type="time"
                  value={formData.quietHoursStart}
                  onChange={(e) => setFormData((prev) => ({ ...prev, quietHoursStart: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
                />
                {errors.quietHoursStart && <p className="mt-1 text-xs text-red-400">{errors.quietHoursStart}</p>}
              </div>

              <div>
                <label className="block text-[10px] uppercase font-semibold text-neutral-500 mb-1.5">
                  {t("Конец тихих часов")}
                </label>
                <input
                  type="time"
                  value={formData.quietHoursEnd}
                  onChange={(e) => setFormData((prev) => ({ ...prev, quietHoursEnd: e.target.value }))}
                  className="w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
                />
                {errors.quietHoursEnd && <p className="mt-1 text-xs text-red-400">{errors.quietHoursEnd}</p>}
              </div>
            </div>
          </div>

          {/* Push Notifications */}
          <div className="border-t border-neutral-900 pt-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-white">{t("Push-уведомления")}</h3>
              <p className="mt-1 text-xs text-neutral-400">
                {t("Получайте уведомления о приближающемся ТО в браузере, даже когда вкладка закрыта.")}
              </p>
            </div>
            <PushNotificationButton />
          </div>
        </div>

        {/* Action Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center gap-2 rounded-lg bg-teal-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-teal-400 transition-colors disabled:opacity-55 cursor-pointer"
          >
            <Save className="h-4.5 w-4.5" />
            {isSaving ? t("Сохранение...") : t("Сохранить настройки")}
          </button>
        </div>
      </form>

      <form onSubmit={handlePasswordChange} className="rounded-xl border border-neutral-850 bg-[#121214] p-6 space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <KeyRound className="h-4 w-4 text-teal-400" />
            {t("Смена пароля")}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            {t("После смены пароля все ранее выданные сеансы будут отозваны.")}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-neutral-400">{t("Текущий пароль")}</label>
            <input
              type="password"
              required
              value={passwords.currentPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, currentPassword: event.target.value }))}
              className="min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase text-neutral-400">{t("Новый пароль")}</label>
            <input
              type="password"
              required
              minLength={10}
              value={passwords.newPassword}
              onChange={(event) => setPasswords((current) => ({ ...current, newPassword: event.target.value }))}
              className="min-h-11 w-full rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 text-sm text-white focus:border-teal-500 focus:outline-none"
            />
          </div>
        </div>
        <button type="submit" disabled={isChangingPassword} className="min-h-11 rounded-lg bg-teal-500 px-5 text-sm font-bold text-black hover:bg-teal-400 disabled:opacity-50">
          {isChangingPassword ? t("Меняем…") : t("Изменить пароль")}
        </button>
      </form>

      <div className="rounded-xl border border-neutral-850 bg-[#121214] p-6 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white">{t("Сеанс")}</h2>
          <p className="mt-1 text-xs text-neutral-400">
            {t("Выход из аккаунта перенесён сюда и больше не показывается в общей навигации.")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="inline-flex items-center gap-2 rounded-lg border border-neutral-800 px-4 py-2.5 text-sm font-semibold text-neutral-200 transition-colors hover:border-neutral-700 hover:text-white disabled:opacity-60 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          {isLoggingOut ? t("Выход...") : t("Выйти из аккаунта")}
        </button>
      </div>

      <div className="rounded-xl border border-red-500/20 bg-red-950/10 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
          <div>
            <h2 className="text-sm font-bold text-red-300">{t("Опасная зона")}</h2>
            <p className="mt-1 text-xs text-red-200/80">
              {t("Удаление аккаунта необратимо. Будут удалены автомобили, планы ТО, записи обслуживания, observations и уведомления.")}
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-red-200/80 mb-1.5">
            {t("Для подтверждения введите логин аккаунта")}
          </label>
          <input
            type="text"
            value={deleteConfirmValue}
            onChange={(e) => setDeleteConfirmValue(e.target.value)}
            placeholder={formData.username || 'ivan123'}
            className="w-full rounded-lg border border-red-500/20 bg-neutral-950 px-3.5 py-2 text-sm text-white placeholder:text-neutral-600 focus:border-red-400 focus:outline-none"
          />
          {errors.deleteAccount && (
            <p className="mt-2 text-xs text-red-300">{errors.deleteAccount}</p>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleDeleteAccount}
            disabled={isDeleting}
            className="inline-flex items-center gap-2 rounded-lg bg-red-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-400 disabled:opacity-60 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            {isDeleting ? t("Удаление...") : t("Удалить аккаунт")}
          </button>
        </div>
      </div>
    </div>
  );
}
