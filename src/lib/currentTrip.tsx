import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchMyTrips, type Trip } from './repo';
import { useAuth } from './auth';
import { fetchWithCache, cacheGet } from './offlineCache';

const KEY = 'sos.current_trip';
const TRIPS_CACHE_PREFIX = 'trips.';
interface Value { trips: Trip[] | undefined; trip: Trip | null | undefined; setCurrentTripId: (id: string) => void; refresh: () => void }
const Ctx = createContext<Value | null>(null);

export function CurrentTripProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [trips, setTrips] = useState<Trip[] | undefined>(undefined);
  const [id, setId] = useState<string | null>(() => { try { return localStorage.getItem(KEY); } catch { return null; } });

  const refresh = useCallback(async () => {
    if (!user) {
      if (!navigator.onLine) {
        // Offline without auth — try to find ANY cached trips
        const keys = Object.keys(localStorage).filter(k => k.startsWith('sos.cache.' + TRIPS_CACHE_PREFIX));
        for (const k of keys) {
          const cached = cacheGet<Trip[]>(k.replace('sos.cache.', ''));
          if (cached?.length) { setTrips(cached); return; }
        }
      }
      setTrips([]);
      return;
    }
    try {
      const data = await fetchWithCache(`trips.${user.id}`, fetchMyTrips);
      setTrips(data);
    } catch {
      setTrips([]);
    }
  }, [user?.id]);

  useEffect(() => { refresh(); }, [refresh]);

  const setCurrentTripId = useCallback((v: string) => { setId(v); try { localStorage.setItem(KEY, v); } catch { /* ignore */ } }, []);
  const trip = trips === undefined ? undefined : (trips.find((t) => t.id === id) ?? trips.find((t) => t.status === 'active') ?? null);
  const value = useMemo(() => ({ trips, trip, setCurrentTripId, refresh }), [trips, trip, setCurrentTripId, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCurrentTrip() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCurrentTrip must be used inside CurrentTripProvider');
  return c;
}
