'use client';

import { useState } from 'react';
import { ShieldCheck, ShieldOff } from 'lucide-react';

export default function AccountPage() {
  const [step, setStep] = useState<'idle' | 'scanning' | 'verifying' | 'done'>('idle');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleEnroll() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/account/mfa/enroll', { method: 'POST' });
      if (!res.ok) { setError('Failed to generate QR code.'); return; }
      const data = await res.json() as { qrDataUrl: string; secret: string };
      setQrDataUrl(data.qrDataUrl);
      setSecret(data.secret);
      setStep('scanning');
    } catch {
      setError('Could not reach server.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEnable() {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/account/mfa/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: code }),
      });
      if (!res.ok) { setError('Invalid code. Please try again.'); setCode(''); return; }
      setStep('done');
    } catch {
      setError('Could not reach server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-6 max-w-lg mx-auto">
      <h1 className="text-xl font-semibold text-slate-900 mb-1">Account Security</h1>
      <p className="text-sm text-slate-500 mb-8">Manage two-factor authentication for your account</p>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start gap-4">
          <div className="p-2 bg-blue-50 rounded-lg">
            <ShieldCheck size={20} className="text-blue-600" />
          </div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-slate-800">Two-Factor Authentication (TOTP)</h2>
            <p className="text-xs text-slate-500 mt-0.5">Use Google Authenticator or any TOTP app for an extra layer of security.</p>
          </div>
        </div>

        <div className="mt-6">
          {step === 'idle' && (
            <button
              onClick={handleEnroll}
              disabled={loading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
            >
              {loading ? 'Generating…' : 'Set up MFA'}
            </button>
          )}

          {step === 'scanning' && (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 font-medium">Step 1: Scan this QR code with Google Authenticator</p>
              {qrDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrDataUrl} alt="MFA QR code" className="w-40 h-40 border border-slate-200 rounded-lg" />
              )}
              <div>
                <p className="text-xs text-slate-500 mb-1">Or enter this key manually:</p>
                <code className="text-xs bg-slate-100 px-2 py-1 rounded font-mono break-all">{secret}</code>
              </div>
              <p className="text-sm text-slate-700 font-medium">Step 2: Enter the 6-digit code from the app to confirm</p>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-36 px-3 py-2 border border-slate-300 rounded-lg text-sm text-center tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="000000"
              />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <div className="flex gap-3">
                <button
                  onClick={handleEnable}
                  disabled={loading || code.length !== 6}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
                >
                  {loading ? 'Verifying…' : 'Activate MFA'}
                </button>
                <button
                  onClick={() => { setStep('idle'); setCode(''); setError(''); }}
                  className="px-4 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {step === 'done' && (
            <div className="flex items-center gap-3 text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-3">
              <ShieldCheck size={18} className="shrink-0" />
              <div>
                <p className="text-sm font-medium">MFA is now active</p>
                <p className="text-xs text-green-600 mt-0.5">You will be asked for a code on every sign in.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {step !== 'done' && (
        <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
          <ShieldOff size={13} />
          <span>MFA is currently not enabled on your account.</span>
        </div>
      )}
    </div>
  );
}
