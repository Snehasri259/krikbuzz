'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Shield, LogIn, User } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export function TopHeader() {
  const pathname = usePathname();
  const { user } = useAuth();

  const links = [
    { href: '/', label: 'Home' },
    { href: '/matches', label: 'Matches' },
    { href: '/match/demo', label: 'Live Demo' },
    { href: '/profile', label: 'Profile' }
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080d19]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="Krikbuzz Live home">
          <img
            src="/krikbuzz-logo.svg"
            alt="Krikbuzz Live"
            className="h-9 w-auto sm:h-10"
          />
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {links.map((link) => {
            const active =
              link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors min-h-[40px] flex items-center ${
                  active
                    ? 'bg-[#2878FF]/20 text-[#B7F34A]'
                    : 'text-[#8995A8] hover:text-[#F5F7FB] hover:bg-white/5'
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          {user?.role === 'admin' && (
            <Link
              href="/admin"
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors min-h-[40px] flex items-center gap-1.5 ${
                pathname.startsWith('/admin')
                  ? 'bg-[#B7F34A]/20 text-[#B7F34A]'
                  : 'text-[#FFBE55] hover:bg-white/5'
              }`}
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#8995A8]">
            Simulated
          </span>
          {user ? (
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111B2D] px-3 py-2 text-sm font-medium text-[#F5F7FB] hover:border-[#2878FF]/60 min-h-[44px]"
            >
              <User className="h-4 w-4 text-[#B7F34A]" aria-hidden="true" />
              <span className="hidden sm:inline max-w-[110px] truncate">{user.name}</span>
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/signup"
                className="hidden sm:inline-flex kb-btn-secondary items-center px-3.5 text-sm"
              >
                Sign up
              </Link>
              <Link
                href="/login"
                className="kb-btn-primary inline-flex items-center gap-1.5 px-4 text-sm"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign in</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
