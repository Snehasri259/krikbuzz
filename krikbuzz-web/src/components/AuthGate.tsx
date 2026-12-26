'use client';

import Link from 'next/link';
import { ArrowLeft, LogIn, Shield, UserPlus } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="kb-app-bg min-h-screen flex items-center justify-center px-4">
        <div className="text-sm font-medium text-[#A3BBB2] animate-pulse">
          Loading Krikbuzz Live...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="kb-light-bg min-h-screen flex flex-col">
        <header className="border-b border-[#123D30]/10 bg-[#F8FAF7]/95">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" aria-label="Krikbuzz Live home">
              <img src="/krikbuzz-logo-light.svg" alt="Krikbuzz Live" className="h-9 w-auto" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#123D30] hover:text-[#087A50]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="kb-light-card w-full max-w-md p-7 sm:p-8 text-center space-y-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EFEA] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#087A50]">
              Members Only App View
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#123D30]">
                Sign in to Enter Krikbuzz Live
              </h1>
              <p className="text-sm text-[#202923]/75 leading-relaxed">
                Log in as a Fan, create a new account, or sign in as an Admin to access live
                ball-by-ball feeds, full scorecards, predictions, leaderboards, and chat.
              </p>
            </div>

            <div className="flex flex-col gap-2.5">
              <Link
                href="/login/fan"
                className="kb-btn-primary inline-flex items-center justify-center gap-2 text-sm rounded-full"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Fan Sign In
              </Link>
              <Link
                href="/signup/fan"
                className="kb-btn-outline-dark inline-flex items-center justify-center gap-2 text-sm rounded-full"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create New Fan Account
              </Link>
              <Link
                href="/login/admin"
                className="kb-btn-tangerine inline-flex items-center justify-center gap-2 text-sm rounded-full"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Login as Admin
              </Link>
            </div>

            <p className="text-xs text-[#202923]/60">
              Want to preview first?{' '}
              <Link href="/#matches" className="font-semibold text-[#087A50] hover:underline">
                Explore landing page sections
              </Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return <>{children}</>;
}
