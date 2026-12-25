'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, Home, Menu, Sparkles, Trophy } from 'lucide-react';
import { useAuth } from '@/lib/auth';

const HIDDEN_PREFIXES = ['/auth', '/login', '/signup', '/admin', '/about', '/contact', '/privacy', '/terms'];

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  // Hide bottom app nav on landing page, auth flows, info pages, and admin control centre
  if (pathname === '/' || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  const homeHref = user?.role === 'fan' ? '/fan/dashboard' : user?.role === 'admin' ? '/admin/dashboard' : '/matches';

  const leftItems = [
    { href: homeHref, label: 'Home', icon: Home, match: (p: string) => p.startsWith('/fan/dashboard') },
    {
      href: '/matches',
      label: 'Matches',
      icon: CalendarDays,
      match: (p: string) => p.startsWith('/matches') || p.startsWith('/match/')
    }
  ];

  const rightItems = [
    {
      href: '/leaderboard',
      label: 'Leaderboard',
      icon: Trophy,
      match: (p: string) => p.startsWith('/leaderboard')
    },
    {
      href: '/more',
      label: 'More',
      icon: Menu,
      match: (p: string) => p.startsWith('/more') || p.startsWith('/profile') || p.startsWith('/notifications')
    }
  ];

  const predictActive = pathname.startsWith('/predictions');

  return (
    <nav
      aria-label="Mobile fan navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-[#081A15]/95 backdrop-blur-lg"
    >
      <div className="grid grid-cols-5 items-end pb-1">
        {leftItems.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[10px] font-semibold transition-colors ${
                active ? 'text-[#2BC48A]' : 'text-[#A3BBB2] hover:text-[#F8FAF7]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {/* Elevated Center Tangerine Action Button — Predictions */}
        <Link
          href="/predictions"
          aria-label="Predictions"
          className="flex flex-col items-center justify-center pb-1.5 -mt-4"
        >
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-full shadow-lg transition-transform active:scale-95 ${
              predictActive
                ? 'bg-[#087A50] ring-2 ring-[#F47A35] text-white'
                : 'bg-[#F47A35] text-white ring-4 ring-[#081A15]'
            }`}
          >
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className={`mt-0.5 text-[10px] font-semibold ${predictActive ? 'text-[#F47A35]' : 'text-[#A3BBB2]'}`}>
            Predict
          </span>
        </Link>

        {rightItems.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[10px] font-semibold transition-colors ${
                active ? 'text-[#2BC48A]' : 'text-[#A3BBB2] hover:text-[#F8FAF7]'
              }`}
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
