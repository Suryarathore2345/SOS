import { Link, useNavigate } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { setTripStatus, type Trip } from '../lib/repo';
import { useRole } from '../lib/useRole';
import { formatDateRange } from '../lib/format';
import { btnGhost, btnPrimary, card } from '../components/ui';

function TripRow({ t, isCurrent }: { t: Trip; isCurrent: boolean }) {
  const { setCurrentTripId, refresh } = useCurrentTrip();
  const { role } = useRole(t.id);
  const isOrganizer = role === 'organizer';
  const nav = useNavigate();
  return (
    <li className={card}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold">{t.name}</p>
          <p className="text-sm text-ink-muted">{[t.destination, formatDateRange(t.start_date, t.end_date)].filter(Boolean).join(' · ')}</p>
        </div>
        {isCurrent && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-1 text-xs font-medium">Current</span>}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {!isCurrent && <button type="button" className={btnGhost} onClick={() => { setCurrentTripId(t.id); nav('/'); }}>Switch to this trip</button>}
        {isCurrent && <Link to="/trip" className={btnGhost}>Members and categories</Link>}
        {isOrganizer && <Link to={`/trips/${t.id}/edit`} className={btnGhost}>Edit</Link>}
        {isOrganizer && (
          <button type="button" className={btnGhost} onClick={async () => { await setTripStatus(t.id, t.status === 'active' ? 'closed' : 'active'); refresh(); }}>
            {t.status === 'active' ? 'Close trip' : 'Reopen trip'}
          </button>
        )}
      </div>
    </li>
  );
}

export function TripsPage() {
  const { trips, trip } = useCurrentTrip();
  if (!trips) return null;
  const active = trips.filter((t) => t.status === 'active');
  const closed = trips.filter((t) => t.status === 'closed');
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Trips</h1>
        <Link to="/trips/new" className={btnPrimary}>New trip</Link>
      </div>
      {trips.length === 0 && <p className="mt-6 text-ink-muted">No trips yet. Create one to get started.</p>}
      {active.length > 0 && <ul className="mt-4 space-y-3">{active.map((t) => <TripRow key={t.id} t={t} isCurrent={t.id === trip?.id} />)}</ul>}
      {closed.length > 0 && (<>
        <h2 className="mt-8 text-lg font-semibold">Closed trips</h2>
        <p className="text-sm text-ink-muted">Their expenses, settlements and history are kept.</p>
        <ul className="mt-3 space-y-3">{closed.map((t) => <TripRow key={t.id} t={t} isCurrent={t.id === trip?.id} />)}</ul>
      </>)}
    </section>
  );
}
