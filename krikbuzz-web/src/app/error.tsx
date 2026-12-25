'use client';

import Link from 'next/link';

export default function GlobalError({
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="kb-app-bg min-h-screen flex items-center justify-center px-4">
      <div className="kb-card max-w-md w-full p-8 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F8FAF7]">Something went wrong</h1>
        <p className="text-sm text-[#A3BBB2]">
          A display error occurred. Try reloading the screen or return to Krikbuzz Live Home.
        </p>
        <div className="flex justify-center gap-2.5">
          <button type="button" onClick={() => reset()} className="kb-btn-primary px-5 text-sm rounded-full">
            Retry
          </button>
          <Link href="/" className="kb-btn-secondary inline-flex items-center px-5 text-sm rounded-full">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
