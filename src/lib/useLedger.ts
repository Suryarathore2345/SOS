import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { computeLedger } from './ledger';

export function useLedgerData(tripId?: string) {
  return useLiveQuery(async () => {
    if (!tripId) return null;
    const [members, expenses, contributions, payouts, audit, categories] = await Promise.all([
      db.members.where('trip_id').equals(tripId).toArray(),
      db.expenses.where('trip_id').equals(tripId).toArray(),
      db.contributions.where('trip_id').equals(tripId).toArray(),
      db.payouts.where('trip_id').equals(tripId).toArray(),
      db.audit_logs.where('trip_id').equals(tripId).toArray(),
      db.categories.where('trip_id').equals(tripId).toArray(),
    ]);
    return { members, expenses, contributions, payouts, audit, categories, ledger: computeLedger(members, expenses, contributions, payouts) };
  }, [tripId]);
}
