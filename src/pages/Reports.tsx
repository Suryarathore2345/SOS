import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { useLedgerData } from '../lib/useLedger';
import { useRole } from '../lib/useRole';
import { summarize } from '../lib/reports';
import { backupJson, deliver, membersCsv, slug, transactionsCsv, tripPdf, type ExportData } from '../lib/exporters';
import { formatDayShort, todayIST } from '../lib/format';
import { formatMoney } from '../lib/money';
import { btnGhost, card } from '../components/ui';
import { DailyBars, HBar } from '../components/Charts';

export function ReportsPage() {
  const { trip } = useCurrentTrip();
  const data = useLedgerData(trip?.id);
  const { memberId } = useRole(trip?.id);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  if (trip === undefined || (trip && data === undefined)) return null;
  const head = <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>;
  if (!trip || !data) return <section>{head}<p className="mt-4 text-ink-muted">Create a trip first. <Link to="/trips" className="underline">Go to trips</Link></p></section>;
  const today = todayIST(), cur = trip.currency, money = (n: number) => formatMoney(n, cur);
  const S = summarize(data.expenses, today), L = data.ledger;
  const isHolder = L.holder_id === memberId;
  const name = (id: string) => data.members.find((m) => m.id === id)?.full_name ?? '?';
  const color = (id: string) => data.categories.find((c) => c.id === id)?.color;
  const ex: ExportData = { trip, members: data.members, categories: data.categories, expenses: data.expenses, contributions: data.contributions, payouts: data.payouts, audit: data.audit, ledger: L };
  const base = `sos-${slug(trip.name)}`;
  const run = (label: string, fn: () => Promise<void>) => async () => {
    setBusy(label); setError('');
    try { await fn(); } catch { setError('Could not create the file. Please try again.'); } finally { setBusy(''); }
  };
  const csv = (s: string) => new Blob([s], { type: 'text/csv;charset=utf-8' });
  const budget = trip.budget_paise;

  return (
    <section>
      {head}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className={card}><p className="text-sm text-ink-muted">Total spent</p><p className="text-xl font-semibold tabular-nums">{money(S.total)}</p></div>
        <div className={card}><p className="text-sm text-ink-muted">Expenses</p><p className="text-xl font-semibold tabular-nums">{S.count}</p></div>
        <div className={card}><p className="text-sm text-ink-muted">Today</p><p className="text-xl font-semibold tabular-nums">{money(S.today)}</p></div>
        <div className={card}><p className="text-sm text-ink-muted">Pool balance</p><p className={`text-xl font-semibold tabular-nums ${L.pool_cash < 0 ? 'text-negative' : ''}`}>{money(L.pool_cash)}</p></div>
      </div>
      {budget != null && (
        <div className={`${card} mt-3`}>
          <p className="text-sm text-ink-muted">Budget {money(budget)}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"><div className={`h-full ${S.total > budget ? 'bg-negative' : 'bg-accent'}`} style={{ width: `${Math.min(100, (S.total / budget) * 100)}%` }} /></div>
          <p className={`mt-2 text-sm ${S.total > budget ? 'text-negative' : ''}`}>{S.total > budget ? `Over budget by ${money(S.total - budget)}` : `${money(budget - S.total)} left`}</p>
        </div>)}

      {S.count === 0 ? <p className="mt-6 text-ink-muted">Charts appear once expenses are added.</p> : (<>
        <h2 className="mt-8 text-lg font-semibold">Spending by category</h2>
        <HBar label="Spending by category" money={money} data={S.by_category.map((c) => ({ name: c.name, value: c.amount, color: color(c.id) }))} />
        <h2 className="mt-8 text-lg font-semibold">Daily spending</h2>
        <DailyBars label="Daily spending" money={money} data={S.by_day.map((d) => ({ label: formatDayShort(d.date), value: d.amount }))} />
        <h2 className="mt-8 text-lg font-semibold">Share of spending by member</h2>
        <HBar label="Share of spending by member" money={money} data={S.by_member.map((m) => ({ name: name(m.member_id), value: m.amount }))} />
      </>)}

      <h2 className="mt-8 text-lg font-semibold">Member summary</h2>
      <ul className="mt-2 space-y-2">{L.balances.filter((b) => {
        if (b.contributed + b.share + b.paid_personally + b.paid_out === 0) return false;
        if (isHolder) return true;
        return b.member_id === memberId || b.is_holder;
      }).map((b) => {
        const isMe = b.member_id === memberId;
        const label = isMe ? 'You' : name(b.member_id);
        const tag = b.is_holder ? ' (organizer)' : '';
        const status = b.is_holder
          ? (b.net ? `Own money ${money(b.net)}` : 'Settled')
          : b.net > 0 ? `Gets back ${money(b.net)}` : b.net < 0 ? `Owes ${money(-b.net)}` : 'Settled';
        return (
          <li key={b.member_id} className={`${card} ${isMe ? 'ring-1 ring-primary/30' : ''}`}>
            <div className="flex items-center justify-between gap-3"><p className="truncate font-medium">{label}{tag}</p>
              <p className={`text-sm font-semibold tabular-nums ${b.net > 0 ? 'text-positive' : b.net < 0 ? 'text-negative' : 'text-ink-muted'}`}>{status}</p></div>
            <p className="text-sm text-ink-muted">Gave {money(b.contributed)} · Share {money(b.share)}{b.paid_personally ? ` · Paid ${money(b.paid_personally)}` : ''}{b.paid_out ? ` · Received back ${money(b.paid_out)}` : ''}</p>
          </li>);
      })}</ul>

      <h2 className="mt-8 text-lg font-semibold">Export</h2>
      <p className="text-sm text-ink-muted">On a phone these open the share sheet, so you can send them on WhatsApp or save to Drive.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={!!busy} className={btnGhost} onClick={run('pdf', async () => deliver(await tripPdf(ex, today), `${base}-summary.pdf`))}>{busy === 'pdf' ? 'Preparing…' : 'PDF summary'}</button>
        <button type="button" disabled={!!busy} className={btnGhost} onClick={run('tx', async () => deliver(csv(transactionsCsv(ex)), `${base}-transactions.csv`))}>Transactions (CSV)</button>
        <button type="button" disabled={!!busy} className={btnGhost} onClick={run('mem', async () => deliver(csv(membersCsv(ex)), `${base}-members.csv`))}>Member balances (CSV)</button>
        <button type="button" disabled={!!busy} className={btnGhost} onClick={run('json', async () => deliver(new Blob([backupJson(ex)], { type: 'application/json' }), `${base}-backup.json`))}>Full backup (JSON)</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-negative">{error}</p>}
    </section>
  );
}
