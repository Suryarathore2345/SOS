import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { redeemInvite } from '../lib/repo';
import { btnPrimary, card } from '../components/ui';

export function JoinInvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'already'>('loading');
  const [error, setError] = useState('');
  const [_tripId, setTripId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user || !token) return;
    let cancelled = false;

    (async () => {
      try {
        const result = await redeemInvite(token);
        if (cancelled) return;
        if (result.already_member) {
          setStatus('already');
        } else {
          setStatus('success');
        }
        setTripId(result.trip_id ?? null);
      } catch (e) {
        if (cancelled) return;
        setStatus('error');
        setError(e instanceof Error ? e.message : 'Failed to join trip');
      }
    })();
    return () => { cancelled = true; };
  }, [authLoading, user, token]);

  if (authLoading) return null;

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-semibold">You've been invited!</h1>
        <p className="mt-2 text-ink-muted">Sign in to join this trip.</p>
        <p className="mt-4 text-sm text-ink-muted">After signing in, you'll be redirected back here.</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4">
      <div className={`${card} w-full max-w-sm text-center`}>
        {status === 'loading' && <p className="text-ink-muted">Joining trip...</p>}
        {status === 'success' && (
          <>
            <h1 className="text-xl font-semibold">You're in!</h1>
            <p className="mt-2 text-ink-muted">You've joined the trip.</p>
            <button onClick={() => navigate('/')} className={`${btnPrimary} mt-4`}>Go to trip</button>
          </>
        )}
        {status === 'already' && (
          <>
            <h1 className="text-xl font-semibold">Already a member</h1>
            <p className="mt-2 text-ink-muted">You're already part of this trip.</p>
            <button onClick={() => navigate('/')} className={`${btnPrimary} mt-4`}>Go to trip</button>
          </>
        )}
        {status === 'error' && (
          <>
            <h1 className="text-xl font-semibold text-negative">Couldn't join</h1>
            <p className="mt-2 text-ink-muted">{error}</p>
            <button onClick={() => navigate('/')} className={`${btnPrimary} mt-4`}>Go home</button>
          </>
        )}
      </div>
    </div>
  );
}
