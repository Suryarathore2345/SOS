import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Trip } from './db';

const KEY = 'sos.current_trip';
interface Value { trips: Trip[] | undefined; trip: Trip | null | undefined; setCurrentTripId: (id: string) => void }
const Ctx = createContext<Value | null>(null);

export function CurrentTripProvider({ children }: { children: ReactNode }) {
  const trips = useLiveQuery(async () => (await db.trips.toArray()).sort((a, b) => a.created_at.localeCompare(b.created_at)), []);
  const [id, setId] = useState<string | null>(() => { try { return localStorage.getItem(KEY); } catch { return null; } });
  const setCurrentTripId = useCallback((v: string) => { setId(v); try { localStorage.setItem(KEY, v); } catch { /* ignore */ } }, []);
  const trip = trips === undefined ? undefined : (trips.find((t) => t.id === id) ?? trips.find((t) => t.status === 'active') ?? null);
  const value = useMemo(() => ({ trips, trip, setCurrentTripId }), [trips, trip, setCurrentTripId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useCurrentTrip() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCurrentTrip must be used inside CurrentTripProvider');
  return c;
}
