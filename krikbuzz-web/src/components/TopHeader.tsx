'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, LogIn, Search, Shield, User } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export function TopHeader() {
  const pathname = usePathname();
  const { user } = useAuth();

  const links = [
    { href: user ? '/fan/dashboard' : '/', label: 'Home' },
    { href: '/matches', label: 'Matches' },
    { href: '/predictions', label: 'Predictions' },
    { href: '/leaderboard', label: 'Leaderboard' },
    { href: '/match/demo?tab=chat', label: 'Fan Chat' },
    { href: '/match/demo?tab=ask', label: 'Ask AI' }
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#081A15]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <Link href={user ? '/fan/dashboard' : '/'} className="flex items-center gap-2 shrink-0" aria-label="Krikbuzz Live">
          <img
            src="/krikbuzz-logo.svg"
            alt="Krikbuzz Live"
            className="h-8 w-auto sm:h-9"
          />
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="App navigation">
          {links.map((link) => {
            const baseHref = link.href.split('?')[0];
            const active =
              link.href === '/'
                ? pathname === '/'
                : link.href.includes('?tab=')
                  ? false
                  : pathname.startsWith(baseHref);
            return (
              <Link
                key={link.label}
                href={link.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors min-h-[40px] flex items-center whitespace-nowrap ${
                  active
                    ? 'bg-[#087A50]/25 text-[#F8FAF7] border border-[#087A50]/50'
                    : 'text-[#A3BBB2] hover:text-[#F8FAF7] hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {user?.role === 'admin' && (
            <Link
              href="/admin/dashboard"
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors min-h-[40px] flex items-center gap-1.5 ${
                pathname.startsWith('/admin')
                  ? 'bg-[#F47A35]/20 text-[#F47A35] border border-[#F47A35]/40'
                  : 'text-[#F47A35] hover:bg-white/5'
              }`}
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Link
            href="/matches"
            aria-label="Search matches"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#F8FAF7]/85 hover:bg-white/10 transition-colors"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </Link>
          <Link
            href="/notifications"
            aria-label="Match notifications"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#F8FAF7]/85 hover:bg-white/10 transition-colors"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#F47A35]" />
          </Link>

          {user ? (
            <Link
              href="/profile"
              className="hidden sm:flex items-center gap-2 rounded-xl border border-white/10 bg-[#123D30] px-3 py-2 text-sm font-medium text-[#F8FAF7] hover:border-[#087A50] min-h-[40px]"
            >
              <User className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
              <span className="max-w-[110px] truncate">{user.name}</span>
            </Link>
          ) : (
            <Link
              href="/auth"
              className="kb-btn-primary hidden sm:inline-flex items-center gap-1.5 px-4 min-h-[40px] text-sm"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Login</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
