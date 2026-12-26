'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Bot,
  FileText,
  Globe,
  Info,
  LogOut,
  MessageSquare,
  Shield,
  Sparkles,
  Trophy,
  User
} from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { useAuth } from '@/lib/auth';

export default function MorePage() {
  const router = useRouter();
  const { user, logout } = useAuth();

  const items = [
    { href: '/predictions', label: 'Predictions', desc: 'Predict next-over runs & earn points', icon: Trophy },
    { href: '/leaderboard', label: 'Leaderboard', desc: 'Global & match fan rankings', icon: Sparkles },
    { href: '/match/demo?tab=ask', label: 'Ask the Match AI', desc: 'Voice & text grounded stats Q&A', icon: Bot },
    { href: '/match/demo?tab=chat', label: 'Live Fan Chat', desc: 'Match-specific moderated rooms', icon: MessageSquare },
    { href: '/matches', label: 'Real Feeds (Beta)', desc: 'Cached CricketData.org live matches', icon: Globe },
    { href: '/notifications', label: 'Notifications & Sound', desc: 'Wickets, test chime & announcements', icon: Bell },
    { href: '/profile', label: 'Profile & Settings', desc: 'Account, password & pick history', icon: User },
    { href: '/about', label: 'About Krikbuzz Live', desc: 'Mission & architecture', icon: Info },
    { href: '/terms', label: 'Terms & Privacy', desc: 'Policies & simulated data note', icon: FileText }
  ];

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 space-y-5">
        <h1 className="font-display text-3xl font-bold text-[#F8FAF7]">More</h1>

        <div className="space-y-2">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                className="kb-card p-4 flex items-center gap-3.5 hover:border-[#087A50] transition-colors"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#123D30] text-[#2BC48A]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-bold text-[#F8FAF7]">{item.label}</div>
                  <div className="text-xs text-[#A3BBB2]">{item.desc}</div>
                </div>
              </Link>
            );
          })}

          {user?.role === 'admin' && (
            <Link
              href="/admin/dashboard"
              className="kb-card border-[#F47A35]/40 p-4 flex items-center gap-3.5 hover:bg-[#123D30] transition-colors"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F47A35] text-white">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <div className="font-display text-sm font-bold text-[#F47A35]">Admin Control Centre</div>
                <div className="text-xs text-[#A3BBB2]">Matches, scoring, users &amp; simulator</div>
              </div>
            </Link>
          )}
        </div>

        {user ? (
          <button
            type="button"
            onClick={() => {
              logout();
              router.push('/');
            }}
            className="kb-btn-secondary w-full inline-flex items-center justify-center gap-2 text-sm text-[#F47A35]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Log out ({user.name})
          </button>
        ) : (
          <Link href="/auth" className="kb-btn-primary w-full inline-flex items-center justify-center text-sm rounded-full">
            Sign in / Create Account
          </Link>
        )}
      </main>
    </div>
    </AuthGate>
  );
}
