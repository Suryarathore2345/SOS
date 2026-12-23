import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { formatDate, formatDateRange, todayIST } from '../lib/format';
import { formatMoney } from '../lib/money';
import { summarize } from '../lib/reports';
import { useLedgerData } from '../lib/useLedger';
import { useRole } from '../lib/useRole';
import { btnGhost, btnPrimary, card } from '../components/ui';
import type { MemberBalance } from '../lib/ledger';

const mark = `${import.meta.env.BASE_URL}logo-mark.png`;

type Row = { id: string; at: string; date: string; text: string; sub: string; amt: string; cls: string };

function buildRecentActivity(
  d: { expenses: { id: string; is_deleted: boolean; created_at: string; expense_date: string; title: string; amount_paise: number; payers: { member_id: string; amount_paise: number }[]; splits: { member_id: string; amount_paise: number }[]; category_name: string | null }[]; contributions: { id: string; is_deleted: boolean; created_at: string; contribution_date: string; member_id: string; amount_paise: number }[]; payouts: { id: string; is_deleted: boolean; created_at: string; payout_date: string; member_id: string; amount_paise: number }[] },
  myId: string, isHolder: boolean, holderName: string,
  nameFn: (id: string) => string, money: (n: number) => string,
): Row[] {
  const rows: Row[] = [];

  for (const e of d.expenses.filter(x => !x.is_deleted)) {
    const mySplit = e.splits.find(s => s.member_id === myId);
    const iPaid = e.payers.find(p => p.member_id === myId);
    if (isHolder) {
      rows.push({ id: e.id, at: e.created_at, date: e.expense_date, text: e.title, sub: e.category_name ?? '', amt: money(e.amount_paise), cls: '' });
    } else if (mySplit || iPaid) {
      const sub = iPaid ? `You paid ${money(iPaid.amount_paise)}` : (e.category_name ?? '');
      const shareAmt = mySplit ? mySplit.amount_paise : 0;
      rows.push({ id: e.id, at: e.created_at, date: e.expense_date, text: e.title, sub, amt: shareAmt ? `Your share ${money(shareAmt)}` : '', cls: '' });
    }
  }

  for (const c of d.contributions.filter(x => !x.is_deleted)) {
    if (c.member_id === myId) {
      rows.push({ id: c.id, at: c.created_at, date: c.contribution_date, text: `You paid ${holderName}`, sub: '', amt: money(c.amount_paise), cls: '' });
    } else if (isHolder) {
      rows.push({ id: c.id, at: c.created_at, date: c.contribution_date, text: `${nameFn(c.member_id)} paid you`, sub: '', amt: `+${money(c.amount_paise)}`, cls: 'text-positive' });
    }
  }

  for (const p of d.payouts.filter(x => !x.is_deleted)) {
    if (p.member_id === myId) {
      rows.push({ id: p.id, at: p.created_at, date: p.payout_date, text: `${holderName} paid you back`, sub: '', amt: `+${money(p.amount_paise)}`, cls: 'text-positive' });
    } else if (isHolder) {
      rows.push({ id: p.id, at: p.created_at, date: p.payout_date, text: `You paid ${nameFn(p.member_id)}`, sub: '', amt: `−${money(p.amount_paise)}`, cls: '' });
    }
  }

  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)).slice(0, 8);
}

export function Home() {
  const { trip } = useCurrentTrip();
  const d = useLedgerData(trip?.id);
  const { memberId, role } = useRole(trip?.id);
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
  const isHolder = L?.holder_id === memberId;
  const holderName = L ? name(L.holder_id ?? '') : '';
  const recent = d && memberId ? buildRecentActivity(d, memberId, isHolder, holderName, name, money) : [];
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
      {d && L && memberId && <MySummary bal={L.balances.find(b => b.member_id === memberId)} holderId={L.holder_id} holderName={name(L.holder_id ?? '')} isHolder={L.holder_id === memberId} money={money} role={role} owes={L.owes} due={L.due} myId={memberId} nameFn={name} />}
      <div className="mt-6 flex items-center justify-between"><h2 className="text-lg font-semibold">Recent activity</h2><Link to="/history" className="text-sm underline">See all</Link></div>
      {recent.length === 0 ? <p className="mt-2 text-ink-muted">Nothing yet. Tap Add expense to record the first one.</p> : (
        <RecentList items={recent} />)}
    </section>
  );
}

