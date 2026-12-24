'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Play, Shield, SkipForward, Square, RefreshCw } from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { SimulatorStatus } from '@/lib/types';

export default function AdminPage() {
  const { user, token, loading: authLoading } = useAuth();
  const [status, setStatus] = useState<SimulatorStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      const res = await api.getSimulatorStatus('demo', token);
      setStatus(res.simulator);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not fetch simulator status.');
    }
  }, [token, user?.role]);

  useEffect(() => {
    void loadStatus();
    if (!token || user?.role !== 'admin') return;
    const t = setInterval(() => void loadStatus(), 3000);
    return () => clearInterval(t);
  }, [loadStatus, token, user?.role]);

  async function sendAction(action: 'start' | 'stop' | 'step') {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.controlSimulator('demo', action, token);
      setStatus(res.simulator);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Simulator command failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 font-display text-3xl font-bold text-[#F5F7FB]">
            <Shield className="h-7 w-7 text-[#FFBE55]" aria-hidden="true" />
            Admin Control
          </h1>
          <Link href="/match/demo" className="text-sm font-semibold text-[#6BA6FF] hover:underline">
            Open Live Match
          </Link>
        </div>

        {authLoading ? (
          <div className="kb-card h-48 animate-pulse" />
        ) : !user || user.role !== 'admin' ? (
          <div className="kb-card p-8 text-center space-y-3">
            <AlertCircle className="mx-auto h-10 w-10 text-[#FF5263]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-[#F5F7FB]">Admin Access Required</h2>
            <p className="text-sm text-[#8995A8]">
              This console is protected on the server (HTTP 403 for fan accounts). Sign in with an admin account to control the simulator.
            </p>
            <Link href="/login" className="kb-btn-primary inline-flex items-center px-6 text-sm">
              Log in
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" className="rounded-xl border border-[#FF5263]/40 bg-[#FF5263]/10 px-4 py-3 text-sm text-[#FF5263]">
                {error}
              </div>
            )}

            <section className="kb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F5F7FB]">
                    Demo Match Simulator
                  </h2>
                  <p className="text-xs text-[#8995A8]">
                    Single-runner T20 loop · 1 ball every 2.8s · seq never resets
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold uppercase ${
                    status?.running
                      ? 'border-[#B7F34A]/40 bg-[#B7F34A]/15 text-[#B7F34A]'
                      : 'border-[#FFB020]/40 bg-[#FFB020]/15 text-[#FFB020]'
                  }`}
                >
                  {status?.running ? 'Running' : 'Stopped'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || status?.running}
                  onClick={() => void sendAction('start')}
                  className="kb-btn-primary inline-flex items-center gap-2 px-5 text-sm disabled:opacity-50"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Start Simulator
                </button>
                <button
                  type="button"
                  disabled={busy || !status?.running}
                  onClick={() => void sendAction('stop')}
                  className="kb-btn-secondary inline-flex items-center gap-2 px-5 text-sm text-[#FF5263] disabled:opacity-50"
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  Stop Simulator
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendAction('step')}
                  className="kb-btn-secondary inline-flex items-center gap-2 px-5 text-sm disabled:opacity-50"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                  Bowl 1 Ball
                </button>
                <button
                  type="button"
                  onClick={() => void loadStatus()}
                  className="kb-btn-secondary inline-flex items-center gap-2 px-4 text-sm"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  Refresh
                </button>
              </div>
            </section>

            {status && (
              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="kb-card p-4">
                  <div className="text-xs text-[#8995A8]">Last Seq</div>
                  <div className="mt-1 tabular-score text-2xl font-bold text-[#F5F7FB]">
                    #{status.lastSeq}
                  </div>
                </div>
                <div className="kb-card p-4">
                  <div className="text-xs text-[#8995A8]">Connected Clients</div>
                  <div className="mt-1 tabular-score text-2xl font-bold text-[#B7F34A]">
                    {status.connectedClients}
                  </div>
                </div>
                <div className="kb-card p-4">
                  <div className="text-xs text-[#8995A8]">Cycle / Inn / Over</div>
                  <div className="mt-1 tabular-score text-2xl font-bold text-[#6BA6FF]">
                    C{status.cycle} · I{status.innings}.{status.over}
                  </div>
                </div>
                <div className="kb-card p-4">
                  <div className="text-xs text-[#8995A8]">Planned Queue</div>
                  <div className="mt-1 tabular-score text-2xl font-bold text-[#F5F7FB]">
                    {status.plannedBufferSize} balls
                  </div>
                </div>

                <div className="kb-card p-4 col-span-2">
                  <div className="text-xs text-[#8995A8]">Last Heartbeat</div>
                  <div className="mt-1 font-mono text-sm text-[#F5F7FB]">
                    {status.heartbeatAt ? new Date(status.heartbeatAt).toLocaleString() : '—'}
                  </div>
                </div>

                <div className="kb-card p-4 col-span-2">
                  <div className="text-xs text-[#8995A8]">AI Commentary Providers</div>
                  <div className="mt-1 text-sm text-[#F5F7FB] space-y-0.5">
                    <div>
                      Gemini ({status.ai.geminiModel}):{' '}
                      <strong className={status.ai.geminiConfigured ? 'text-[#3DDC84]' : 'text-[#8995A8]'}>
                        {status.ai.geminiConfigured ? 'Configured' : 'Template fallback'}
                      </strong>
                    </div>
                    <div>
                      Groq ({status.ai.groqModel}):{' '}
                      <strong className={status.ai.groqConfigured ? 'text-[#3DDC84]' : 'text-[#8995A8]'}>
                        {status.ai.groqConfigured ? 'Ready' : 'Not set'}
                      </strong>
                    </div>
                    <div className="text-xs text-[#8995A8]">
                      Daily quota: {status.ai.callsToday}/{status.ai.dailyQuota} used ({status.ai.remainingToday} remaining)
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
