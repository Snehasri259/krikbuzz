'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bot, CalendarDays, Home, Menu, MessageSquare } from 'lucide-react';
import { useAuth } from '@/lib/auth';

const HIDDEN_PREFIXES = ['/auth', '/login', '/signup', '/admin', '/about', '/contact', '/privacy', '/terms'];

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  // Hide bottom app nav when signed out, or on landing/auth/info/admin screens
  if (!user || pathname === '/' || HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) {
    return null;
  }

  const homeHref = user.role === 'admin' ? '/admin/dashboard' : '/fan/dashboard';

  const leftItems = [
    { href: homeHref, label: 'Home', icon: Home, match: (p: string) => p.startsWith('/fan/dashboard') },
    {
      href: '/matches',
      label: 'Matches',
      icon: CalendarDays,
      match: (p: string) => p.startsWith('/matches')
    }
  ];

  const rightItems = [
    {
      href: '/match/demo?tab=chat',
      label: 'Chat',
      icon: MessageSquare,
      match: () => false
    },
    {
      href: '/more',
      label: 'More',
      icon: Menu,
      match: (p: string) =>
        p.startsWith('/more') ||
        p.startsWith('/profile') ||
        p.startsWith('/notifications') ||
        p.startsWith('/predictions') ||
        p.startsWith('/leaderboard')
    }
  ];

  return (
    <>
      <div
        aria-hidden="true"
        className="lg:hidden pointer-events-none fixed bottom-0 left-0 right-0 z-40 h-24 bg-gradient-to-t from-[#081A15] via-[#081A15]/85 to-transparent"
      />
      <nav
        aria-label="Mobile fan navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-[#081A15]/95 backdrop-blur-lg pb-[env(safe-area-inset-bottom)]"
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

        {/* Elevated Center Tangerine Action Button — Ask AI */}
        <Link
          href="/match/demo?tab=ask"
          aria-label="Ask AI"
          className="flex flex-col items-center justify-center pb-1.5 -mt-4"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F47A35] text-white ring-4 ring-[#081A15] shadow-lg transition-transform active:scale-95">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="mt-0.5 text-[10px] font-semibold text-[#F47A35]">Ask AI</span>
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
    </>
  );
}
