'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Shield, User } from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';

export default function AuthSelectionPage() {
  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-12 sm:py-16 flex flex-col justify-center space-y-10">
        <div className="text-center max-w-xl mx-auto space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8EFEA] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#087A50]">
            Krikbuzz Live Access
          </span>
          <h1 className="font-display text-3xl sm:text-5xl font-bold text-[#123D30]">
            Welcome to Krikbuzz.
          </h1>
          <p className="text-sm sm:text-base text-[#202923]/75">
            Choose how you want to experience the game.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Option A — FAN */}
          <article className="kb-light-card p-7 sm:p-8 flex flex-col justify-between gap-6 border-2 border-[#087A50]/20 hover:border-[#087A50] transition-colors">
            <div className="space-y-4">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#087A50] text-white">
                <User className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#087A50]">
                  Option A · Fan Experience
                </span>
                <h2 className="font-display text-2xl font-bold text-[#123D30]">Fan</h2>
                <p className="text-sm text-[#202923]/75 leading-relaxed">
                  Follow every delivery, compete with cricket fans and experience the game together.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#202923]/80">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#087A50] shrink-0" aria-hidden="true" />
                  Live match centre, scorecards &amp; ball-by-ball commentary
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#087A50] shrink-0" aria-hidden="true" />
                  Over predictions, global leaderboards &amp; Ask the Match AI
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#087A50] shrink-0" aria-hidden="true" />
                  Moderated match chat &amp; wicket alerts
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-2.5">
              <Link
                href="/login/fan"
                className="kb-btn-primary inline-flex items-center justify-center gap-2 text-sm rounded-full"
              >
                Continue as Fan
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/signup/fan"
                className="kb-btn-outline-dark inline-flex items-center justify-center gap-2 text-sm rounded-full"
              >
                New here? Create Fan Account
              </Link>
            </div>
          </article>

          {/* Option B — ADMIN */}
          <article className="rounded-2xl bg-[#123D30] text-[#F8FAF7] border-2 border-[#087A50]/40 p-7 sm:p-8 flex flex-col justify-between gap-6 shadow-xl shadow-[#081A15]/15">
            <div className="space-y-4">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F47A35] text-white">
                <Shield className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#F47A35]">
                  Option B · Authorized Control Centre
                </span>
                <h2 className="font-display text-2xl font-bold text-[#F8FAF7]">Admin</h2>
                <p className="text-sm text-[#A3BBB2] leading-relaxed">
                  Manage matches, update scores and control the Krikbuzz cricket experience.
                </p>
              </div>
              <ul className="space-y-2 text-xs text-[#F8FAF7]/85">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#F47A35] shrink-0" aria-hidden="true" />
                  Create, edit &amp; schedule matches and manual scores
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#F47A35] shrink-0" aria-hidden="true" />
                  Control live match simulator &amp; publish announcements
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#F47A35] shrink-0" aria-hidden="true" />
                  Moderate chat, manage users &amp; view analytics
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <Link
                href="/login/admin"
                className="kb-btn-tangerine inline-flex w-full items-center justify-center gap-2 text-sm rounded-full"
              >
                Continue as Admin
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <p className="text-center text-[11px] text-[#A3BBB2]">
                Server-verified authorized accounts only. Public admin signup is disabled.
              </p>
            </div>
          </article>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
