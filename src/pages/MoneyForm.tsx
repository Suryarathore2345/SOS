import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import {
  addContribution, addPayout, updateContribution, updatePayout,
  fetchMembers, fetchContribution, fetchPayout,
  type Contribution, type Payout, type TripMember, type PaymentMode, type Trip,
} from '../lib/repo';
import { formatPlain, parseAmountToPaise } from '../lib/money';
import { todayIST } from '../lib/format';
import { btnGhost, btnPrimary, Field, inputCls, Segmented } from '../components/ui';

export type MoneyKind = 'contribution' | 'payout';
type Money = Contribution | Payout;
const COPY = {
  contribution: { title: 'Money received', editTitle: 'Edit payment', q1: 'How much money did you receive?', q2: 'Who gave you the money?', save: 'Save payment', saved: 'Payment saved', updated: 'Payment updated' },
  payout: { title: 'Pay back', editTitle: 'Edit payout', q1: 'How much are you paying back?', q2: 'Who are you paying?', save: 'Save payout', saved: 'Payout saved', updated: 'Payout updated' },
};
const dateOf = (m: Money) => ('payout_date' in m ? m.payout_date : (m as Contribution).contribution_date);

function MoneyForm({ kind, trip, members, source, isEdit, prefill }: { kind: MoneyKind; trip: Trip; members: TripMember[]; source?: Money; isEdit: boolean; prefill: { member?: string; amount?: number } }) {
  const nav = useNavigate();
  const c = COPY[kind];
  const pickable = members.filter((m) => m.status === 'active' || m.id === source?.member_id || m.id === prefill.member).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const [amount, setAmount] = useState(source ? formatPlain(source.amount_paise) : prefill.amount ? formatPlain(prefill.amount) : '');
  const [from, setFrom] = useState(source?.member_id ?? prefill.member ?? '');
  const [mode, setMode] = useState<PaymentMode>(source?.payment_mode ?? 'upi');
  const [errors, setErrors] = useState<{ amount?: string; from?: string; form?: string }>({});
  async function submit(e: FormEvent) {
    e.preventDefault();
    const paise = parseAmountToPaise(amount);
    const errs: typeof errors = {};
    if (!paise) errs.amount = 'Enter an amount greater than zero';
    if (!from) errs.from = 'Choose a member';
    setErrors(errs);
    if (Object.keys(errs).length || !paise) return;
    const date = isEdit && source ? dateOf(source) : todayIST();
    try {
      if (kind === 'contribution') {
        const i = { member_id: from, amount_paise: paise, payment_mode: mode, contribution_date: date };
        if (isEdit && source) await updateContribution(source.id, i); else await addContribution(trip.id, i);
      } else {
        const i = { member_id: from, amount_paise: paise, payment_mode: mode, payout_date: date };
        if (isEdit && source) await updatePayout(source.id, i); else await addPayout(trip.id, i);
      }
      nav('/history', { state: { notice: isEdit ? c.updated : c.saved } });
    } catch (err) { setErrors({ form: err instanceof Error ? err.message : 'Could not save' }); }
  }
  return (
    <form onSubmit={submit} className="mt-4 max-w-xl space-y-5" noValidate>
      <Field label={c.q1} error={errors.amount}>
        <div className="flex items-center gap-2"><span className="w-12 shrink-0 text-ink-muted">{trip.currency}</span>
          <input className={`${inputCls} text-xl font-semibold tabular-nums`} inputMode="decimal" autoFocus={!source && !prefill.amount} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></div>
      </Field>
      <Field label={c.q2} error={errors.from}>
        <select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose a member</option>{pickable.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
      </Field>
      <div><p className="mb-1 text-sm font-medium">Payment mode</p>
        <Segmented label="Payment mode" value={mode} onChange={setMode} options={[{ value: 'upi', label: 'UPI' }, { value: 'cash', label: 'Cash' }]} /></div>
      {errors.form && <p role="alert" className="text-sm text-negative">{errors.form}</p>}
      <div className="flex gap-2"><button type="submit" className={btnPrimary}>{isEdit ? 'Save changes' : c.save}</button><button type="button" className={btnGhost} onClick={() => nav(-1)}>Cancel</button></div>
    </form>
  );
}

export function MoneyFormPage({ kind }: { kind: MoneyKind }) {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const sourceId = id ?? sp.get('duplicate');
  const { trip } = useCurrentTrip();
  const [source, setSource] = useState<Money | null | undefined>(undefined);
  const [members, setMembers] = useState<TripMember[] | undefined>(undefined);

  useEffect(() => {
    if (!trip) { setMembers([]); return; }
    fetchMembers(trip.id).then(setMembers);
  }, [trip?.id]);

  useEffect(() => {
    if (!sourceId) { setSource(null); return; }
    const fetcher = kind === 'payout' ? fetchPayout : fetchContribution;
    fetcher(sourceId).then(d => setSource(d));
  }, [sourceId, kind]);

  if (trip === undefined || !members || (sourceId && source === undefined)) return null;
  const c = COPY[kind];
  const msg = (t: string) => <section><h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1><p className="mt-4 text-ink-muted">{t} <Link to="/trips" className="underline">Go to trips</Link></p></section>;
  if (trip === null) return msg('Create a trip first.');
  if (trip.status === 'closed') return msg('This trip is closed. Reopen it to record payments.');
  if (sourceId && (!source || source.is_deleted || source.trip_id !== trip.id)) return msg('This entry was not found in the current trip.');
  const amt = Number(sp.get('amount'));
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{id ? c.editTitle : c.title}</h1>
      <MoneyForm key={sourceId ?? 'new'} kind={kind} trip={trip} members={members} source={source ?? undefined} isEdit={!!id} prefill={{ member: sp.get('member') ?? undefined, amount: Number.isSafeInteger(amt) && amt > 0 ? amt : undefined }} />
    </section>
  );
}
