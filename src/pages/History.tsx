import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Paperclip } from 'lucide-react';
import { useCurrentTrip } from '../lib/currentTrip';
import { useLedgerData } from '../lib/useLedger';
import { useRole } from '../lib/useRole';
import { deleteContribution, deleteExpense, deletePayout } from '../lib/repo';
import { formatDate } from '../lib/format';
import { formatMoney } from '../lib/money';
import { CategoryIcon } from '../lib/icons';
import { btnGhost, card, inputCls } from '../components/ui';
import type { Contribution, Expense, Payout } from '../lib/db';

type Row = { kind: 'expense'; e: Expense; date: string; at: string } | { kind: 'contribution'; c: Contribution; date: string; at: string } | { kind: 'payout'; p: Payout; date: string; at: string };

export function HistoryPage() {
  const { trip } = useCurrentTrip();
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const data = useLedgerData(trip?.id);
  const { memberId } = useRole(trip?.id);
  const [f, setF] = useState({ q: '', from: '', to: '', category: '', member: '', type: 'all' });
  const [open, setOpen] = useState(false);
  if (trip === undefined || (trip && data === undefined)) return null;
  if (trip === null || !data) return <section><h1 className="text-2xl font-semibold tracking-tight">History</h1><p className="mt-4 text-ink-muted">Create a trip to see its transactions. <Link to="/trips" className="underline">Go to trips</Link></p></section>;

  const { members: mem, expenses: exp, contributions: con, payouts: pay, categories: cat, ledger: L } = data;
  const name = (id: string) => mem.find((m) => m.id === id)?.full_name ?? '?';
  const isHolder = L.holder_id === memberId;
  const holderName = name(L.holder_id ?? '');
  const activeCount = mem.filter((m) => m.status === 'active').length;
  const rows: Row[] = [
    ...exp.filter((e) => !e.is_deleted).map((e): Row => ({ kind: 'expense', e, date: e.expense_date, at: e.created_at })),
    ...con.filter((c) => !c.is_deleted).map((c): Row => ({ kind: 'contribution', c, date: c.contribution_date, at: c.created_at })),
    ...pay.filter((p) => !p.is_deleted).map((p): Row => ({ kind: 'payout', p, date: p.payout_date, at: p.created_at })),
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
          <select className={inputCls} aria-label="Category" value={f.category} onChange={set('category')}><option value="">All categories</option>{cat.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className={inputCls} aria-label="Member" value={f.member} onChange={set('member')}><option value="">All members</option>{mem.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
          <div className="grid grid-cols-2 gap-2"><input type="date" className={inputCls} aria-label="From date" value={f.from} onChange={set('from')} /><input type="date" className={inputCls} aria-label="To date" value={f.to} onChange={set('to')} /></div>
        </div>)}
      {rows.length === 0 && <p className="mt-6 text-ink-muted">Nothing here yet. Use the Add expense button to record the first one.</p>}
      <ul className="mt-4 space-y-3">{rows.map((r) => {
        if (r.kind !== 'expense') {
          const m = r.kind === 'contribution' ? r.c : r.p, isIn = r.kind === 'contribution';
          const base = isIn ? 'received' : 'payout';
          const isMe = m.member_id === memberId;

          let title: string;
          if (isIn) {
            title = isHolder ? `${name(m.member_id)} paid you` : isMe ? `You paid ${holderName}` : `${name(m.member_id)} paid ${holderName}`;
          } else {
            title = isHolder ? `You paid ${name(m.member_id)}` : isMe ? `${holderName} paid you back` : `${holderName} paid ${name(m.member_id)}`;
          }

          return (
            <li key={m.id} className={card}>
              <div className="flex items-start justify-between gap-3"><div><p className="font-medium">{title}</p><p className="text-sm text-ink-muted">{formatDate(r.date)} \u00b7 {m.payment_mode === 'upi' ? 'UPI' : 'Cash'}</p></div>
                <p className={`font-semibold tabular-nums ${isIn && isHolder ? 'text-positive' : !isIn && isMe ? 'text-positive' : ''}`}>{formatMoney(m.amount_paise, cur)}</p></div>
              {!closed && isHolder && <div className="mt-3 flex flex-wrap gap-2"><Link className={btnGhost} to={`/${base}/${m.id}/edit`}>Edit</Link><Link className={btnGhost} to={`/${base}?duplicate=${m.id}`}>Duplicate</Link>
                <button type="button" className={btnGhost} onClick={() => window.confirm('Delete this entry? It stays in the audit history.') && (isIn ? deleteContribution(m.id) : deletePayout(m.id))}>Delete</button></div>}
            </li>);
        }
        const e = r.e;
        const catObj = cat.find((x) => x.id === e.category_id);
        const mySplit = memberId ? e.splits.find(s => s.member_id === memberId) : null;
        const iPaid = memberId ? e.payers.find(p => p.member_id === memberId) : null;
        const who = e.splits.length === activeCount ? `Everyone (${activeCount})` : `${e.splits.slice(0, 3).map((s) => s.member_id === memberId ? 'You' : name(s.member_id)).join(', ')}${e.splits.length > 3 ? ` +${e.splits.length - 3}` : ''}`;
        const paidAmt = iPaid ? iPaid.amount_paise : 0;
        const shareAmt = mySplit ? mySplit.amount_paise : 0;
        let impact = '';
        let impactCls = '';
        if (iPaid && mySplit) {
          const diff = paidAmt - shareAmt;
          if (diff > 0) { impact = `You paid ${formatMoney(paidAmt, cur)}, your share ${formatMoney(shareAmt, cur)} \u00b7 You get back ${formatMoney(diff, cur)}`; impactCls = 'text-positive'; }
          else if (diff < 0) { impact = `You paid ${formatMoney(paidAmt, cur)}, your share ${formatMoney(shareAmt, cur)} \u00b7 You owe ${formatMoney(-diff, cur)}`; impactCls = 'text-negative'; }
          else { impact = `You paid ${formatMoney(paidAmt, cur)} \u00b7 Exact share`; impactCls = 'text-ink-muted'; }
        } else if (iPaid) {
          impact = `You paid ${formatMoney(paidAmt, cur)} for ${e.splits.map(s => name(s.member_id)).join(', ')}`;
          impactCls = 'text-positive';
        } else if (mySplit) {
          impact = `Your share: ${formatMoney(shareAmt, cur)} \u00b7 Paid by ${name(e.payers[0]?.member_id ?? '')}`;
          impactCls = 'text-negative';
        }
        return (
          <li key={e.id} className={card}>
            <div className="flex items-start gap-3">
              <CategoryIcon name={catObj?.icon ?? 'tag'} color={catObj?.color ?? '#6B7C8C'} />
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{e.title} {e.receipt_blob && <Paperclip size={14} className="inline" aria-label="Has receipt" />}</p>
                <p className="text-sm text-ink-muted">{e.category_name} \u00b7 {formatDate(r.date)} \u00b7 {e.payment_mode === 'upi' ? 'UPI' : 'Cash'}</p>
                <p className="text-sm text-ink-muted">Split: {who}</p>
                {impact && <p className={`text-sm font-medium ${impactCls}`}>{impact}</p>}</div>
              <p className="font-semibold tabular-nums">{formatMoney(e.amount_paise, cur)}</p>
            </div>
            {!closed && isHolder && <div className="mt-3 flex flex-wrap gap-2"><Link className={btnGhost} to={`/expense/${e.id}/edit`}>Edit</Link><Link className={btnGhost} to={`/add?duplicate=${e.id}`}>Duplicate</Link>
              <button type="button" className={btnGhost} onClick={() => window.confirm('Delete this expense? It stays in the audit history.') && deleteExpense(e.id)}>Delete</button></div>}
          </li>);
      })}</ul>
    </section>
  );
}
