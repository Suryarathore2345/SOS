import { useEffect, useState } from 'react';
import { useAuth } from './auth';
import { fetchMyMembership, type Role } from './repo';

export function useRole(tripId?: string): { role: Role | null; memberId: string | null; loading: boolean } {
  const { user } = useAuth();
  const [role, setRole] = useState<Role | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!tripId || !user) { setRole(null); setMemberId(null); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    fetchMyMembership(tripId, user.id).then(m => {
      if (cancelled) return;
      setRole(m?.role ?? null);
      setMemberId(m?.id ?? null);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [tripId, user?.id]);

  return { role, memberId, loading };
}
