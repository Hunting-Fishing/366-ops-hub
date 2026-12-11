import { useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import InstallAppBanner from './InstallAppBanner';

type Mode = 'password' | 'otp' | 'signup';

export default function AuthGate() {
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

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
    <div className="min-h-screen bg-[#F2F2F7] px-4 py-10 safe-top safe-bottom">
      <div className="mx-auto max-w-md space-y-5">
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
          <div className="mb-4 grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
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
