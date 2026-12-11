import { useEffect, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import InstallAppBanner from './InstallAppBanner';

type Mode = 'password' | 'otp' | 'signup';

const SUPABASE_PROVIDERS_URL =
  'https://supabase.com/dashboard/project/ujkizgblscqcejghxemb/auth/providers';

export default function AuthGate() {
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'apple' | null>(null);
  const [providerHelp, setProviderHelp] = useState<'google' | 'apple' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthErr =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (oauthErr) {
      if (/provider.*not.*enabled|unsupported.*provider/i.test(oauthErr)) {
        setProviderHelp(/apple/i.test(oauthErr) ? 'apple' : 'google');
      } else {
        setError(oauthErr);
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setOauthLoading(provider);
    setError(null);
    setMessage(null);
    setProviderHelp(null);

    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo },
    });

    if (oauthErr) {
      const msg = oauthErr.message || '';
      if (/unsupported provider|not enabled|provider is not enabled/i.test(msg)) {
        setProviderHelp(provider);
      } else {
        setError(msg);
      }
      setOauthLoading(null);
      return;
    }

    // Verify if Supabase actually supports the provider URL before redirecting or let supabase-js redirect
    if (!data?.url) {
      setProviderHelp(provider);
      setOauthLoading(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    setProviderHelp(null);

    if (mode === 'signup') {
      const { error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpErr) {
        setError(signUpErr.message);
      } else {
        setMessage('Account created. Check your email if confirmation is required, then sign in.');
      }
      setLoading(false);
      return;
    }

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInErr) {
      setError(signInErr.message);
    }
    setLoading(false);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);
    setProviderHelp(null);
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    if (otpErr) {
      setError(otpErr.message);
    } else {
      setOtpSent(true);
      setMessage('Check your email for the 6-digit login code.');
    }
    setLoading(false);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error: verErr } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otpCode.trim(),
      type: 'email',
    });
    if (verErr) {
      setError(verErr.message);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#F2F2F7] px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto max-w-md space-y-4">
        <div className="pt-2 text-center">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-[18px] bg-gradient-to-b from-[#0A2540] to-[#007AFF] shadow-md">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#007AFF]">
              <Check className="h-5 w-5 stroke-[3]" />
            </div>
          </div>
          <h1 className="text-[28px] font-bold tracking-tight text-[#1C1C1E]">366 Ops</h1>
          <p className="mt-0.5 text-[14px] text-[#8E8E93]">
            366 Industries Field &amp; Project Tracker
          </p>
        </div>

        <div className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={oauthLoading !== null}
              onClick={() => handleOAuth('apple')}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-black text-[16px] font-semibold text-white transition active:opacity-80 disabled:opacity-50"
            >
              <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              <span>{oauthLoading === 'apple' ? 'Connecting Apple...' : 'Continue with Apple'}</span>
            </button>

            <button
              type="button"
              disabled={oauthLoading !== null}
              onClick={() => handleOAuth('google')}
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-black/15 bg-white text-[16px] font-semibold text-[#1C1C1E] transition active:bg-[#F2F2F7] disabled:opacity-50"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.45 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.21 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.03 14.02A7.16 7.16 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.5-3.5C18.08 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.03 6.84l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"
                />
              </svg>
              <span>{oauthLoading === 'google' ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>
          </div>

          {providerHelp && (
            <div className="mt-3 rounded-xl bg-[#FF9500]/12 p-3 text-[12px] leading-relaxed text-[#8A4600]">
              <div className="font-semibold">
                Enable {providerHelp === 'apple' ? 'Apple' : 'Google'} Sign-In in Supabase Auth:
              </div>
              <div className="mt-1">
                Turn on{' '}
                <strong>{providerHelp === 'apple' ? 'Apple' : 'Google'}</strong> under{' '}
                <a
                  href={SUPABASE_PROVIDERS_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#007AFF] underline"
                >
                  Auth Providers
                </a>{' '}
                with callback{' '}
                <code className="rounded bg-white/80 px-1 py-0.5 text-[11px]">
                  https://ujkizgblscqcejghxemb.supabase.co/auth/v1/callback
                </code>
                .
              </div>
            </div>
          )}

          <div className="my-4 flex items-center gap-3 text-[12px] font-medium text-[#8E8E93]">
            <div className="h-px flex-1 bg-black/[0.08]" />
            <span>or use email</span>
            <div className="h-px flex-1 bg-black/[0.08]" />
          </div>

          <div className="mb-3.5 grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError(null);
                setMessage(null);
              }}
              className={`h-8 rounded-[8px] transition ${
                mode === 'password'
                  ? 'bg-white text-[#1C1C1E] shadow-sm'
                  : 'text-[#3C3C43]/70'
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setError(null);
                setMessage(null);
              }}
              className={`h-8 rounded-[8px] transition ${
                mode === 'otp' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
              }`}
            >
              Email Code
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setMessage(null);
              }}
              className={`h-8 rounded-[8px] transition ${
                mode === 'signup' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-3 rounded-xl bg-[#FF3B30]/10 px-3.5 py-2.5 text-[13px] font-medium text-[#D70015]">
              {error}
            </div>
          )}
          {message && (
            <div className="mb-3 rounded-xl bg-[#34C759]/15 px-3.5 py-2.5 text-[13px] font-medium text-[#248A3D]">
              {message}
            </div>
          )}

          {mode !== 'otp' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-[#F2F2F7]/60">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email (e.g. jordilwbailey@gmail.com)"
                  className="h-12 w-full border-b border-black/[0.08] bg-transparent px-3.5 text-[16px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="h-12 w-full bg-transparent px-3.5 text-[16px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-12 w-full rounded-xl bg-[#007AFF] text-[16px] font-semibold text-white transition active:opacity-80 disabled:opacity-50"
              >
                {loading
                  ? 'Signing In...'
                  : mode === 'signup'
                    ? 'Create Team Account'
                    : 'Sign In'}
              </button>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Team Email"
                className="h-12 w-full rounded-xl border border-black/[0.08] bg-[#F2F2F7]/60 px-3.5 text-[16px] text-[#1C1C1E] outline-none placeholder:text-[#8E8E93]"
              />
              <button
                type="submit"
                disabled={loading}
                className="h-12 w-full rounded-xl bg-[#007AFF] text-[16px] font-semibold text-white active:opacity-80 disabled:opacity-50"
              >
                {loading ? 'Sending Code...' : 'Send 6-Digit Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-Digit Code"
                className="h-12 w-full rounded-xl border border-black/[0.08] bg-[#F2F2F7]/60 px-3.5 text-center font-mono text-[18px] tracking-widest text-[#1C1C1E] outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="h-12 w-full rounded-xl bg-[#007AFF] text-[16px] font-semibold text-white active:opacity-80 disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Verify & Open App'}
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full py-1.5 text-[14px] font-medium text-[#007AFF]"
              >
                Use a different email
              </button>
            </form>
          )}
        </div>

        <InstallAppBanner />

        <div className="flex items-center justify-center gap-1.5 text-[12px] text-[#8E8E93]">
          <ShieldCheck className="h-4 w-4 text-[#007AFF]" />
          <span>Synced live to 366 Industries Database</span>
        </div>
      </div>
    </div>
  );
}
