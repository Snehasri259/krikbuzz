'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AlertCircle, Eye, EyeOff, UserPlus } from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function FanSignupView() {
  const router = useRouter();
  const { signup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 8 || password.length > 72) {
      setError('Password must be between 8 and 72 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms & Conditions and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const displayName = username.trim().length >= 2 ? username.trim() : fullName.trim();
      await signup(displayName, email, password);
      router.push('/fan/dashboard');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="kb-light-bg min-h-screen flex flex-col">
      <PublicNav />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="kb-light-card p-6 sm:p-7 space-y-5">
          <div className="space-y-1 text-center">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#087A50]">
              Fan Registration
            </span>
            <h1 className="font-display text-2xl font-bold text-[#123D30]">
              Create Your Fan Account
            </h1>
            <p className="text-sm text-[#202923]/70">
              Predict next-over runs, chat live, and climb the leaderboard.
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[#F47A35]/40 bg-[#F47A35]/10 px-3 py-2.5 text-xs font-medium text-[#C85A17]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="signup-fullname" className="block text-xs font-semibold text-[#123D30]">
                  Full Name
                </label>
                <input
                  id="signup-fullname"
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ananya Sharma"
                  className="min-h-[42px] w-full rounded-xl border border-[#123D30]/15 bg-[#F8FAF7] px-3 text-sm text-[#202923]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="signup-username" className="block text-xs font-semibold text-[#123D30]">
                  Username
                </label>
                <input
                  id="signup-username"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ananya_xi"
                  className="min-h-[42px] w-full rounded-xl border border-[#123D30]/15 bg-[#F8FAF7] px-3 text-sm text-[#202923]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-email" className="block text-xs font-semibold text-[#123D30]">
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
                className="min-h-[42px] w-full rounded-xl border border-[#123D30]/15 bg-[#F8FAF7] px-3 text-sm text-[#202923]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-password" className="block text-xs font-semibold text-[#123D30]">
                Password
              </label>
              <div className="relative">
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="8–72 characters"
                  className="min-h-[42px] w-full rounded-xl border border-[#123D30]/15 bg-[#F8FAF7] pl-3 pr-10 text-sm text-[#202923]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#123D30]/60"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-confirm" className="block text-xs font-semibold text-[#123D30]">
                Confirm Password
              </label>
              <input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="min-h-[42px] w-full rounded-xl border border-[#123D30]/15 bg-[#F8FAF7] px-3 text-sm text-[#202923]"
              />
            </div>

            <label className="flex items-start gap-2 pt-1 text-xs text-[#202923]/80 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#087A50]"
              />
              <span>
                I accept the{' '}
                <Link href="/terms" className="font-semibold text-[#087A50] underline">
                  Terms &amp; Conditions
                </Link>{' '}
                and{' '}
                <Link href="/privacy" className="font-semibold text-[#087A50] underline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="kb-btn-primary flex w-full items-center justify-center gap-2 text-sm rounded-full disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {submitting ? 'Creating account...' : 'Create Fan Account'}
            </button>
          </form>

          <p className="text-center text-xs text-[#202923]/70">
            Already have an account?{' '}
            <Link href="/login/fan" className="font-semibold text-[#087A50] hover:underline">
              Log in as Fan
            </Link>
          </p>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
