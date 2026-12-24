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
    wicket: 'bg-[#FF5263]/20 text-[#FF5263] border-[#FF5263]/60',
    six: 'bg-[#FFBE55]/20 text-[#FFBE55] border-[#FFBE55]/60',
    four: 'bg-[#6BA6FF]/20 text-[#6BA6FF] border-[#6BA6FF]/60',
    extra: 'bg-[#FFB020]/20 text-[#FFB020] border-[#FFB020]/50',
    dot: 'bg-white/5 text-[#8995A8] border-white/15',
    run: 'bg-[#16233a] text-[#F5F7FB] border-white/20'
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
