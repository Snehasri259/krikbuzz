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
      <div className="kb-card p-6 text-center text-sm text-[#8995A8]">
        Scorecard will appear as soon as the first ball is bowled.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {offlineSavedAt && (
        <div className="rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/10 px-3 py-2 text-xs text-[#FFB020]">
          Showing saved offline scorecard from{' '}
          {new Date(offlineSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
        </div>
      )}

      {scorecards.map((card) => (
        <section key={card.innings} className="kb-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#16233a] px-4 py-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#F5F7FB]">
                {card.teamName} — Innings {card.innings}
              </h3>
              <p className="text-xs text-[#8995A8]">Simulated T20 scorecard</p>
            </div>
            <div className="tabular-score text-lg font-bold text-[#F5F7FB]">
              {card.runs}/{card.wickets}{' '}
              <span className="text-xs font-normal text-[#8995A8]">
                ({card.overs} ov · RR {card.runRate.toFixed(2)})
              </span>
            </div>
          </div>

          {/* Batting table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#8995A8]">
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
                  <tr key={b.name} className={b.atCrease ? 'bg-[#2878FF]/10' : ''}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-[#F5F7FB]">
                        {b.name}
                        {b.onStrike ? <span className="ml-1 text-[#B7F34A]" aria-label="on strike">*</span> : null}
                      </div>
                      <div className="text-xs text-[#8995A8]">{b.outText}</div>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-score font-bold text-[#F5F7FB]">{b.runs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#8995A8]">{b.balls}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#6BA6FF]">{b.fours}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#FFBE55]">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right tabular-score text-[#8995A8]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.02] px-4 py-2.5 text-xs text-[#8995A8]">
            <span>
              Extras: <strong className="text-[#F5F7FB]">{card.extras.total}</strong> (w{' '}
              {card.extras.wides}, nb {card.extras.noBalls})
            </span>
            <span>
              Total: <strong className="text-[#F5F7FB]">{card.runs}/{card.wickets}</strong> ({card.overs} ov)
            </span>
          </div>

          {/* Bowling table */}
          <div className="border-t border-white/10 overflow-x-auto">
            <table className="w-full min-w-[320px] text-left text-sm">
              <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#8995A8]">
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
                    <td className="px-4 py-2.5 font-medium text-[#F5F7FB]">{bw.name}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#8995A8]">{bw.overs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score text-[#F5F7FB]">{bw.runs}</td>
                    <td className="px-2 py-2.5 text-right tabular-score font-bold text-[#FF5263]">{bw.wickets}</td>
                    <td className="px-4 py-2.5 text-right tabular-score text-[#8995A8]">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Fall of wickets */}
          {card.fallOfWickets.length > 0 && (
            <div className="border-t border-white/10 px-4 py-3">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#8995A8]">
                Fall of Wickets
              </h4>
              <div className="flex flex-wrap gap-2">
                {card.fallOfWickets.map((f) => (
                  <span
                    key={f.wicketNumber}
                    className="rounded-lg border border-[#FF5263]/30 bg-[#FF5263]/10 px-2.5 py-1 text-xs text-[#F5F7FB]"
                  >
                    <strong className="tabular-score text-[#FF5263]">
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
