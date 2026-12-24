'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AlertCircle, UserPlus } from 'lucide-react';
import { TopHeader } from '@/components/TopHeader';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8 || password.length > 72) {
      setError('Password must be between 8 and 72 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await signup(name, email, password);
      router.push('/match/demo');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not create account. Please try again.');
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
            <h1 className="font-display text-2xl font-bold text-[#F5F7FB]">Create Fan Account</h1>
            <p className="text-sm text-[#8995A8]">
              Predict next-over runs, chat live, and climb the leaderboard.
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
              <label htmlFor="signup-name" className="block text-sm font-medium text-[#F5F7FB]">
                Display Name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ananya S."
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080d19] px-3.5 text-sm text-[#F5F7FB] placeholder:text-[#8995A8]/60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="block text-sm font-medium text-[#F5F7FB]">
                Email
              </label>
              <input
                id="signup-email"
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
              <label htmlFor="signup-password" className="block text-sm font-medium text-[#F5F7FB]">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8–72 characters"
                className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080d19] px-3.5 text-sm text-[#F5F7FB] placeholder:text-[#8995A8]/60"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="kb-btn-primary flex w-full items-center justify-center gap-2 text-sm disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Creating account...' : 'Sign up'}
            </button>
          </form>

          <p className="text-center text-xs text-[#8995A8]">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[#6BA6FF] hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
