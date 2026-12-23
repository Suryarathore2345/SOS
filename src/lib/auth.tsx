import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { cacheSet, cacheGet } from './offlineCache';

interface AuthCtx {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  sendEmailCode: (email: string) => Promise<{ error: string | null }>;
  verifyEmailCode: (email: string, token: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const restoreFromCache = () => {
      const cached = cacheGet<{ user: User }>('auth.session');
      if (cached) setSession({ user: cached.user } as Session);
      setLoading(false);
    };

    if (!navigator.onLine) {
      restoreFromCache();
    } else {
      supabase.auth.getSession().then(({ data }) => {
        const s = data.session;
        if (s) {
          setSession(s);
          cacheSet('auth.session', { user: s.user });
          setLoading(false);
        } else if (!navigator.onLine) {
          restoreFromCache();
        } else {
          setSession(null);
          setLoading(false);
        }
      }).catch(() => {
        restoreFromCache();
      });
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (!s && !navigator.onLine) return;
      setSession(s);
      if (s) cacheSet('auth.session', { user: s.user });
      setLoading(false);
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && s) {
        supabase.rpc('claim_trip_memberships').then(() => {});
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
  };

  const sendEmailCode = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({ email });
    return { error: error?.message ?? null };
  };

  const verifyEmailCode = async (email: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    try { localStorage.removeItem('sos.cache.auth.session'); } catch { /* */ }
  };

  const user = session?.user ?? null;

  return (
    <Ctx.Provider value={{ user, session, loading, signInWithGoogle, sendEmailCode, verifyEmailCode, signOut }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
