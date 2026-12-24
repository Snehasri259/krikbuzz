'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AlertCircle, LogIn } from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      router.push(user.role === 'admin' ? '/admin' : '/match/demo');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <div className="kb-card p-6 space-y-5">
          <div className="space-y-1 text-center">
            <h1 className="font-display text-2xl font-bold text-[#F5F7FB]">Log in</h1>
            <p className="text-sm text-[#8995A8]">
              One sign-in for fans and admins — roles are enforced by the server.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#FF5263]/40 bg-[#FF5263]/10 px-3 py-2.5 text-xs text-[#FF5263]">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-sm font-medium text-[#F5F7FB]">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080d19] px-3.5 text-sm text-[#F5F7FB] placeholder:text-[#8995A8]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-sm font-medium text-[#F5F7FB]">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080d19] px-3.5 text-sm text-[#F5F7FB] placeholder:text-[#8995A8]/60"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="kb-btn-primary flex w-full items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Signing in...' : 'Log in'}
            </button>
          </form>

          <p className="text-center text-xs text-[#8995A8]">
            New to Krikbuzz Live?{' '}
            <Link href="/signup" className="font-semibold text-[#6BA6FF] hover:underline">
              Create a fan account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
