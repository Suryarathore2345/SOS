import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { useLedgerData } from '../lib/useLedger';
import { useRole } from '../lib/useRole';
import { buildJournal } from '../lib/journal';
import { formatMoney } from '../lib/money';
import { formatDate } from '../lib/format';
import { btnGhost, card } from '../components/ui';

export function SettlePage() {
  const { trip } = useCurrentTrip();
  const data = useLedgerData(trip?.id);
  const { memberId, role } = useRole(trip?.id);
  const [expandedMember, setExpandedMember] = useState<string | null>(null);
  if (trip === undefined || (trip && data === undefined)) return null;
  const head = <h1 className="text-2xl font-semibold tracking-tight">Settle up</h1>;
  if (!trip || !data) return <section>{head}<p className="mt-4 text-ink-muted">Create a trip first. <Link to="/trips" className="underline">Go to trips</Link></p></section>;
  const { ledger: L, members, audit, expenses } = data;
  const cur = trip.currency, money = (n: number) => formatMoney(n, cur);
  const name = (id: string) => members.find((m) => m.id === id)?.full_name ?? '?';
  const isHolder = L.holder_id === memberId;
  const holderName = name(L.holder_id ?? '');
  const hasActivity = L.total_spent + L.total_collected + L.total_paid_out > 0;
  const myBal = L.balances.find(b => b.member_id === memberId);
  const journal = buildJournal(audit, L.holder_id).reverse();

  const iOwe = !isHolder ? L.owes.find(o => o.member_id === memberId) : null;
  const imDue = !isHolder ? L.due.find(d => d.member_id === memberId) : null;
  const activeExp = expenses.filter(e => !e.is_deleted);
  const expensesFor = (mid: string) => activeExp.filter(e => e.splits.some(s => s.member_id === mid) || e.payers.some(p => p.member_id === mid));

  return (
    <section>
      {head}

      {memberId && myBal && (
        <div className={`${card} mt-4`}>
          <p className="text-sm text-ink-muted">Your status</p>
          {isHolder ? (
            <>
              <p className={`text-3xl font-semibold tabular-nums ${L.pool_cash < 0 ? 'text-negative' : ''}`}>{money(L.pool_cash)}</p>
              <p className="mt-1 text-sm text-ink-muted">{L.pool_cash < 0 ? `You advanced ${money(-L.pool_cash)} from your own pocket` : L.pool_cash > 0 ? 'Pool balance held by you' : 'The pool is empty'}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-ink-muted">Collected</dt><dd className="tabular-nums">{money(L.total_collected)}</dd></div>
                <div><dt className="text-ink-muted">Trip spend</dt><dd className="tabular-nums">{money(L.total_spent)}</dd></div>
                <div><dt className="text-ink-muted">Paid out</dt><dd className="tabular-nums">{money(L.total_paid_out)}</dd></div>
              </dl>
              {L.holder_share > 0 && <p className="mt-3 text-sm text-ink-muted">Your own share ({money(L.holder_share)}) is covered by you, never from friends' advances.</p>}
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-muted">You gave {money(myBal.contributed)} to {holderName} &middot; Your share of expenses is {money(myBal.share)}</p>
              {iOwe && <p className="mt-2 text-lg font-semibold text-negative">You owe {holderName} {money(iOwe.amount_paise)}</p>}
              {imDue && <p className="mt-2 text-lg font-semibold text-positive">{holderName} owes you {money(imDue.amount_paise)}</p>}
              {!iOwe && !imDue && myBal.net === 0 && <p className="mt-2 text-lg font-semibold text-positive">You are settled!</p>}
            </>
          )}
        </div>
      )}

      {!isHolder && memberId && (() => {
        const myExp = expensesFor(memberId);
        if (myExp.length === 0) return null;
        return (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold">Your expense breakdown ({myExp.length})</summary>
            <ul className="mt-2 space-y-2">{myExp.map(e => {
              const split = e.splits.find(s => s.member_id === memberId);
              const paid = e.payers.find(p => p.member_id === memberId);
              return (
                <li key={e.id} className={`${card} flex items-center justify-between gap-2 text-sm`}>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{e.title}</p>
                    <p className="text-xs text-ink-muted">{formatDate(e.expense_date)}{paid ? ` \u00b7 You paid ${money(paid.amount_paise)}` : ''}{split ? ` \u00b7 Your share ${money(split.amount_paise)}` : ''}</p>
                  </div>
                  <p className="shrink-0 tabular-nums">{money(e.amount_paise)}</p>
                </li>);
            })}</ul>
          </details>
        );
      })()}

      {!hasActivity && <p className="mt-6 text-ink-muted">Nothing to settle yet.</p>}
      {hasActivity && L.owes.length === 0 && L.due.length === 0 && <p role="status" className="mt-6 rounded-xl bg-surface-2 px-3 py-2 text-sm text-positive">Everyone is settled. Nobody owes anything.</p>}

      {isHolder && L.owes.length > 0 && (<>
        <h2 className="mt-6 text-lg font-semibold">Still owe you</h2>
        <ul className="mt-2 space-y-2">{L.owes.map((t) => (
          <li key={t.member_id} className={`${card} flex items-center justify-between gap-3`}>
            <div><p className="font-medium">{name(t.member_id)}</p><p className="font-semibold tabular-nums text-negative">{money(t.amount_paise)}</p></div>
            {trip.status === 'active' && <Link className={btnGhost} to={`/received?member=${t.member_id}&amount=${t.amount_paise}`}>Mark received</Link>}
          </li>))}</ul>
      </>)}
      {isHolder && L.due.length > 0 && (<>
        <h2 className="mt-6 text-lg font-semibold">You pay back</h2>
        <p className="text-sm text-ink-muted">Unused advance or money someone paid from their own pocket.</p>
        <ul className="mt-2 space-y-2">{L.due.map((t) => (
          <li key={t.member_id} className={`${card} flex items-center justify-between gap-3`}>
            <div><p className="font-medium">{name(t.member_id)}</p><p className="font-semibold tabular-nums text-positive">{money(t.amount_paise)}</p></div>
            {trip.status === 'active' && <Link className={btnGhost} to={`/payout?member=${t.member_id}&amount=${t.amount_paise}`}>Mark paid</Link>}
          </li>))}</ul>
      </>)}

      {isHolder ? (
        <>
          <h2 className="mt-8 text-lg font-semibold">Everyone&apos;s balances</h2>
          <ul className="mt-2 space-y-2">{L.balances.filter((b) => b.contributed + b.share + b.paid_personally + b.paid_out > 0 || members.find((m) => m.id === b.member_id)?.status === 'active').map((b) => {
            const isMe = b.member_id === memberId;
            const label = isMe ? 'You' : name(b.member_id);
            const tag = b.is_holder ? ' (organizer)' : '';
            const detail = b.is_holder
              ? `Share ${money(b.share)}`
              : `Gave ${money(b.contributed)} \u00b7 Share ${money(b.share)}${b.paid_personally ? ` \u00b7 Paid ${money(b.paid_personally)}` : ''}`;
            const status = b.is_holder
              ? (b.net ? `Own money ${money(b.net)}` : 'Settled')
              : b.net > 0 ? `Gets back ${money(b.net)}` : b.net < 0 ? `Owes ${money(-b.net)}` : 'Settled';
            const isOpen = expandedMember === b.member_id;
            const memberExp = isOpen ? expensesFor(b.member_id) : [];
            return (
              <li key={b.member_id} className={`${card} ${isMe ? 'ring-1 ring-primary/30' : ''}`}>
                <div className="flex cursor-pointer items-center justify-between gap-3" onClick={() => setExpandedMember(isOpen ? null : b.member_id)}>
                  <div className="min-w-0"><p className="truncate font-medium">{label}{tag} <span className="text-xs text-ink-muted">{isOpen ? '\u25B2' : '\u25BC'}</span></p>
                    <p className="text-sm text-ink-muted">{detail}</p></div>
                  <p className={`shrink-0 text-sm font-semibold tabular-nums ${b.net > 0 ? 'text-positive' : b.net < 0 ? 'text-negative' : 'text-ink-muted'}`}>{status}</p>
                </div>
                {isOpen && memberExp.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-line pt-3">
                    {memberExp.map(e => {
                      const split = e.splits.find(s => s.member_id === b.member_id);
                      const paid = e.payers.find(p => p.member_id === b.member_id);
                      return (
                        <li key={e.id} className="flex items-center justify-between gap-2 text-sm">
                          <div className="min-w-0">
                            <p className="truncate">{e.title}</p>
                            <p className="text-xs text-ink-muted">{formatDate(e.expense_date)}{paid ? ` \u00b7 Paid ${money(paid.amount_paise)}` : ''}{split ? ` \u00b7 Share ${money(split.amount_paise)}` : ''}</p>
                          </div>
                          <p className="shrink-0 tabular-nums">{money(e.amount_paise)}</p>
                        </li>);
                    })}
                  </ul>
                )}
                {isOpen && memberExp.length === 0 && <p className="mt-3 border-t border-line pt-3 text-sm text-ink-muted">No expenses</p>}
              </li>);
          })}</ul>
        </>
      ) : null}

      {role === 'organizer' && (
        <details className="mt-8">
          <summary className="h-11 cursor-pointer text-sm font-medium underline">Ledger journal ({journal.length})</summary>
          <p className="text-sm text-ink-muted">Edits and deletes never erase anything. They add a reversal line, then a new line.</p>
          <ul className="mt-2 space-y-2">{journal.map((l, i) => (
            <li key={i} className={`${card} flex items-center justify-between gap-3 text-sm`}>
              <div><p className="font-medium">{l.kind === 'reversal' ? 'Reversal: ' : ''}{l.title} {money(l.amount_paise)}</p><p className="text-ink-muted">{new Date(l.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p></div>
              <p className="shrink-0 tabular-nums">{l.pool_effect === 0 ? 'No pool effect' : `${l.pool_effect > 0 ? '+' : ''}${money(l.pool_effect)}`}</p>
            </li>))}</ul>
        </details>
      )}
    </section>
  );
}
