import { Link } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { useLedgerData } from '../lib/useLedger';
import { buildJournal } from '../lib/journal';
import { formatMoney } from '../lib/money';
import { btnGhost, card } from '../components/ui';

export function SettlePage() {
  const { trip } = useCurrentTrip();
  const data = useLedgerData(trip?.id);
  if (trip === undefined || (trip && data === undefined)) return null;
  const head = <h1 className="text-2xl font-semibold tracking-tight">Settle up</h1>;
  if (!trip || !data) return <section>{head}<p className="mt-4 text-ink-muted">Create a trip first. <Link to="/trips" className="underline">Go to trips</Link></p></section>;
  const { ledger: L, members, audit } = data;
  const cur = trip.currency, money = (n: number) => formatMoney(n, cur);
  const name = (id: string) => members.find((m) => m.id === id)?.full_name ?? '?';
  const hasActivity = L.total_spent + L.total_collected + L.total_paid_out > 0;
  const poolNote = L.pool_cash < 0 ? `You advanced ${money(-L.pool_cash)} from your own pocket` : L.pool_cash > 0 ? 'Held by you for the trip' : 'The pool is empty';
  const journal = buildJournal(audit, L.holder_id).reverse();
  return (
    <section>
      {head}
      <div className={`${card} mt-4`}>
        <p className="text-sm text-ink-muted">Pool balance</p>
        <p className={`text-3xl font-semibold tabular-nums ${L.pool_cash < 0 ? 'text-negative' : ''}`}>{money(L.pool_cash)}</p>
        <p className="mt-1 text-sm text-ink-muted">{poolNote}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
          <div><dt className="text-ink-muted">Collected</dt><dd className="tabular-nums">{money(L.total_collected)}</dd></div>
          <div><dt className="text-ink-muted">Trip spend</dt><dd className="tabular-nums">{money(L.total_spent)}</dd></div>
          <div><dt className="text-ink-muted">Paid out</dt><dd className="tabular-nums">{money(L.total_paid_out)}</dd></div>
        </dl>
        {L.holder_share > 0 && <p className="mt-3 text-sm text-ink-muted">Your own share of expenses ({money(L.holder_share)}) is covered by you, never from friends’ advances.</p>}
      </div>

      {!hasActivity && <p className="mt-6 text-ink-muted">Nothing to settle yet. Record money received and expenses first.</p>}
      {hasActivity && L.owes.length === 0 && L.due.length === 0 && <p role="status" className="mt-6 rounded-xl bg-surface-2 px-3 py-2 text-sm text-positive">Everyone is settled. Nobody owes anything.</p>}

      {L.owes.length > 0 && (<>
        <h2 className="mt-6 text-lg font-semibold">Pay you now</h2>
        <ul className="mt-2 space-y-2">{L.owes.map((t) => (
          <li key={t.member_id} className={`${card} flex items-center justify-between gap-3`}>
            <div><p className="font-medium">{name(t.member_id)}</p><p className="font-semibold tabular-nums text-negative">{money(t.amount_paise)}</p></div>
            {trip.status === 'active' && <Link className={btnGhost} to={`/received?member=${t.member_id}&amount=${t.amount_paise}`}>Mark received</Link>}
          </li>))}</ul>
      </>)}
      {L.due.length > 0 && (<>
        <h2 className="mt-6 text-lg font-semibold">You pay back</h2>
        <p className="text-sm text-ink-muted">Unused advance, or money someone paid for the trip from their own pocket.</p>
        <ul className="mt-2 space-y-2">{L.due.map((t) => (
          <li key={t.member_id} className={`${card} flex items-center justify-between gap-3`}>
            <div><p className="font-medium">{name(t.member_id)}</p><p className="font-semibold tabular-nums text-positive">{money(t.amount_paise)}</p></div>
            {trip.status === 'active' && <Link className={btnGhost} to={`/payout?member=${t.member_id}&amount=${t.amount_paise}`}>Mark paid</Link>}
          </li>))}</ul>
      </>)}

      <h2 className="mt-8 text-lg font-semibold">Balances</h2>
      <ul className="mt-2 space-y-2">{L.balances.filter((b) => b.contributed + b.share + b.paid_personally + b.paid_out > 0 || members.find((m) => m.id === b.member_id)?.status === 'active').map((b) => (
        <li key={b.member_id} className={`${card} flex items-center justify-between gap-3`}>
          <div className="min-w-0"><p className="truncate font-medium">{name(b.member_id)}{b.is_holder ? ' (you, collecting)' : ''}</p>
            <p className="text-sm text-ink-muted">{b.is_holder ? `Own share ${money(b.share)}` : `Gave ${money(b.contributed)} · Share ${money(b.share)}${b.paid_personally ? ` · Paid ${money(b.paid_personally)}` : ''}`}</p></div>
          <p className={`shrink-0 text-sm font-semibold tabular-nums ${b.net > 0 ? 'text-positive' : b.net < 0 ? 'text-negative' : 'text-ink-muted'}`}>{b.is_holder ? (b.net ? `Own money ${money(b.net)}` : 'Settled') : b.net > 0 ? `Gets back ${money(b.net)}` : b.net < 0 ? `Owes ${money(-b.net)}` : 'Settled'}</p>
        </li>))}</ul>

      <details className="mt-8">
        <summary className="h-11 cursor-pointer text-sm font-medium underline">Ledger journal ({journal.length})</summary>
        <p className="text-sm text-ink-muted">Edits and deletes never erase anything. They add a reversal line, then a new line. The pool effect of all lines adds up to the pool balance.</p>
        <ul className="mt-2 space-y-2">{journal.map((l, i) => (
          <li key={i} className={`${card} flex items-center justify-between gap-3 text-sm`}>
            <div><p className="font-medium">{l.kind === 'reversal' ? 'Reversal: ' : ''}{l.title} {money(l.amount_paise)}</p><p className="text-ink-muted">{new Date(l.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p></div>
            <p className="shrink-0 tabular-nums">{l.pool_effect === 0 ? 'No pool effect' : `${l.pool_effect > 0 ? '+' : ''}${money(l.pool_effect)}`}</p>
          </li>))}</ul>
      </details>
    </section>
  );
}
