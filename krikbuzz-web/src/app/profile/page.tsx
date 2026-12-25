'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { Bell, CheckCircle2, KeyRound, LogOut, Shield, Trophy, User } from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PredictionRecord } from '@/lib/types';

export default function ProfilePage() {
  const router = useRouter();
  const { user, token, loading: authLoading, updateUser, logout } = useAuth();
  const [data, setData] = useState<{
    totalPoints: number;
    exactHits: number;
    totalPredictions: number;
    predictions: PredictionRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  // Profile name edit
  const [displayName, setDisplayName] = useState('');
  const [nameMsg, setNameMsg] = useState<string | null>(null);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (user) setDisplayName(user.name);
  }, [user]);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .getMyPredictions(token)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [token]);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    if (!token || displayName.trim().length < 2) return;
    setNameMsg(null);
    try {
      const res = await api.updateProfileName(displayName.trim(), token);
      updateUser(res.user);
      setNameMsg('Display name updated.');
    } catch (err) {
      setNameMsg(err instanceof ApiError ? err.message : 'Could not update name.');
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setPwMsg(null);
    try {
      await api.changePassword(currentPassword, newPassword, token);
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg({ kind: 'ok', text: 'Password changed successfully.' });
    } catch (err) {
      setPwMsg({ kind: 'err', text: err instanceof ApiError ? err.message : 'Password change failed.' });
    }
  }

  return (
    <div className="kb-app-bg min-h-screen flex flex-col pb-24 md:pb-10">
      <TopHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 space-y-5">
        {authLoading ? (
          <div className="kb-card h-44 animate-pulse" />
        ) : !user ? (
          <div className="kb-card p-8 text-center space-y-4">
            <User className="mx-auto h-10 w-10 text-[#2BC48A]" aria-hidden="true" />
            <h1 className="font-display text-2xl font-bold text-[#F8FAF7]">Your Profile</h1>
            <p className="text-sm text-[#A3BBB2]">
              Log in or create a fan account to track prediction points, manage settings, and join chat.
            </p>
            <div className="flex justify-center gap-3">
              <Link href="/auth" className="kb-btn-primary inline-flex items-center px-6 text-sm rounded-full">
                Login / Get Started
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="kb-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#087A50] font-display text-xl font-bold text-white">
                  {user.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-bold text-[#F8FAF7]">{user.name}</h1>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        user.role === 'admin'
                          ? 'bg-[#F47A35] text-white'
                          : 'bg-[#087A50]/30 text-[#2BC48A]'
                      }`}
                    >
                      {user.role}
                    </span>
                  </div>
                  <p className="text-sm text-[#A3BBB2]">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/notifications"
                  className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs"
                >
                  <Bell className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
                  Alerts
                </Link>
                {user.role === 'admin' && (
                  <Link
                    href="/admin/dashboard"
                    className="kb-btn-tangerine inline-flex items-center gap-1.5 px-4 text-xs"
                  >
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    Admin Centre
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push('/');
                  }}
                  className="kb-btn-secondary inline-flex items-center gap-1.5 px-4 text-xs text-[#F47A35]"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Log out
                </button>
              </div>
            </section>

            {/* Points summary */}
            <section className="grid grid-cols-3 gap-3">
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#A3BBB2]">Total Points</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#2BC48A]">
                  {data?.totalPoints ?? 0}
                </div>
              </div>
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#A3BBB2]">Exact Hits</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#F47A35]">
                  {data?.exactHits ?? 0}
                </div>
              </div>
              <div className="kb-card p-4 text-center">
                <div className="text-xs text-[#A3BBB2]">Picks Made</div>
                <div className="mt-1 tabular-score text-3xl font-bold text-[#F8FAF7]">
                  {data?.totalPredictions ?? 0}
                </div>
              </div>
            </section>

            {/* Account & Password Settings */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form onSubmit={(e) => void saveName(e)} className="kb-card p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-[#F8FAF7] flex items-center gap-2">
                  <User className="h-4 w-4 text-[#2BC48A]" aria-hidden="true" />
                  Account Info
                </h2>
                <input
                  type="text"
                  minLength={2}
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-sm text-[#F8FAF7]"
                  aria-label="Display name"
                />
                {nameMsg && (
                  <p className="text-xs text-[#2BC48A] flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {nameMsg}
                  </p>
                )}
                <button type="submit" className="kb-btn-primary px-4 text-xs min-h-[38px]">
                  Update Display Name
                </button>
              </form>

              <form onSubmit={(e) => void savePassword(e)} className="kb-card p-5 space-y-3">
                <h2 className="font-display text-base font-bold text-[#F8FAF7] flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
                  Password Management
                </h2>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-sm text-[#F8FAF7]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (8+ chars)"
                  className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#081A15] px-3 text-sm text-[#F8FAF7]"
                />
                {pwMsg && (
                  <p className={`text-xs ${pwMsg.kind === 'ok' ? 'text-[#2BC48A]' : 'text-[#F47A35]'}`}>
                    {pwMsg.text}
                  </p>
                )}
                <button type="submit" className="kb-btn-secondary px-4 text-xs min-h-[38px]">
                  Change Password
                </button>
              </form>
            </div>

            {/* Prediction History */}
            <section className="kb-card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-white/10 bg-[#123D30] px-4 py-3">
                <Trophy className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#F8FAF7]">
                  Prediction History
                </h2>
              </div>

              {loading ? (
                <div className="p-6 text-center text-sm text-[#A3BBB2]">Loading history...</div>
              ) : !data || data.predictions.length === 0 ? (
                <div className="p-6 text-center text-sm text-[#A3BBB2]">
                  You have not placed any predictions yet.{' '}
                  <Link href="/predictions" className="text-[#2BC48A] underline">
                    Predict the next over
                  </Link>
                  .
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[340px] text-left text-sm">
                    <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#A3BBB2]">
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
                            <div className="font-medium text-[#F8FAF7]">
                              {p.matchId} · Inn {p.innings} Over {p.over}
                            </div>
                            <div className="text-xs text-[#A3BBB2]">Cycle #{p.cycle}</div>
                          </td>
                          <td className="px-2 py-3 font-mono font-bold text-[#2BC48A]">{p.bucket}</td>
                          <td className="px-2 py-3 text-[#A3BBB2]">
                            {p.settled ? `${p.actualRuns} (${p.actualBucket})` : 'Pending'}
                          </td>
                          <td className="px-4 py-3 text-right tabular-score font-bold">
                            {p.settled ? (
                              <span
                                className={
                                  p.points === 10
                                    ? 'text-[#2BC48A]'
                                    : p.points === 3
                                      ? 'text-[#F47A35]'
                                      : 'text-[#A3BBB2]'
                                }
                              >
                                +{p.points}
                              </span>
                            ) : (
                              <span className="text-[#A3BBB2]">—</span>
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
