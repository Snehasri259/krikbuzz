'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Sparkles } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PredictionBucket, PredictionRecord, PredictionWindow } from '@/lib/types';

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0–5 runs', desc: 'Tight over / wicket' },
  { value: '6-10', label: '6–10 runs', desc: 'Steady rotation' },
  { value: '11+', label: '11+ runs', desc: 'Big boundary over' }
];

export function PredictPanel({
  matchId,
  windowInfo,
  myPredictions,
  onPredictionCreated
}: {
  matchId: string;
  windowInfo: PredictionWindow;
  myPredictions: PredictionRecord[];
  onPredictionCreated: (pred: PredictionRecord) => void;
}) {
  const { user, token } = useAuth();
  const [selected, setSelected] = useState<PredictionBucket>(windowInfo.aiSuggestion.bucket);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const alreadyPicked = myPredictions.find(
    (p) =>
      p.cycle === windowInfo.cycle &&
      p.innings === windowInfo.innings &&
      p.over === windowInfo.over
  );

  async function handleSubmit() {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.submitPrediction(
        matchId,
        { innings: windowInfo.innings, over: windowInfo.over, bucket: selected },
        token
      );
      onPredictionCreated(res.prediction);
      setSuccess(`Locked in "${selected}" for Innings ${windowInfo.innings}, Over ${windowInfo.over}!`);
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not save prediction. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="kb-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F8FAF7]">Next-Over Prediction</h3>
            <p className="mt-0.5 text-sm text-[#A3BBB2]">
              Innings {windowInfo.innings} · Over {windowInfo.over} · Exact ={' '}
              <span className="font-semibold text-[#2BC48A]">10 pts</span>, Adjacent ={' '}
              <span className="font-semibold text-[#F47A35]">3 pts</span>
            </p>
          </div>
          {windowInfo.isOpen ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#087A50]/60 bg-[#087A50]/25 px-2.5 py-1 text-xs font-semibold text-[#2BC48A]">
              Open until over starts
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F47A35]/40 bg-[#F47A35]/15 px-2.5 py-1 text-xs font-semibold text-[#F47A35]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Locked
            </span>
          )}
        </div>

        {/* AI Suggestion Banner */}
        <div className="mt-4 rounded-xl border border-[#087A50]/40 bg-[#123D30] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#2BC48A]">
            <Sparkles className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
            AI Suggested Bucket: {windowInfo.aiSuggestion.bucket} runs
          </div>
          <p className="mt-1 text-xs text-[#F8FAF7]/85">{windowInfo.aiSuggestion.rationale}</p>
        </div>

        {!user ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#081A15]/70 p-4 text-center">
            <p className="text-sm text-[#A3BBB2]">
              Sign in as a Fan to lock your pick for Over {windowInfo.over} and climb the leaderboard.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <Link href="/login/fan" className="kb-btn-primary inline-flex items-center px-5 text-sm rounded-full">
                Fan Login
              </Link>
              <Link href="/signup/fan" className="kb-btn-secondary inline-flex items-center px-5 text-sm rounded-full">
                Sign up
              </Link>
            </div>
          </div>
        ) : alreadyPicked ? (
          <div className="mt-4 rounded-xl border border-[#2BC48A]/40 bg-[#087A50]/20 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2BC48A]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Pick locked: {alreadyPicked.bucket} runs for Innings {alreadyPicked.innings}, Over{' '}
              {alreadyPicked.over}
            </div>
            <p className="mt-1 text-xs text-[#A3BBB2]">
              Points are awarded automatically when Over {alreadyPicked.over} finishes (includes extras).
            </p>
          </div>
        ) : (
          <>
            <fieldset className="mt-4" disabled={!windowInfo.isOpen || submitting}>
              <legend className="sr-only">Choose predicted run bucket for Over {windowInfo.over}</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {BUCKETS.map((b) => {
                  const active = selected === b.value;
                  const isSuggested = windowInfo.aiSuggestion.bucket === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      onClick={() => setSelected(b.value)}
                      className={`relative rounded-xl border p-3.5 text-left transition-colors min-h-[68px] ${
                        active
                          ? 'border-[#F47A35] bg-[#F47A35]/15 text-[#F8FAF7]'
                          : 'border-white/10 bg-[#081A15]/60 text-[#F8FAF7] hover:border-[#087A50]'
                      }`}
                      aria-pressed={active}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold">{b.label}</span>
                        {isSuggested && (
                          <span className="rounded bg-[#087A50] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                            AI pick
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#A3BBB2]">{b.desc}</div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {error && (
              <div role="alert" className="mt-3 flex items-center gap-2 rounded-xl border border-[#F47A35]/40 bg-[#F47A35]/10 px-3 py-2 text-xs text-[#F47A35]">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}
            {success && (
              <div role="status" className="mt-3 rounded-xl border border-[#2BC48A]/40 bg-[#087A50]/20 px-3 py-2 text-xs text-[#2BC48A]">
                {success}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!windowInfo.isOpen || submitting}
              className="kb-btn-tangerine mt-4 w-full text-sm rounded-full disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Locking prediction...' : `Lock "${selected}" for Over ${windowInfo.over}`}
            </button>
          </>
        )}
      </div>

      {user && myPredictions.length > 0 && (
        <div className="kb-card p-4">
          <h4 className="font-display text-sm font-bold text-[#F8FAF7] mb-3">
            Your Predictions (This Match)
          </h4>
          <div className="space-y-2">
            {myPredictions.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#081A15]/60 px-3 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#F8FAF7]">
                    Inn {p.innings} · Over {p.over}
                  </span>{' '}
                  <span className="text-[#A3BBB2]">Picked {p.bucket}</span>
                </div>
                {p.settled ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[#A3BBB2]">
                      Actual: <strong className="text-[#F8FAF7]">{p.actualRuns}</strong> ({p.actualBucket})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono font-bold ${
                        p.points === 10
                          ? 'bg-[#087A50]/35 text-[#2BC48A]'
                          : p.points === 3
                            ? 'bg-[#F47A35]/20 text-[#F47A35]'
                            : 'bg-white/10 text-[#A3BBB2]'
                      }`}
                    >
                      +{p.points}
                    </span>
                  </div>
                ) : (
                  <span className="rounded-full bg-[#123D30] px-2 py-0.5 text-[#2BC48A]">
                    Pending
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
