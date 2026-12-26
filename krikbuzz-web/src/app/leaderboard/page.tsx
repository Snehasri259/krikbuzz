'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sparkles, Trophy } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { LeaderboardPanel } from '@/components/LeaderboardPanel';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LeaderboardEntry } from '@/lib/types';

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState<'global' | 'demo'>('global');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const req = scope === 'global' ? api.getGlobalLeaderboard() : api.getLeaderboard('demo');
    req
      .then((res) => {
        if (active) setEntries(res.leaderboard);
      })
      .catch(() => {
        if (active) setEntries([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope]);

  const myRow = user ? entries.find((e) => e.userId === user.id) : undefined;

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F47A35]">
              Rankings
            </p>
            <h1 className="font-display text-3xl font-bold text-[#F8FAF7] flex items-center gap-2">
              <Trophy className="h-7 w-7 text-[#F47A35]" aria-hidden="true" />
              Fan Leaderboard
            </h1>
          </div>
          <Link
            href="/predictions"
            className="kb-btn-tangerine inline-flex items-center gap-1.5 px-4 text-xs rounded-full min-h-[40px]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Make a Prediction
          </Link>
        </div>

        <div className="inline-flex gap-1.5 rounded-full bg-[#123D30] p-1 border border-white/10">
          {(['global', 'demo'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setScope(s)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                scope === s ? 'bg-[#087A50] text-[#F8FAF7]' : 'text-[#A3BBB2] hover:text-[#F8FAF7]'
              }`}
            >
              {s === 'global' ? 'Global Rankings' : 'Demo Match'}
            </button>
          ))}
        </div>

        {myRow && (
          <div className="kb-card border-[#F47A35]/40 bg-[#123D30] p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#F47A35]">
                Your Current Position
              </div>
              <div className="font-display text-xl font-bold text-[#F8FAF7]">
                Rank #{myRow.rank} · {myRow.name}
              </div>
            </div>
            <div className="text-right">
              <div className="tabular-score text-2xl font-bold text-[#2BC48A]">{myRow.points} pts</div>
              <div className="text-xs text-[#A3BBB2]">{myRow.exactHits} exact hits</div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="kb-card h-56 animate-pulse" />
        ) : (
          <LeaderboardPanel entries={entries} currentUserId={user?.id} />
        )}
      </main>
    </div>
    </AuthGate>
  );
}
