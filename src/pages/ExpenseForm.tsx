import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import {
  addExpense, updateExpense, fetchMembers, fetchCategories, fetchExpenseWithDetails,
  type TripMember, type Category, type ExpenseWithDetails, type PaymentMode, type Trip,
} from '../lib/repo';
import { allocate, parseScaled, type SplitMethod } from '../lib/splits';
import { formatMoney, formatPlain, parseAmountToPaise } from '../lib/money';
import { todayIST } from '../lib/format';
import { compressImage } from '../lib/image';
import { CategoryIcon } from '../lib/icons';
import { btnGhost, btnPrimary, card, Field, inputCls, Segmented } from '../components/ui';

const METHODS: { value: SplitMethod; label: string }[] = [{ value: 'equal', label: 'Equally' }, { value: 'exact', label: 'Exact' }, { value: 'percentage', label: '%' }, { value: 'weighted', label: 'Weights' }];
const unitHint = { equal: '', exact: 'Amount', percentage: '%', weighted: 'Weight' } as const;

function ExpenseForm({ trip, members, cats, source, isEdit }: { trip: Trip; members: TripMember[]; cats: Category[]; source?: ExpenseWithDetails; isEdit: boolean }) {
  const nav = useNavigate();
  const involved = new Set([...(source?.splits.map((s) => s.member_id) ?? []), ...(source?.payers.map((p) => p.member_id) ?? [])]);
  const pickable = members.filter((m) => m.status === 'active' || involved.has(m.id)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const allIds = members.filter((m) => m.status === 'active').map((m) => m.id);
  const organizer = pickable.find((m) => m.role === 'organizer' && m.status === 'active') ?? pickable[0];
  const srcAll = !!source && source.split_method === 'equal' && source.splits.length === allIds.length && allIds.every((i) => source.splits.some((s) => s.member_id === i));
  const pickCats = cats.filter((c) => !c.is_archived || c.id === source?.category_id);

  const [amount, setAmount] = useState(source ? formatPlain(source.amount_paise) : '');
  const [paidBy, setPaidBy] = useState(source?.payers[0]?.member_id ?? organizer?.id ?? '');
  const [mode, setMode] = useState<PaymentMode>(source?.payment_mode ?? 'upi');
  const [splitType, setSplitType] = useState<'all' | 'custom'>(source && !srcAll ? 'custom' : 'all');
  const [selected, setSelected] = useState<string[]>(source ? source.splits.map((s) => s.member_id) : allIds);
  const [method, setMethod] = useState<SplitMethod>(source?.split_method ?? 'equal');
  const [inputs, setInputs] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(source?.split_inputs ?? {}).map(([k, v]) => [k, source?.split_method === 'exact' ? formatPlain(v) : String(v / 100)])));
  const [categoryId, setCategoryId] = useState(source?.category_id ?? '');
  const [title, setTitle] = useState(source?.title ?? '');
  const [notes, setNotes] = useState(source?.notes ?? '');
  const [date, setDate] = useState(isEdit && source ? source.expense_date : todayIST());
  const [receipt, setReceipt] = useState<Blob | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; category?: string; form?: string }>({});

  const effMethod: SplitMethod = splitType === 'all' ? 'equal' : method;
  const participants = splitType === 'all' ? allIds : selected;
  const total = parseAmountToPaise(amount);
  const numeric = useMemo(() => {
    const o: Record<string, number> = {};
    for (const id of participants) {
      const raw = inputs[id] ?? '';
      const n = effMethod === 'exact' ? parseAmountToPaise(raw) : parseScaled(raw);
      if (n) o[id] = n;
    }
    return o;
  }, [participants, inputs, effMethod]);
  const alloc = total ? allocate(total, effMethod, participants, numeric) : null;
  const name = (id: string) => members.find((m) => m.id === id)?.full_name ?? '?';
  const remaining = total && effMethod === 'exact' ? total - Object.values(numeric).reduce((a, b) => a + b, 0) : null;
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (!total) errs.amount = 'Enter an amount greater than zero';
    if (!categoryId) errs.category = 'Pick a category';
    if (alloc && !alloc.ok) errs.form = alloc.error;
    if (!alloc && total) errs.form = 'Check the split';
    setErrors(errs);
    if (Object.keys(errs).length || !total) return;
    const input = { title, amount_paise: total, paid_by: paidBy, payment_mode: mode, category_id: categoryId, expense_date: date || todayIST(), notes, split_method: effMethod, participant_ids: participants, split_inputs: effMethod === 'equal' ? {} : numeric };
    try {
      if (isEdit && source) await updateExpense(source.id, source.version, input); else await addExpense(trip.id, input);
      nav('/history', { state: { notice: isEdit ? 'Expense updated' : 'Expense saved' } });
    } catch (err) { setErrors({ form: err instanceof Error ? err.message : 'Could not save' }); }
  }

  return (
    <form onSubmit={submit} className="mt-4 max-w-xl space-y-5" noValidate>
      <Field label="How much was spent?" error={errors.amount}>
        <div className="flex items-center gap-2"><span className="w-12 shrink-0 text-ink-muted">{trip.currency}</span>
          <input className={`${inputCls} text-xl font-semibold tabular-nums`} inputMode="decimal" autoFocus={!source} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></div>
      </Field>
      <Field label="Who paid this amount?">
        <select className={inputCls} value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>{pickable.map((m) => <option key={m.id} value={m.id}>{m.full_name}{m.status === 'archived' ? ' (archived)' : ''}</option>)}</select>
        {paidBy && paidBy !== organizer?.id && <span className="mt-1 block text-sm text-ink-muted">{name(paidBy)} pays from their own pocket, so the trip pool will owe them this back.</span>}
      </Field>
      <div><p className="mb-1 text-sm font-medium">Payment mode</p>
        <Segmented label="Payment mode" value={mode} onChange={setMode} options={[{ value: 'upi', label: 'UPI' }, { value: 'cash', label: 'Cash' }]} /></div>

      <div className="space-y-3"><p className="text-sm font-medium">Among whom should this be divided?</p>
        <Segmented label="Split" value={splitType} onChange={setSplitType} options={[{ value: 'all', label: 'All members' }, { value: 'custom', label: 'Custom' }]} />
        {splitType === 'custom' && (
          <div className={`${card} space-y-3`}>
            <div className="flex items-center justify-between text-sm"><span>{selected.length} selected</span>
              <span className="flex gap-2"><button type="button" className="h-11 px-2 underline" onClick={() => setSelected(allIds)}>Select all</button><button type="button" className="h-11 px-2 underline" onClick={() => setSelected([])}>Clear all</button></span></div>
            <Segmented label="How to divide" value={method} onChange={setMethod} options={METHODS} />
            <ul>{pickable.map((m) => (
              <li key={m.id} className="flex min-h-11 items-center gap-3">
                <input type="checkbox" id={`p-${m.id}`} className="h-5 w-5" checked={selected.includes(m.id)} onChange={() => toggle(m.id)} />
                <label htmlFor={`p-${m.id}`} className="flex-1 truncate">{m.full_name}</label>
                {method !== 'equal' && selected.includes(m.id) && <input aria-label={`${unitHint[method]} for ${m.full_name}`} className="h-10 w-28 rounded-lg border border-line bg-surface px-2 text-right text-base" inputMode="decimal" placeholder={unitHint[method]} value={inputs[m.id] ?? ''} onChange={(e) => setInputs({ ...inputs, [m.id]: e.target.value })} />}
              </li>))}</ul>
            {remaining !== null && remaining !== 0 && <p className="text-sm text-pending">{remaining > 0 ? `${formatMoney(remaining, trip.currency)} still to assign` : `${formatMoney(-remaining, trip.currency)} over`}</p>}
          </div>)}
        {alloc?.ok && participants.length > 0 && (
          <p className="text-sm text-ink-muted">{participants.map((id) => `${name(id)} ${formatMoney(alloc.shares[id]!, trip.currency)}`).join(' \u00b7 ')}</p>)}
        {alloc && !alloc.ok && splitType === 'custom' && <p className="text-sm text-pending">{alloc.error}</p>}
      </div>

      <div><p className="mb-1 text-sm font-medium">Category</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{pickCats.map((c) => (
          <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}
            className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-sm ${categoryId === c.id ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
            <CategoryIcon name={c.icon} color={c.color} />{c.name}</button>))}</div>
        {errors.category && <p role="alert" className="mt-1 text-sm text-negative">{errors.category}</p>}</div>

      <div>
        <button type="button" aria-expanded={showDetails} className="h-11 text-sm font-medium underline" onClick={() => setShowDetails(!showDetails)}>Add details (optional)</button>
        {showDetails && (
          <div className={`${card} mt-2 space-y-3`}>
            <Field label="Expense title" hint="Leave blank to use the category name."><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
            <Field label="Notes"><textarea className={`${inputCls} h-20 py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            <Field label="Date"><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Receipt photo"><input type="file" accept="image/*" className="block w-full text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setReceipt(await compressImage(f)); }} /></Field>
            {receipt && <p className="text-sm text-ink-muted">Receipt attached. <button type="button" className="underline" onClick={() => setReceipt(null)}>Remove</button></p>}
          </div>)}
      </div>

      {errors.form && <p role="alert" className="text-sm text-negative">{errors.form}</p>}
      <div className="flex gap-2"><button type="submit" className={btnPrimary}>{isEdit ? 'Save changes' : 'Save expense'}</button><button type="button" className={btnGhost} onClick={() => nav(-1)}>Cancel</button></div>
      {!isEdit && <p className="text-sm text-ink-muted">Money someone handed you for the trip? <Link to="/received" className="underline">Add money received</Link></p>}
    </form>
  );
}

export function ExpenseFormPage() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const sourceId = id ?? sp.get('duplicate');
  const { trip } = useCurrentTrip();
  const [source, setSource] = useState<ExpenseWithDetails | null | undefined>(undefined);
  const [members, setMembers] = useState<TripMember[] | undefined>(undefined);
  const [cats, setCats] = useState<Category[] | undefined>(undefined);

  useEffect(() => {
    if (!trip) { setMembers([]); setCats([]); return; }
    fetchMembers(trip.id).then(setMembers);
    fetchCategories(trip.id).then(setCats);
  }, [trip?.id]);

  useEffect(() => {
    if (!sourceId) { setSource(null); return; }
    fetchExpenseWithDetails(sourceId).then(e => setSource(e));
  }, [sourceId]);

  if (trip === undefined || !members || !cats || (sourceId && source === undefined)) return null;
  const msg = (t: string) => <section><h1 className="text-2xl font-semibold tracking-tight">Add expense</h1><p className="mt-4 text-ink-muted">{t} <Link to="/trips" className="underline">Go to trips</Link></p></section>;
  if (trip === null) return msg('Create a trip first.');
  if (trip.status === 'closed') return msg('This trip is closed. Reopen it to add or change expenses.');
  if (sourceId && (!source || source.is_deleted || source.trip_id !== trip.id)) return msg('This expense was not found in the current trip.');
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{id ? 'Edit expense' : 'Add expense'}</h1>
      <ExpenseForm key={sourceId ?? 'new'} trip={trip} members={members} cats={cats} source={source ?? undefined} isEdit={!!id} />
    </section>
  );
}
