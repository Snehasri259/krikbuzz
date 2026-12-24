'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Radio, Sparkles, Trophy, User } from 'lucide-react';

export function BottomNav() {
  const pathname = usePathname();

  const items = [
    { href: '/', label: 'Home', icon: Home, match: (p: string) => p === '/' },
    {
      href: '/matches',
      label: 'Matches',
      icon: Radio,
      match: (p: string) => p.startsWith('/matches')
    },
    {
      href: '/match/demo?tab=predict',
      label: 'Predict',
      icon: Sparkles,
      match: (p: string) => p === '/match/demo'
    },
    {
      href: '/match/demo?tab=leaderboard',
      label: 'Rankings',
      icon: Trophy,
      match: () => false
    },
    {
      href: '/profile',
      label: 'Profile',
      icon: User,
      match: (p: string) => p.startsWith('/profile') || p.startsWith('/login') || p.startsWith('/signup')
    }
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-white/10 bg-[#080d19]/95 backdrop-blur-lg"
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] text-[11px] font-medium transition-colors ${
                active ? 'text-[#B7F34A]' : 'text-[#8995A8] hover:text-[#F5F7FB]'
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
