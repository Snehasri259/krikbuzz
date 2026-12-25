'use client';

import { InningsScorecard } from '@/lib/types';

export function ScorecardView({
  scorecards,
  offlineSavedAt
}: {
  scorecards: InningsScorecard[];
  offlineSavedAt?: string | null;
}) {
  if (scorecards.length === 0) {
    return (
      <div className="kb-card p-6 text-center text-sm text-[#A3BBB2]">
        Scorecard will appear as soon as the first ball is bowled.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {offlineSavedAt && (
        <div className="rounded-xl border border-[#F47A35]/40 bg-[#F47A35]/10 px-3 py-2 text-xs text-[#F47A35]">
          Showing saved offline scorecard from{' '}
          {new Date(offlineSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
        </div>
      )}

      {scorecards.map((card) => (
        <section key={card.innings} className="kb-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#123D30] px-4 py-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#F8FAF7]">
                {card.teamName} — Innings {card.innings}
              </h3>
              <p className="text-xs text-[#A3BBB2]">DEMO T20 scorecard</p>
            </div>
            <div className="tabular-score text-lg font-bold text-[#F8FAF7]">
              {card.runs}/{card.wickets}{' '}
              <span className="text-xs font-normal text-[#A3BBB2]">
                ({card.overs} ov · RR {card.runRate.toFixed(2)})
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#A3BBB2]">
                <tr>
                  <th className="px-4 py-2.5">Batter</th>
                  <th className="px-2 py-2.5 text-right">R</th>
                  <th className="px-2 py-2.5 text-right">B</th>
                  <th className="px-2 py-2.5 text-right">4s</th>
                  <th className="px-2 py-2.5 text-right">6s</th>
                  <th className="px-4 py-2.5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {card.batting.map((b) => (
                  <tr key={b.name} className={b.atCrease ? 'bg-[#087A50]/20' : ''}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#F8FAF7]">
                        {b.name}
                        {b.onStrike ? <span className="ml-1 text-[#F47A35]" aria-label="on strike">*</span> : null}
                      </div>
                      <div className="text-xs text-[#A3BBB2]">{b.outText}</div>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-score font-bold text-[#F8FAF7]">{b.runs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#A3BBB2]">{b.balls}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#4CC997]">{b.fours}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#F47A35]">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right tabular-score text-[#A3BBB2]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#081A15]/40 px-4 py-2.5 text-xs text-[#A3BBB2]">
            <span>
              Extras: <strong className="text-[#F8FAF7]">{card.extras.total}</strong> (w{' '}
              {card.extras.wides}, nb {card.extras.noBalls})
            </span>
            <span>
              Total: <strong className="text-[#F8FAF7]">{card.runs}/{card.wickets}</strong> ({card.overs} ov)
            </span>
          </div>

          <div className="border-t border-white/10 overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#A3BBB2]">
                <tr>
                  <th className="px-4 py-2.5">Bowler</th>
                  <th className="px-2 py-2.5 text-right">O</th>
                  <th className="px-2 py-2.5 text-right">R</th>
                  <th className="px-2 py-2.5 text-right">W</th>
                  <th className="px-4 py-2.5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {card.bowling.map((bw) => (
                  <tr key={bw.name}>
                    <td className="px-4 py-2.5 font-medium text-[#F8FAF7]">{bw.name}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#A3BBB2]">{bw.overs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#F8FAF7]">{bw.runs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score font-bold text-[#F47A35]">{bw.wickets}</td>
                    <td className="px-4 py-2.5 text-right tabular-score text-[#A3BBB2]">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {card.fallOfWickets.length > 0 && (
            <div className="border-t border-white/10 px-4 py-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#A3BBB2]">
                Fall of Wickets
              </h4>
              <div className="flex flex-wrap gap-2">
                {card.fallOfWickets.map((f) => (
                  <span
                    key={f.wicketNumber}
                    className="rounded-lg border border-[#F47A35]/40 bg-[#F47A35]/15 px-2.5 py-1 text-xs text-[#F8FAF7]"
                  >
                    <strong className="tabular-score text-[#F47A35]">
                      {f.score}/{f.wicketNumber}
                    </strong>{' '}
                    {f.batter} ({f.overs} ov)
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
