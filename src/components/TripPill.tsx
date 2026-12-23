import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';

export function TripPill() {
  const { trip } = useCurrentTrip();
  return (
    <Link to="/trips" className="inline-flex h-9 max-w-[9rem] items-center truncate rounded-full bg-surface-2 px-3 text-sm font-medium md:max-w-none">
      {trip ? trip.name : 'No trip'}
    </Link>
  );
}
