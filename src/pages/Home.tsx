import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { formatDate, formatDateRange, todayIST } from '../lib/format';
import { formatMoney } from '../lib/money';
import { summarize } from '../lib/reports';
import { useLedgerData } from '../lib/useLedger';
import { btnGhost, btnPrimary, card } from '../components/ui';

const mark = `${import.meta.env.BASE_URL}logo-mark.png`;

export function Home() {
  const { trip } = useCurrentTrip();
  const d = useLedgerData(trip?.id);
  if (trip === undefined) return null;
  if (trip === null) {
    return (
      <section className="flex flex-col items-center py-10 text-center">
        <img src={mark} alt="SOS" width={128} height={128} className="h-32 w-32 rounded-full" />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">No trips yet</h1>
        <p className="mt-2 max-w-sm text-ink-muted">Every trip. Every rupee. Sorted. Create a trip to start tracking money and expenses.</p>
        <Link to="/trips/new" className={`${btnPrimary} mt-6`}>Create your first trip</Link>
        <Link to="/design" className="mt-3 inline-flex h-11 items-center px-4 text-sm text-ink-muted underline">Preview colours and theme</Link>
      </section>
    );
  }
  const money = (n: number) => formatMoney(n, trip.currency);
  const S = d ? summarize(d.expenses, todayIST()) : null, L = d?.ledger;
  const name = (id: string) => d?.members.find((m) => m.id === id)?.full_name ?? '?';
  const budget = trip.budget_paise;
  const recent = d ? [
    ...d.expenses.filter((e) => !e.is_deleted).map((e) => ({ id: e.id, at: e.created_at, date: e.expense_date, text: e.title, sub: `Paid by ${name(e.payers[0]?.member_id ?? '')}`, amt: money(e.amount_paise), cls: '' })),
    ...d.contributions.filter((c) => !c.is_deleted).map((c) => ({ id: c.id, at: c.created_at, date: c.contribution_date, text: `Money received from ${name(c.member_id)}`, sub: '', amt: `+${money(c.amount_paise)}`, cls: 'text-positive' })),
    ...d.payouts.filter((p) => !p.is_deleted).map((p) => ({ id: p.id, at: p.created_at, date: p.payout_date, text: `Paid out to ${name(p.member_id)}`, sub: '', amt: `−${money(p.amount_paise)}`, cls: '' })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 5) : [];
  return (
    <section>
      <div className={card}>
        <p className="text-sm text-ink-muted">{trip.status === 'closed' ? 'Closed trip' : 'Current trip'}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{trip.name}</h1>
        <p className="mt-1 text-ink-muted">{[trip.destination, formatDateRange(trip.start_date, trip.end_date)].filter(Boolean).join(' · ')}</p>
        <p className="mt-2 text-sm">{d ? d.members.filter((m) => m.status === 'active').length : 0} active members</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/received" className={btnGhost}>Add money received</Link>
          <Link to="/trip" className={btnGhost}>Members and categories</Link>
          <Link to={`/trips/${trip.id}/edit`} className={btnGhost}>Edit trip</Link>
        </div>
      </div>
      {S && L && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className={card}><p className="text-sm text-ink-muted">Total spent</p><p className="text-xl font-semibold tabular-nums">{money(S.total)}</p></div>
          <div className={card}><p className="text-sm text-ink-muted">Today</p><p className="text-xl font-semibold tabular-nums">{money(S.today)}</p></div>
          <Link to="/settle" className={card}><p className="text-sm text-ink-muted">Pool balance</p><p className={`text-xl font-semibold tabular-nums ${L.pool_cash < 0 ? 'text-negative' : ''}`}>{money(L.pool_cash)}</p></Link>
          <div className={card}>
            <p className="text-sm text-ink-muted">{budget == null ? 'Budget' : S.total > budget ? 'Over budget by' : 'Budget left'}</p>
            <p className={`text-xl font-semibold tabular-nums ${budget != null && S.total > budget ? 'text-negative' : ''}`}>{budget == null ? 'Not set' : money(Math.abs(budget - S.total))}</p>
          </div>
        </div>)}
      <div className="mt-6 flex items-center justify-between"><h2 className="text-lg font-semibold">Recent activity</h2><Link to="/history" className="text-sm underline">See all</Link></div>
      {recent.length === 0 ? <p className="mt-2 text-ink-muted">Nothing yet. Tap Add expense to record the first one.</p> : (
        <ul className="mt-2 space-y-2">{recent.map((r) => (
          <li key={r.id} className={`${card} flex items-center justify-between gap-3`}>
            <div className="min-w-0"><p className="truncate font-medium">{r.text}</p><p className="text-sm text-ink-muted">{formatDate(r.date)}{r.sub && ` · ${r.sub}`}</p></div>
            <p className={`shrink-0 font-semibold tabular-nums ${r.cls}`}>{r.amt}</p>
          </li>))}</ul>)}
    </section>
  );
}
