'use client';

import { Trophy } from 'lucide-react';
import { LeaderboardEntry } from '@/lib/types';

export function LeaderboardPanel({
  entries,
  currentUserId
}: {
  entries: LeaderboardEntry[];
  currentUserId?: string;
}) {
  return (
    <section className="kb-card overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#123D30] px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#F47A35]" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-[#F8FAF7]">Live Leaderboard</h3>
        </div>
        <span className="text-xs text-[#A3BBB2]">Points · Exact · ID</span>
      </div>

      {entries.length === 0 ? (
        <div className="p-6 text-center text-sm text-[#A3BBB2]">
          No predictions placed yet. Be the first to predict the next over!
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[300px] text-left text-sm">
            <thead className="border-b border-white/5 text-[11px] uppercase tracking-wider text-[#A3BBB2]">
              <tr>
                <th className="px-4 py-2.5">#</th>
                <th className="px-2 py-2.5">Fan</th>
                <th className="px-2 py-2.5 text-right">Exact</th>
                <th className="px-4 py-2.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {entries.map((row) => {
                const isMe = row.userId === currentUserId;
                return (
                  <tr key={row.userId} className={isMe ? 'bg-[#087A50]/25' : ''}>
                    <td className="px-4 py-3 font-mono font-bold text-[#A3BBB2]">
                      {row.rank === 1 ? (
                        <span className="text-[#F47A35]">1</span>
                      ) : row.rank === 2 ? (
                        <span className="text-[#F8FAF7]">2</span>
                      ) : (
                        row.rank
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <div className="font-medium text-[#F8FAF7]">
                        {row.name}
                        {isMe ? (
                          <span className="ml-1.5 rounded bg-[#F47A35]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#F47A35]">
                            You
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-[#A3BBB2]">
                        {row.settledPredictions}/{row.totalPredictions} settled
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right tabular-score text-[#4CC997]">
                      {row.exactHits}
                    </td>
                    <td className="px-4 py-3 text-right tabular-score text-base font-bold text-[#2BC48A]">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
