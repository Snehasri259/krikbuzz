'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, LogIn, Shield, User } from 'lucide-react';
import { PublicNav } from '@/components/PublicNav';
import { PublicFooter } from '@/components/PublicFooter';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function AuthLoginForm({ mode }: { mode: 'fan' | 'admin' }) {
  const router = useRouter();
  const { login, logout } = useAuth();
  const isAdmin = mode === 'admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotInfo, setShowForgotInfo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password, rememberMe);
      if (isAdmin && user.role !== 'admin') {
        logout();
        setError('This account does not have authorized Admin privileges.');
        return;
      }
      router.push(user.role === 'admin' ? '/admin/dashboard' : '/fan/dashboard');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Could not sign in. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={isAdmin ? 'kb-app-bg min-h-screen flex flex-col' : 'kb-light-bg min-h-screen flex flex-col'}>
      {isAdmin ? (
        <header className="border-b border-white/10 bg-[#081A15]/95">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center">
              <img src="/krikbuzz-logo.svg" alt="Krikbuzz Live" className="h-9 w-auto" />
            </Link>
            <Link
              href="/auth"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#A3BBB2] hover:text-[#F8FAF7]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Access Selection
            </Link>
          </div>
        </header>
      ) : (
        <PublicNav />
      )}

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div
          className={
            isAdmin
              ? 'kb-card border-[#F47A35]/35 bg-[#0F2B22] p-6 sm:p-7 space-y-5 shadow-2xl shadow-black/40'
              : 'kb-light-card p-6 sm:p-7 space-y-5'
          }
        >
          {/* Role switch link (never grants privileges — server strictly enforces role) */}
          <div
            className={`grid grid-cols-2 gap-1.5 rounded-xl p-1 ${
              isAdmin ? 'bg-[#081A15] border border-white/10' : 'bg-[#E8EFEA]'
            }`}
          >
            <Link
              href="/login/fan"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                !isAdmin
                  ? 'bg-[#087A50] text-white shadow-sm'
                  : 'text-[#A3BBB2] hover:text-[#F8FAF7]'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Fan Login
            </Link>
            <Link
              href="/login/admin"
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                isAdmin
                  ? 'bg-[#F47A35] text-white shadow-sm'
                  : 'text-[#123D30] hover:bg-white/60'
              }`}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Admin Login
            </Link>
          </div>

          <div className="space-y-1 text-center">
            <h1 className={`font-display text-2xl font-bold ${isAdmin ? 'text-[#F8FAF7]' : 'text-[#123D30]'}`}>
              {isAdmin ? 'Admin Control Login' : 'Fan Sign In'}
            </h1>
            <p className={`text-sm ${isAdmin ? 'text-[#A3BBB2]' : 'text-[#202923]/70'}`}>
              {isAdmin
                ? 'Authorized operators only. Roles are verified strictly on the server.'
                : 'Follow every delivery, predict overs, and join the live community.'}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-[#F47A35]/50 bg-[#F47A35]/15 px-3 py-2.5 text-xs font-medium text-[#F47A35]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className={`block text-sm font-medium ${isAdmin ? 'text-[#F8FAF7]' : 'text-[#123D30]'}`}
              >
                {isAdmin ? 'Authorized Email' : 'Email'}
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isAdmin ? 'admin@krikbuzz.local' : 'you@example.com'}
                className={`min-h-[44px] w-full rounded-xl px-3.5 text-sm border ${
                  isAdmin
                    ? 'border-white/15 bg-[#081A15] text-[#F8FAF7] placeholder:text-[#A3BBB2]/55'
                    : 'border-[#123D30]/15 bg-[#F8FAF7] text-[#202923] placeholder:text-[#202923]/45'
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className={`block text-sm font-medium ${isAdmin ? 'text-[#F8FAF7]' : 'text-[#123D30]'}`}
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className={`min-h-[44px] w-full rounded-xl pl-3.5 pr-11 text-sm border ${
                    isAdmin
                      ? 'border-white/15 bg-[#081A15] text-[#F8FAF7] placeholder:text-[#A3BBB2]/55'
                      : 'border-[#123D30]/15 bg-[#F8FAF7] text-[#202923] placeholder:text-[#202923]/45'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 ${
                    isAdmin ? 'text-[#A3BBB2] hover:text-[#F8FAF7]' : 'text-[#123D30]/60 hover:text-[#123D30]'
                  }`}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label className={`inline-flex items-center gap-2 cursor-pointer ${isAdmin ? 'text-[#A3BBB2]' : 'text-[#202923]/80'}`}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#087A50]"
                />
                Remember me
              </label>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowForgotInfo((v) => !v)}
                  className="font-semibold text-[#087A50] hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>

            {showForgotInfo && !isAdmin && (
              <div className="rounded-xl bg-[#E8EFEA] border border-[#087A50]/20 p-3 text-xs text-[#123D30]">
                Email password resets aren&apos;t configured on this environment yet. Contact{' '}
                <strong>support@krikbuzz.local</strong> or update your password from Profile after
                signing in.
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`flex w-full items-center justify-center gap-2 text-sm rounded-full disabled:opacity-50 ${
                isAdmin ? 'kb-btn-tangerine' : 'kb-btn-primary'
              }`}
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {submitting
                ? 'Signing in...'
                : isAdmin
                  ? 'Secure Admin Login'
                  : 'Sign in'}
            </button>
          </form>

          {isAdmin ? (
            <p className="text-center text-xs text-[#A3BBB2]">
              No public admin signup. Provision authorized operators via backend environment configuration.
            </p>
          ) : (
            <p className="text-center text-xs text-[#202923]/70">
              New to Krikbuzz Live?{' '}
              <Link href="/signup/fan" className="font-semibold text-[#087A50] hover:underline">
                Create a Fan Account
              </Link>
            </p>
          )}
        </div>
      </main>

      {!isAdmin && <PublicFooter />}
    </div>
  );
}
