'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Menu, Shield, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/matches', label: 'Matches' },
  { href: '/#features', label: 'Features' },
  { href: '/predictions', label: 'Predictions' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/about', label: 'About' }
];

export function PublicNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#123D30]/10 bg-[#F8FAF7]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center shrink-0" aria-label="Krikbuzz Live home">
          <img
            src="/krikbuzz-logo-light.svg"
            alt="Krikbuzz Live"
            className="h-9 w-auto sm:h-10"
          />
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => {
            const active = link.href === '/' ? pathname === '/' : pathname === link.href;
            return (
              <Link
                key={link.label}
                href={link.href}
                className={`relative px-3.5 py-2 text-sm font-medium transition-colors rounded-lg ${
                  active
                    ? 'text-[#087A50] font-semibold'
                    : 'text-[#202923]/80 hover:text-[#087A50] hover:bg-[#E8EFEA]/70'
                }`}
              >
                {link.label}
                {active && (
                  <span className="absolute bottom-0.5 left-3.5 right-3.5 h-0.5 rounded-full bg-[#087A50]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              {user.role === 'admin' && (
                <Link
                  href="/admin/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#F47A35]/40 bg-[#F47A35]/10 px-3.5 min-h-[40px] text-sm font-semibold text-[#C85A17] hover:bg-[#F47A35]/20 transition-colors"
                >
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  Admin
                </Link>
              )}
              <Link
                href={user.role === 'admin' ? '/admin/dashboard' : '/fan/dashboard'}
                className="kb-btn-primary inline-flex items-center gap-1.5 px-5 min-h-[40px] text-sm rounded-full"
              >
                Open App
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/auth"
                className="px-4 py-2 text-sm font-semibold text-[#123D30] hover:text-[#087A50] transition-colors"
              >
                Log In
              </Link>
              <Link
                href="/auth"
                className="kb-btn-primary inline-flex items-center gap-1.5 px-5 min-h-[40px] text-sm rounded-full"
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#123D30]/15 text-[#123D30] hover:bg-[#E8EFEA]"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-[#123D30]/10 bg-[#F8FAF7] px-4 py-4 space-y-3">
          <nav className="grid grid-cols-2 gap-1.5" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8EFEA]"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-2 pt-2 border-t border-[#123D30]/10">
            {user ? (
              <Link
                href={user.role === 'admin' ? '/admin/dashboard' : '/fan/dashboard'}
                onClick={() => setOpen(false)}
                className="kb-btn-primary flex items-center justify-center gap-2 text-sm rounded-full"
              >
                Open App
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/auth"
                  onClick={() => setOpen(false)}
                  className="kb-btn-outline-dark flex items-center justify-center text-sm rounded-full"
                >
                  Log In
                </Link>
                <Link
                  href="/auth"
                  onClick={() => setOpen(false)}
                  className="kb-btn-primary flex items-center justify-center gap-2 text-sm rounded-full"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
