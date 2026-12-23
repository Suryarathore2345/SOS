import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { MembersPanel } from '../components/MembersPanel';
import { CategoriesPanel } from '../components/CategoriesPanel';

export function TripManagePage() {
  const { trip } = useCurrentTrip();
  const [tab, setTab] = useState<'members' | 'categories'>('members');
  if (trip === undefined) return null;
  if (trip === null) return <Navigate to="/trips" replace />;
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h1 className="truncate text-2xl font-semibold tracking-tight">{trip.name}</h1>
        <Link to={`/trips/${trip.id}/edit`} className="shrink-0 text-sm underline">Edit trip</Link>
      </div>
      <div role="tablist" className="mt-4 grid grid-cols-2 rounded-xl bg-surface-2 p-1">
        {(['members', 'categories'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)}
            className={`h-10 rounded-lg text-sm font-medium ${tab === k ? 'bg-surface shadow-sm' : 'text-ink-muted'}`}>
            {k === 'members' ? 'Members' : 'Categories'}
          </button>
        ))}
      </div>
      <div className="mt-4">{tab === 'members' ? <MembersPanel tripId={trip.id} /> : <CategoriesPanel tripId={trip.id} />}</div>
    </section>
  );
}
