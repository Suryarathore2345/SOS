import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Paperclip } from 'lucide-react';
import { useCurrentTrip } from '../lib/currentTrip';
import { db, deleteContribution, deleteExpense, deletePayout, type Contribution, type Expense, type Payout } from '../lib/db';
import { formatDate } from '../lib/format';
import { formatMoney } from '../lib/money';
import { CategoryIcon } from '../lib/icons';
import { btnGhost, card, inputCls } from '../components/ui';

type Row = { kind: 'expense'; e: Expense; date: string; at: string } | { kind: 'contribution'; c: Contribution; date: string; at: string } | { kind: 'payout'; p: Payout; date: string; at: string };

export function HistoryPage() {
  const { trip } = useCurrentTrip();
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const data = useLiveQuery(async () => {
    if (!trip) return null;
    const id = trip.id;
    const [exp, con, pay, mem, cat] = await Promise.all([
      db.expenses.where('trip_id').equals(id).toArray(), db.contributions.where('trip_id').equals(id).toArray(),
      db.payouts.where('trip_id').equals(id).toArray(), db.members.where('trip_id').equals(id).toArray(), db.categories.where('trip_id').equals(id).toArray(),
    ]);
    return { exp, con, pay, mem, cat };
  }, [trip?.id]);
  const [f, setF] = useState({ q: '', from: '', to: '', category: '', member: '', type: 'all' });
  const [open, setOpen] = useState(false);
  if (trip === undefined || (trip && !data)) return null;
  if (trip === null || !data) return <section><h1 className="text-2xl font-semibold tracking-tight">History</h1><p className="mt-4 text-ink-muted">Create a trip to see its transactions. <Link to="/trips" className="underline">Go to trips</Link></p></section>;

  const name = (id: string) => data.mem.find((m) => m.id === id)?.full_name ?? '?';
  const activeCount = data.mem.filter((m) => m.status === 'active').length;
  const rows: Row[] = [
    ...data.exp.filter((e) => !e.is_deleted).map((e): Row => ({ kind: 'expense', e, date: e.expense_date, at: e.created_at })),
    ...data.con.filter((c) => !c.is_deleted).map((c): Row => ({ kind: 'contribution', c, date: c.contribution_date, at: c.created_at })),
    ...data.pay.filter((p) => !p.is_deleted).map((p): Row => ({ kind: 'payout', p, date: p.payout_date, at: p.created_at })),
  ].filter((r) => {
    if (f.type !== 'all' && r.kind !== f.type) return false;
    if (f.from && r.date < f.from) return false;
    if (f.to && r.date > f.to) return false;
    if (r.kind === 'expense') {
      if (f.category && r.e.category_id !== f.category) return false;
      if (f.member && !r.e.payers.some((p) => p.member_id === f.member) && !r.e.splits.some((s) => s.member_id === f.member)) return false;
      return !f.q || `${r.e.title} ${r.e.notes} ${r.e.category_name}`.toLowerCase().includes(f.q.toLowerCase());
    }
    const m = r.kind === 'contribution' ? r.c : r.p;
    if (f.category || (f.member && m.member_id !== f.member)) return false;
    return !f.q || `${r.kind === 'payout' ? 'paid out' : 'money received'} ${name(m.member_id)}`.toLowerCase().includes(f.q.toLowerCase());
  }).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const cur = trip.currency, closed = trip.status === 'closed';
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <Link to="/received" className={btnGhost}>Money received</Link>
      </div>
      {notice && <p role="status" className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">{notice}</p>}
      <div className="mt-4 flex gap-2">
        <input className={inputCls} type="search" placeholder="Search" aria-label="Search" value={f.q} onChange={set('q')} />
        <button type="button" className={btnGhost} aria-expanded={open} onClick={() => setOpen(!open)}>Filters</button>
      </div>
      {open && (
        <div className={`${card} mt-2 grid gap-3 sm:grid-cols-2`}>
          <select className={inputCls} aria-label="Type" value={f.type} onChange={set('type')}><option value="all">All types</option><option value="expense">Expenses</option><option value="contribution">Money received</option><option value="payout">Paid out</option></select>
          <select className={inputCls} aria-label="Category" value={f.category} onChange={set('category')}><option value="">All categories</option>{data.cat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className={inputCls} aria-label="Member" value={f.member} onChange={set('member')}><option value="">All members</option>{data.mem.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
          <div className="grid grid-cols-2 gap-2"><input type="date" className={inputCls} aria-label="From date" value={f.from} onChange={set('from')} /><input type="date" className={inputCls} aria-label="To date" value={f.to} onChange={set('to')} /></div>
        </div>)}
      {rows.length === 0 && <p className="mt-6 text-ink-muted">Nothing here yet. Use the Add expense button to record the first one.</p>}
      <ul className="mt-4 space-y-3">{rows.map((r) => {
        if (r.kind !== 'expense') {
          const m = r.kind === 'contribution' ? r.c : r.p, isIn = r.kind === 'contribution';
          const base = isIn ? 'received' : 'payout';
          return (
            <li key={m.id} className={card}>
              <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{isIn ? `Money received from ${name(m.member_id)}` : `Paid out to ${name(m.member_id)}`}</p><p className="text-sm text-ink-muted">{isIn ? 'Money received' : 'Paid out'} · {formatDate(r.date)} · {m.payment_mode === 'upi' ? 'UPI' : 'Cash'}</p></div>
                <p className={`font-semibold tabular-nums ${isIn ? 'text-positive' : ''}`}>{isIn ? '+' : '−'}{formatMoney(m.amount_paise, cur)}</p></div>
              {!closed && <div className="mt-3 flex flex-wrap gap-2"><Link className={btnGhost} to={`/${base}/${m.id}/edit`}>Edit</Link><Link className={btnGhost} to={`/${base}?duplicate=${m.id}`}>Duplicate</Link>
                <button type="button" className={btnGhost} onClick={() => window.confirm('Delete this entry? It stays in the audit history.') && (isIn ? deleteContribution(m.id) : deletePayout(m.id))}>Delete</button></div>}
            </li>);
        }
        const e = r.e;
        const cat = data.cat.find((x) => x.id === e.category_id);
        const who = e.splits.length === activeCount ? `Everyone (${activeCount})` : `${e.splits.slice(0, 3).map((s) => name(s.member_id)).join(', ')}${e.splits.length > 3 ? ` +${e.splits.length - 3}` : ''}`;
        return (
          <li key={e.id} className={card}>
            <div className="flex items-start gap-3">
              <CategoryIcon name={cat?.icon ?? 'tag'} color={cat?.color ?? '#6B7C8C'} />
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{e.title} {e.receipt_blob && <Paperclip size={14} className="inline" aria-label="Has receipt" />}</p>
                <p className="text-sm text-ink-muted">{e.category_name} · {formatDate(r.date)} · {e.payment_mode === 'upi' ? 'UPI' : 'Cash'}</p>
                <p className="text-sm text-ink-muted">Paid by {name(e.payers[0]?.member_id ?? '')} · Split: {who}</p></div>
              <p className="font-semibold tabular-nums">{formatMoney(e.amount_paise, cur)}</p>
            </div>
            {!closed && <div className="mt-3 flex flex-wrap gap-2"><Link className={btnGhost} to={`/expense/${e.id}/edit`}>Edit</Link><Link className={btnGhost} to={`/add?duplicate=${e.id}`}>Duplicate</Link>
              <button type="button" className={btnGhost} onClick={() => window.confirm('Delete this expense? It stays in the audit history.') && deleteExpense(e.id)}>Delete</button></div>}
          </li>);
      })}</ul>
    </section>
  );
}
