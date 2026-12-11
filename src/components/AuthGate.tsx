import { useState } from 'react';
import { CheckSquare, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';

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
    <div className="min-h-screen bg-[#F5F7FA] px-4 py-10 safe-top safe-bottom">
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
            <CheckSquare className="h-6 w-6 text-teal-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">366 Ops Hub</h1>
            <p className="text-xs text-slate-500">Projects, Permits, Locations & Costs</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setMode('password'); setError(null); setMessage(null); }}
              className={`rounded-lg py-2 transition ${mode === 'password' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => { setMode('otp'); setError(null); setMessage(null); }}
              className={`rounded-lg py-2 transition ${mode === 'otp' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Email Code
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(null); setMessage(null); }}
              className={`rounded-lg py-2 transition ${mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
              {error}
            </div>
          )}
          {message && (
            <div className="mb-3 rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs font-medium text-teal-800 ring-1 ring-teal-200">
              {message}
            </div>
          )}

          {mode !== 'otp' ? (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="jordilwbailey@gmail.com"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Password</label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white transition active:scale-[0.99] disabled:opacity-50"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'signup'
                    ? 'Create Team Account'
                    : 'Sign In'}
              </button>
            </form>
          ) : !otpSent ? (
            <form onSubmit={handleSendOtp} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Team Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jordilwbailey@gmail.com"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-teal-600 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-50"
              >
                {loading ? 'Sending...' : 'Send 6-Digit Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  6-Digit Code from Email
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-center font-mono text-lg tracking-widest outline-none focus:border-teal-600 focus:bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl bg-teal-700 text-sm font-semibold text-white disabled:opacity-50"
              >
                {loading ? 'Verifying...' : 'Verify & Open App'}
              </button>
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="w-full py-1.5 text-xs font-medium text-slate-500"
              >
                Use a different email
              </button>
            </form>
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-teal-700" />
          <span>Authorized 366 team emails only</span>
        </div>
      </div>
    </div>
  );
}
