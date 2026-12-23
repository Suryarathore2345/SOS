import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useCurrentTrip } from '../lib/currentTrip';
import { createTrip, updateTrip, fetchTrip, type Trip } from '../lib/repo';
import { validateTrip } from '../lib/db';
import { formatPlain, parseAmountToPaise } from '../lib/money';
import { btnGhost, btnPrimary, Field, inputCls } from '../components/ui';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'THB'];

function TripForm({ initial }: { initial?: Trip }) {
  const nav = useNavigate();
  const { setCurrentTripId, refresh } = useCurrentTrip();
  const [v, setV] = useState({
    name: initial?.name ?? '', destination: initial?.destination ?? '', start_date: initial?.start_date ?? '', end_date: initial?.end_date ?? '',
    currency: initial?.currency ?? 'INR', budget: initial?.budget_paise != null ? formatPlain(initial.budget_paise) : '',
    description: initial?.description ?? '', organizer_name: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateTrip(v);
    let budget_paise: number | null = null;
    if (v.budget.trim()) { budget_paise = parseAmountToPaise(v.budget); if (budget_paise === null) errs.budget = 'Enter an amount like 25000'; }
    if (!initial && !v.organizer_name.trim()) errs.organizer_name = 'Enter the organizer\u2019s name';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const input = { name: v.name.trim(), destination: v.destination.trim(), start_date: v.start_date, end_date: v.end_date, currency: v.currency, budget_paise, description: v.description.trim() };
    if (initial) { await updateTrip(initial.id, input); refresh(); nav('/trips'); }
    else { const id = await createTrip({ ...input, organizer_name: v.organizer_name.trim() }); refresh(); setCurrentTripId(id); nav('/trip'); }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
      <Field label="Trip name" error={errors.name}><input className={inputCls} value={v.name} onChange={set('name')} placeholder="Auli, Dec 2026" /></Field>
      <Field label="Destination"><input className={inputCls} value={v.destination} onChange={set('destination')} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date" error={errors.start_date}><input type="date" className={inputCls} value={v.start_date} onChange={set('start_date')} /></Field>
        <Field label="End date" error={errors.end_date}><input type="date" className={inputCls} min={v.start_date} value={v.end_date} onChange={set('end_date')} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Currency"><select className={inputCls} value={v.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Budget (optional)" error={errors.budget}><input className={inputCls} inputMode="decimal" value={v.budget} onChange={set('budget')} /></Field>
      </div>
      {!initial && <Field label="Organizer" error={errors.organizer_name} hint="The person who collects and manages the trip money."><input className={inputCls} value={v.organizer_name} onChange={set('organizer_name')} /></Field>}
      <Field label="Description (optional)"><textarea className={`${inputCls} h-24 py-2`} value={v.description} onChange={set('description')} /></Field>
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary}>{initial ? 'Save changes' : 'Create trip'}</button>
        <button type="button" className={btnGhost} onClick={() => nav(-1)}>Cancel</button>
      </div>
    </form>
  );
}

export function TripFormPage() {
  const { id } = useParams();
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  useEffect(() => {
    if (!id) { setTrip(null); return; }
    fetchTrip(id).then(t => setTrip(t));
  }, [id]);
  if (id && trip === undefined) return null;
  return (
    <section className="max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">{id ? 'Edit trip' : 'New trip'}</h1>
      {id && trip === null ? <p className="mt-4 text-ink-muted">This trip no longer exists.</p> : <TripForm initial={trip ?? undefined} />}
    </section>
  );
}
