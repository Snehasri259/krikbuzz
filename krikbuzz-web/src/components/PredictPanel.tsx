'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircle2, Lock, Sparkles, AlertCircle } from 'lucide-react';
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
  const [selected, setSelected] = useState<PredictionBucket>(
    windowInfo.aiSuggestion.bucket
  );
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
        {
          innings: windowInfo.innings,
          over: windowInfo.over,
          bucket: selected
        },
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
            <h3 className="font-display text-lg font-bold text-[#F5F7FB]">
              Next-Over Prediction
            </h3>
            <p className="mt-0.5 text-sm text-[#8995A8]">
              Innings {windowInfo.innings} · Over {windowInfo.over} · Exact ={' '}
              <span className="font-semibold text-[#3DDC84]">10 pts</span>, Adjacent ={' '}
              <span className="font-semibold text-[#FFBE55]">3 pts</span>
            </p>
          </div>
          {windowInfo.isOpen ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#B7F34A]/40 bg-[#B7F34A]/15 px-2.5 py-1 text-xs font-semibold text-[#B7F34A]">
              Open until over starts
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FF5263]/40 bg-[#FF5263]/15 px-2.5 py-1 text-xs font-semibold text-[#FF5263]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Locked
            </span>
          )}
        </div>

        {/* AI Suggestion Banner */}
        <div className="mt-4 rounded-xl border border-[#2878FF]/40 bg-[#2878FF]/10 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#6BA6FF]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI Suggested Bucket: {windowInfo.aiSuggestion.bucket} runs
          </div>
          <p className="mt-1 text-xs text-[#F5F7FB]/85">
            {windowInfo.aiSuggestion.rationale}
          </p>
        </div>

        {!user ? (
          <div className="mt-4 rounded-xl border border-white/10 bg-[#080d19]/60 p-4 text-center">
            <p className="text-sm text-[#8995A8]">
              Sign in to lock your pick for Over {windowInfo.over} and climb the live leaderboard.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <Link href="/login" className="kb-btn-primary inline-flex items-center px-5 text-sm">
                Log in
              </Link>
              <Link href="/signup" className="kb-btn-secondary inline-flex items-center px-5 text-sm">
                Sign up
              </Link>
            </div>
          </div>
        ) : alreadyPicked ? (
          <div className="mt-4 rounded-xl border border-[#3DDC84]/40 bg-[#3DDC84]/10 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#3DDC84]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Pick locked: {alreadyPicked.bucket} runs for Innings {alreadyPicked.innings}, Over{' '}
              {alreadyPicked.over}
            </div>
            <p className="mt-1 text-xs text-[#8995A8]">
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
                          ? 'border-[#B7F34A] bg-[#B7F34A]/15 text-[#F5F7FB]'
                          : 'border-white/10 bg-[#080d19]/50 text-[#F5F7FB] hover:border-[#2878FF]/60'
                      }`}
                      aria-pressed={active}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-base font-bold">{b.label}</span>
                        {isSuggested && (
                          <span className="rounded bg-[#2878FF]/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#6BA6FF]">
                            AI pick
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-[#8995A8]">{b.desc}</div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {error && (
              <div role="alert" className="mt-3 flex items-center gap-2 rounded-xl border border-[#FF5263]/40 bg-[#FF5263]/10 px-3 py-2 text-xs text-[#FF5263]">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}
            {success && (
              <div role="status" className="mt-3 rounded-xl border border-[#3DDC84]/40 bg-[#3DDC84]/10 px-3 py-2 text-xs text-[#3DDC84]">
                {success}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={!windowInfo.isOpen || submitting}
              className="kb-btn-primary mt-4 w-full text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Locking prediction...' : `Lock "${selected}" for Over ${windowInfo.over}`}
            </button>
          </>
        )}
      </div>

      {/* Recent picks for this match */}
      {user && myPredictions.length > 0 && (
        <div className="kb-card p-4">
          <h4 className="font-display text-sm font-bold text-[#F5F7FB] mb-3">
            Your Predictions (This Match)
          </h4>
          <div className="space-y-2">
            {myPredictions.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#080d19]/50 px-3 py-2.5 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#F5F7FB]">
                    Inn {p.innings} · Over {p.over}
                  </span>{' '}
                  <span className="text-[#8995A8]">Picked {p.bucket}</span>
                </div>
                {p.settled ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[#8995A8]">
                      Actual: <strong className="text-[#F5F7FB]">{p.actualRuns}</strong> ({p.actualBucket})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono font-bold ${
                        p.points === 10
                          ? 'bg-[#3DDC84]/20 text-[#3DDC84]'
                          : p.points === 3
                            ? 'bg-[#FFBE55]/20 text-[#FFBE55]'
                            : 'bg-white/10 text-[#8995A8]'
                      }`}
                    >
                      +{p.points}
                    </span>
                  </div>
                ) : (
                  <span className="rounded-full bg-[#2878FF]/20 px-2 py-0.5 text-[#6BA6FF]">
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
