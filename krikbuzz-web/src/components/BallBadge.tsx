'use client';

import { formatBallBadge } from '@/lib/offlineCache';

export function BallBadge({
  ball,
  size = 'md'
}: {
  ball: {
    extraType: 'wide' | 'noball' | null;
    isWicket: boolean;
    runsBat: number;
    extrasRuns: number;
  };
  size?: 'sm' | 'md';
}) {
  const { label, kind, aria } = formatBallBadge(ball);

  const colorMap: Record<typeof kind, string> = {
    wicket: 'bg-[#F47A35] text-white border-[#F47A35]',
    six: 'bg-[#F4B942]/20 text-[#F4B942] border-[#F4B942]/60',
    four: 'bg-[#087A50]/30 text-[#4CC997] border-[#087A50]',
    extra: 'bg-[#F4A935]/20 text-[#F4A935] border-[#F4A935]/50',
    dot: 'bg-white/5 text-[#A3BBB2] border-white/15',
    run: 'bg-[#123D30] text-[#F8FAF7] border-white/20'
  };

  const sizeClass =
    size === 'sm'
      ? 'h-8 min-w-[32px] px-1.5 text-xs'
      : 'h-10 min-w-[40px] px-2 text-sm';

  return (
    <span
      role="img"
      aria-label={aria}
      className={`inline-flex items-center justify-center rounded-full border font-mono font-bold tabular-nums shrink-0 ${sizeClass} ${colorMap[kind]}`}
    >
      {label}
    </span>
  );
}
