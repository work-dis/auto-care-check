'use client';

import { usePreferences } from '@/components/LocaleProvider';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { BarChart3, Car, LayoutDashboard, Settings, Bell, ClipboardList, Eye, FileClock, Fuel } from 'lucide-react';

interface SidebarUser {
  username: string;
  name: string | null;
}

interface SidebarProps {
  user: SidebarUser;
}

function getInitials(user: SidebarUser) {
  const source = (user.name || user.username).trim();
  const [first = '', second = ''] = source.split(/\s+/);
  return `${first[0] || ''}${second[0] || ''}`.toUpperCase() || source.slice(0, 2).toUpperCase();
}

export default function Sidebar({ user }: SidebarProps) {
  const { t: tr } = usePreferences();
  const pathname = usePathname();

  const links = [
    { href: '/dashboard', label: tr("Приборная панель"), icon: LayoutDashboard },
    { href: '/vehicles', label: tr("Мои автомобили"), icon: Car },
    { href: '/maintenance', label: tr("Планы ТО"), icon: ClipboardList },
    { href: '/observations', label: tr("Наблюдения"), icon: Eye },
    { href: '/history', label: tr("История ТО"), icon: FileClock },
    { href: '/ownership', label: tr("Эксплуатация"), icon: Fuel },
    { href: '/analytics', label: tr("Аналитика"), icon: BarChart3 },
    { href: '/notifications', label: tr("Уведомления"), icon: Bell },
    { href: '/settings', label: tr("Настройки"), icon: Settings },
  ];

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-neutral-800 bg-[#121214] text-neutral-200 md:flex">
      {/* Logo Area */}
      <div className="flex h-16 items-center px-6 border-b border-neutral-900">
        <Link href="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight text-white">
          <Image src="/autopulse.svg" width={32} height={32} alt="" unoptimized />
          <span className="text-lg">AutoPulse</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 px-4 py-6">
        {links.map((link) => {
          const Icon = link.icon;
          const isActive = pathname === link.href || pathname.startsWith(link.href + '/');

          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-teal-500/10 text-teal-400 border-l-2 border-teal-500 pl-2.5'
                  : 'text-neutral-400 hover:bg-neutral-800/50 hover:text-neutral-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              {link.label}
            </Link>
          );
        })}
      </nav>

      {/* Footer / User Profile Area */}
      <div className="border-t border-neutral-900 p-4 bg-[#0e0e10]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-800 text-sm font-bold text-neutral-300">
            {getInitials(user)}
          </div>
          <div className="overflow-hidden">
            <p className="truncate text-sm font-semibold text-white">{user.name || user.username}</p>
            <p className="truncate text-xs text-neutral-500">{user.username}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
