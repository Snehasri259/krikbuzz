'use client';

const PALETTE = [
  'bg-[#087A50] text-[#F8FAF7]',
  'bg-[#123D30] text-[#F8FAF7] border border-[#087A50]/60',
  'bg-[#F47A35] text-white',
  'bg-[#1B5E4A] text-[#F8FAF7]',
  'bg-[#202923] text-[#F8FAF7]'
];

function hashCode(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function TeamBadge({
  code,
  size = 'md'
}: {
  code: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const clean = (code || 'TM').slice(0, 3).toUpperCase();
  const tone = PALETTE[hashCode(clean) % PALETTE.length];
  const dims =
    size === 'sm'
      ? 'h-8 w-8 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 text-sm'
        : 'h-10 w-10 text-xs';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold tracking-tight shadow-sm ${dims} ${tone}`}
    >
      {clean}
    </span>
  );
}
