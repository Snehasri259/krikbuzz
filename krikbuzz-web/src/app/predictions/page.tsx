'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Sparkles, Trophy } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { TopHeader } from '@/components/TopHeader';
import { PredictPanel } from '@/components/PredictPanel';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { MatchSnapshot, PredictionRecord } from '@/lib/types';

export default function PredictionsPage() {
  const { user, token } = useAuth();
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [myPreds, setMyPreds] = useState<PredictionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const snap = await api.getSnapshot('demo', token);
      setSnapshot(snap);
      if (token) {
        const mine = await api.getMyPredictions(token);
        setMyPreds(mine.predictions);
      } else {
        setMyPreds([]);
      }
    } catch {
      // Keep existing state
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [load]);

  const totalPoints = myPreds.reduce((sum, p) => sum + (p.points ?? 0), 0);
  const exactHits = myPreds.filter((p) => p.exactHit).length;

  return (
    <AuthGate>
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F47A35]">
              Next-Over Challenges
            </p>
            <h1 className="font-display text-3xl font-bold text-[#F8FAF7] flex items-center gap-2">
              <Sparkles className="h-7 w-7 text-[#F47A35]" aria-hidden="true" />
              Predictions
            </h1>
            <p className="text-sm text-[#A3BBB2]">
              Pick the run bucket before the next over starts. Exact = 10 pts · Adjacent = 3 pts.
            </p>
          </div>
          <Link
            href="/leaderboard"
            className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs"
          >
            <Trophy className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
            View Leaderboard
          </Link>
        </div>

        {user && (
          <div className="grid grid-cols-3 gap-3">
            <div className="kb-card p-4 text-center">
              <div className="text-xs text-[#A3BBB2]">Points</div>
              <div className="mt-1 tabular-score text-2xl font-bold text-[#2BC48A]">{totalPoints}</div>
            </div>
            <div className="kb-card p-4 text-center">
              <div className="text-xs text-[#A3BBB2]">Exact Hits</div>
              <div className="mt-1 tabular-score text-2xl font-bold text-[#F47A35]">{exactHits}</div>
            </div>
            <div className="kb-card p-4 text-center">
              <div className="text-xs text-[#A3BBB2]">Picks Made</div>
              <div className="mt-1 tabular-score text-2xl font-bold text-[#F8FAF7]">{myPreds.length}</div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="kb-card h-64 animate-pulse" />
        ) : snapshot ? (
          <PredictPanel
            matchId="demo"
            windowInfo={snapshot.predictionWindow}
            myPredictions={myPreds}
            onPredictionCreated={(p) => setMyPreds((prev) => [p, ...prev])}
          />
        ) : (
          <div className="kb-card p-6 text-center text-sm text-[#A3BBB2]">
            Could not load live prediction window. Make sure the API server is running.
          </div>
        )}
      </main>
    </div>
    </AuthGate>
  );
}
