import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { btnPrimary, btnGhost, inputCls } from '../components/ui';

const mark = `${import.meta.env.BASE_URL}logo-mark.png`;

export function SignInPage() {
  const { signInWithGoogle, sendEmailCode, verifyEmailCode } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'initial' | 'code'>('initial');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const handleSendCode = async () => {
    if (!email.trim()) return;
    setSending(true);
    setError('');
    const { error: e } = await sendEmailCode(email.trim());
    setSending(false);
    if (e) setError(e);
    else setStep('code');
  };

  const handleVerify = async () => {
    if (code.length !== 6) return;
    setSending(true);
    setError('');
    const { error: e } = await verifyEmailCode(email.trim(), code);
    setSending(false);
    if (e) setError(e);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4">
      <img src={mark} alt="SOS" width={96} height={96} className="h-24 w-24 rounded-full" />
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Welcome to SOS</h1>
      <p className="mt-2 text-center text-ink-muted">Every trip. Every rupee. Sorted.</p>

      <div className="mt-8 w-full max-w-sm space-y-4">
        <button onClick={signInWithGoogle} className={`${btnPrimary} w-full gap-3`}>
          <svg viewBox="0 0 24 24" width="20" height="20" className="shrink-0">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84z"/>
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
          </svg>
          Sign in with Google
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-line" />
          <span className="text-sm text-ink-muted">or</span>
          <div className="h-px flex-1 bg-line" />
        </div>

        {step === 'initial' ? (
          <>
            <input type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendCode()} className={inputCls} />
            <button onClick={handleSendCode} disabled={sending || !email.trim()} className={`${btnGhost} w-full`}>
              {sending ? 'Sending...' : 'Send sign-in code'}
            </button>
          </>
        ) : (
          <>
            <p className="text-center text-sm text-ink-muted">We sent a 6-digit code to <strong>{email}</strong></p>
            <input type="text" inputMode="numeric" maxLength={6} placeholder="Enter 6-digit code" value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
              className={`${inputCls} text-center text-2xl tracking-[0.5em]`} autoFocus />
            <button onClick={handleVerify} disabled={sending || code.length !== 6} className={`${btnPrimary} w-full`}>
              {sending ? 'Verifying...' : 'Verify code'}
            </button>
            <button onClick={() => { setStep('initial'); setCode(''); setError(''); }} className="w-full text-center text-sm text-ink-muted underline">
              Use a different email
            </button>
          </>
        )}

        {error && <p className="text-center text-sm text-negative">{error}</p>}
      </div>
    </div>
  );
}