function RecentList({ items }: { items: Row[] }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <ul className="mt-2 space-y-2">{items.map((r) => {
      const open = expanded === r.id;
      return (
        <li key={r.id} className={`${card} cursor-pointer`} onClick={() => setExpanded(open ? null : r.id)}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className={`font-medium ${open ? '' : 'truncate'}`}>{r.text}</p>
              <p className={`text-sm text-ink-muted ${open ? '' : 'truncate'}`}>{formatDate(r.date)}{r.sub && ` \u00b7 ${r.sub}`}</p>
            </div>
            <p className={`shrink-0 font-semibold tabular-nums ${r.cls}`}>{r.amt}</p>
          </div>
        </li>);
    })}</ul>
  );
}

interface MySummaryProps {
  bal: MemberBalance | undefined; holderId: string | null; holderName: string;
  isHolder: boolean; money: (n: number) => string; role: string | null;
  owes: { member_id: string; amount_paise: number }[];
  due: { member_id: string; amount_paise: number }[];
  myId: string; nameFn: (id: string) => string;
}

function MySummary({ bal, holderName, isHolder, money, owes, due, myId, nameFn }: MySummaryProps) {
  if (!bal) return null;

  const myOwe = owes.find(o => o.member_id === myId);
  const myDue = due.find(d => d.member_id === myId);

  return (
    <div className="mt-6">
      <h2 className="text-lg font-semibold">My summary</h2>
      <div className="mt-2 space-y-2">
        {/* Contribution to pool */}
        {bal.contributed > 0 && (
          <div className={`${card} flex items-center justify-between`}>
            <p className="text-sm text-ink-muted">{isHolder ? 'You collected (pool)' : `You paid to ${holderName}`}</p>
            <p className="font-semibold tabular-nums text-positive">{money(bal.contributed)}</p>
          </div>
        )}

        {/* Personal spending */}
        {bal.paid_personally > 0 && !isHolder && (
          <div className={`${card} flex items-center justify-between`}>
            <p className="text-sm text-ink-muted">You paid for expenses directly</p>
            <p className="font-semibold tabular-nums">{money(bal.paid_personally)}</p>
          </div>
        )}

        {/* Your share of expenses */}
        <div className={`${card} flex items-center justify-between`}>
          <p className="text-sm text-ink-muted">Your share of expenses</p>
          <p className="font-semibold tabular-nums">{money(bal.share)}</p>
        </div>

        {/* Payouts received */}
        {bal.paid_out > 0 && (
          <div className={`${card} flex items-center justify-between`}>
            <p className="text-sm text-ink-muted">{isHolder ? 'You paid out' : 'You received back'}</p>
            <p className="font-semibold tabular-nums">{money(bal.paid_out)}</p>
          </div>
        )}

        {/* Net status */}
        <div className={`${card} border-2 ${myOwe ? 'border-red-200 dark:border-red-900' : myDue ? 'border-green-200 dark:border-green-900' : 'border-line'}`}>
          {isHolder ? (
            <div>
              <p className="text-sm text-ink-muted">Pool status</p>
              {owes.length > 0 && (
                <div className="mt-2 space-y-1">
                  <p className="text-xs font-medium text-ink-muted">Still owe you:</p>
                  {owes.map(o => (
                    <div key={o.member_id} className="flex justify-between text-sm">
                      <span>{nameFn(o.member_id)}</span>
                      <span className="font-semibold tabular-nums text-negative">{money(o.amount_paise)}</span>
                    </div>
                  ))}
                </div>
              )}
              {due.length > 0 && (
                <div className="mt-2 space-y-1">
                  <p className="text-xs font-medium text-ink-muted">You owe back:</p>
                  {due.map(d => (
                    <div key={d.member_id} className="flex justify-between text-sm">
                      <span>{nameFn(d.member_id)}</span>
                      <span className="font-semibold tabular-nums text-positive">{money(d.amount_paise)}</span>
                    </div>
                  ))}
                </div>
              )}
              {owes.length === 0 && due.length === 0 && <p className="mt-1 text-sm text-positive font-semibold">All settled!</p>}
            </div>
          ) : myOwe ? (
            <div className="flex items-center justify-between">
              <p className="text-sm">You owe <span className="font-medium">{holderName}</span></p>
              <p className="text-lg font-bold tabular-nums text-negative">{money(myOwe.amount_paise)}</p>
            </div>
          ) : myDue ? (
            <div className="flex items-center justify-between">
              <p className="text-sm"><span className="font-medium">{holderName}</span> owes you</p>
              <p className="text-lg font-bold tabular-nums text-positive">{money(myDue.amount_paise)}</p>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-sm text-ink-muted">Settlement status</p>
              <p className="font-semibold text-positive">All settled!</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
