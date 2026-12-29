'use client';

import { usePreferences } from '@/components/LocaleProvider';

import { RefreshCw, UserCircle2, WifiOff } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import BottomNav from '@/components/BottomNav';
import NotificationBell from '@/components/NotificationBell';
import Sidebar from '@/components/Sidebar';

interface SessionUser {
  id: string;
  username: string;
  email: string | null;
  name: string | null;
  timezone: string;
  defaultReminderTime: string;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
}

const AUTH_ROUTES = new Set(['/login', '/register']);

function getInitials(user: SessionUser) {
  const source = (user.name || user.username).trim();
  const [first = '', second = ''] = source.split(/\s+/);
  return `${first[0] || ''}${second[0] || ''}`.toUpperCase() || source.slice(0, 2).toUpperCase();
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { t: tr, setPreferences } = usePreferences();
  const pathname = usePathname();
  const router = useRouter();
  const isAuthRoute = AUTH_ROUTES.has(pathname);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isLoading, setIsLoading] = useState(!isAuthRoute);
  const [shellError, setShellError] = useState<string | null>(null);

  const redirectTarget = useMemo(() => {
    if (!pathname || pathname === '/') {
      return '/dashboard';
    }
    return pathname;
  }, [pathname]);

  const loadUser = useCallback(async () => {
    if (isAuthRoute) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setShellError(null);
    try {
      const response = await fetch('/api/me', { cache: 'no-store' });

      if (response.status === 401) {
        router.replace(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to load current user');
      }

      const data = await response.json();
      setPreferences({ locale: data.user.locale, defaultCurrency: data.user.defaultCurrency });
      setUser(data.user);
    } catch (error) {
      console.error('Failed to load app shell user:', error);
      setShellError("Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthRoute, redirectTarget, router, setPreferences]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUser();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadUser]);

  if (isAuthRoute) {
    return (
      <div className="flex-1 min-h-dvh flex items-center justify-center">
        {children}
      </div>
    );
  }

  if (shellError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0a0a0c] p-6 text-neutral-100">
        <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-[#121214] p-6 text-center">
          <WifiOff className="mx-auto h-10 w-10 text-amber-400" aria-hidden="true" />
          <h1 className="mt-4 text-lg font-bold">{tr("Рабочее пространство недоступно")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-neutral-400">{tr(shellError)}</p>
          <button
            type="button"
            onClick={() => void loadUser()}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-500 px-5 text-sm font-bold text-black hover:bg-teal-400"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />{tr("Повторить")}</button>
        </div>
      </div>
    );
  }

  if (isLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0c] text-neutral-100">
        <div className="flex items-center gap-3 rounded-xl border border-neutral-800 bg-[#121214] px-5 py-4 text-sm text-neutral-400">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-700 border-t-teal-500" />{tr("Загружаем рабочее пространство...")}</div>
      </div>
    );
  }

  const displayName = user.name || user.username;

  return (
    <>
      <Sidebar user={user} />
      <div className="flex-1 flex min-h-screen flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pl-64 md:pb-0">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-neutral-900 bg-[#0c0c0e]/60 px-4 backdrop-blur-md md:px-8">
          <div className="flex items-center gap-2">
            <Image src="/autopulse.svg" width={28} height={28} alt="AutoPulse" className="md:hidden" unoptimized />
          <span className="text-sm font-bold tracking-tight text-neutral-400">{tr("Бортовой компьютер")}</span>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden items-center gap-3 rounded-full border border-neutral-800 bg-neutral-950/80 px-3 py-1.5 md:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 text-xs font-bold text-neutral-200">
                {getInitials(user)}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-neutral-100">{displayName}</div>
                <div className="truncate text-xs text-neutral-500">{user.username}</div>
              </div>
            </div>
            <div className="md:hidden">
              <UserCircle2 className="h-5 w-5 text-neutral-500" />
            </div>
          </div>
        </header>
        <main className="flex-grow p-4 md:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
      <BottomNav />
    </>
  );
}
