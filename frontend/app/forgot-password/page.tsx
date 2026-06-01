'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState('');
  const router = useRouter();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('loading');
    setError('');
    try {
      const res = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({})) as { resetToken?: string; message?: string };
      if (!res.ok) {
        setError(data.message ?? 'Something went wrong. Please try again.');
        setStatus('error');
        return;
      }
      // Backend returns resetToken directly — redirect to reset page with token
      if (data.resetToken) {
        router.push(`/reset-password?token=${encodeURIComponent(data.resetToken)}`);
      } else {
        // Email not found — backend returns empty token silently (no leak)
        setError('No account found with that email address.');
        setStatus('error');
      }
    } catch {
      setError('Could not reach server. Please try again.');
      setStatus('error');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-2xl font-semibold text-slate-900 mb-1">Reset Password</h1>
        <p className="text-sm text-slate-500 mb-6">
          Enter your email to reset your password.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="you@example.com"
            />
          </div>

          {status === 'error' && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={status === 'loading'}
            className="w-full py-2 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {status === 'loading' ? 'Checking…' : 'Continue'}
          </button>

          <p className="text-center text-sm text-slate-500">
            <Link href="/login" className="text-blue-600 hover:underline">Back to login</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
