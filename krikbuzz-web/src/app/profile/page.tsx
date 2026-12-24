'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogOut, Shield, Trophy, User } from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PredictionRecord } from '@/lib/types';

export default function ProfilePage() {
  const router = useRouter();
  const { user, token, loading: authLoading, logout } = useAuth();
  const [data, setData] = useState<{
    totalPoints: number;
    exactHits: number;
    totalPredictions: number;
    predictions: PredictionRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .getMyPredictions(token)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 space-y-5">
        {authLoading ? (
          <div className="kb-card h-44 animate-pulse" />
        ) : !user ? (
          <div className="kb-card p-8 text-center space-y-4">
            <User className="mx-auto h-10 w-10 text-[#6BA6FF]" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold text-[#F5F7FB]">Your Profile</h1>
            <p className="text-sm text-[#8995A8]">
              Log in or create an account to track your prediction points and history.
            </p>
            <div className="flex justify-center gap-3">
              <Link href="/login" className="kb-btn-primary inline-flex items-center px-6 text-sm">
                Log in
              </Link>
              <Link href="/signup" className="kb-btn-secondary inline-flex items-center px-6 text-sm">
                Sign up
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="kb-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-[#F5F7FB]">{user.name}</h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      user.role === 'admin'
                        ? 'bg-[#B7F34A]/20 text-[#B7F34A]'
                        : 'bg-[#2878FF]/20 text-[#6BA6FF]'
                    }`}
                  >
                    {user.role}
                  </span>
                </div>
                <p className="text-sm text-[#8995A8]">{user.email}</p>
              </div>

              <div className="flex items-center gap-2">
                {user.role === 'admin' && (
                  <Link
                    href="/admin"
                    className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-sm text-[#FFBE55]"
                  >
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Admin Panel
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push('/');
                  }}
                  className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-sm text-[#FF5263]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Log out
                </button>
              </div>
            </section>

            {/* Points summary */}
            <section className="grid grid-cols-3 gap-3">
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#8995A8]">Total Points</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#3DDC84]">
                  {data?.totalPoints ?? 0}
                </div>
              </div>
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#8995A8]">Exact Hits</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#6BA6FF]">
                  {data?.exactHits ?? 0}
                </div>
              </div>
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#8995A8]">Picks Made</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#F5F7FB]">
                  {data?.totalPredictions ?? 0}
                </div>
              </div>
            </section>

            {/* Prediction History */}
            <section className="kb-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-white/10 bg-[#16233a] px-4 py-3">
                <Trophy className="h-4 w-4 text-[#FFBE55]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#F5F7FB]">
                  Prediction History
                </h2>
              </div>

              {loading ? (
                <div className="p-6 text-center text-sm text-[#8995A8]">Loading history...</div>
              ) : !data || data.predictions.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#8995A8]">
                  You have not placed any predictions yet.{' '}
                  <Link href="/match/demo?tab=predict" className="text-[#6BA6FF] underline">
                    Predict the next over
                  </Link>
                  .
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[340px] text-left text-sm">
                    <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#8995A8]">
                      <tr>
                        <th className="px-4 py-2.5">Match / Over</th>
                        <th className="px-2 py-2.5">Pick</th>
                        <th className="px-2 py-2.5">Actual</th>
                        <th className="px-4 py-2.5 text-right">Points</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {data.predictions.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#F5F7FB]">
                              {p.matchId} · Inn {p.innings} Over {p.over}
                            </div>
                            <div className="text-xs text-[#8995A8]">Cycle #{p.cycle}</div>
                          </td>
                          <td className="px-2 py-3 font-mono font-bold text-[#6BA6FF]">
                            {p.bucket}
                          </td>
                          <td className="px-2 py-3 text-[#8995A8]">
                            {p.settled ? `${p.actualRuns} (${p.actualBucket})` : 'Pending'}
                          </td>
                          <td className="px-4 py-3 text-right tabular-score font-bold">
                            {p.settled ? (
                              <span
                                className={
                                  p.points === 10
                                    ? 'text-[#3DDC84]'
                                    : p.points === 3
                                      ? 'text-[#FFBE55]'
                                      : 'text-[#8995A8]'
                                }
                              >
                                +{p.points}
                              </span>
                            ) : (
                              <span className="text-[#8995A8]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
