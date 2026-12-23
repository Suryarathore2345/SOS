import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { computeLedger } from './ledger';
import { buildJournal } from './journal';
import { addContribution, addPayout, addExpense, addMember, createTrip, db, deleteExpense, setMemberStatus, updateExpense, validateTrip, type ExpenseInput } from './db';

const base = { destination: 'Auli', start_date: '2026-12-20', end_date: '2026-12-25', currency: 'INR', budget_paise: null, description: '' };
beforeEach(async () => { await Promise.all([db.trips.clear(), db.members.clear(), db.categories.clear(), db.expenses.clear(), db.contributions.clear(), db.payouts.clear(), db.audit_logs.clear()]); });

describe('trips', () => {
  it('creates an organizer and the 7 default categories', async () => {
    const id = await createTrip({ ...base, name: 'Auli', organizer_name: 'Surya' });
    const members = await db.members.where('trip_id').equals(id).toArray();
    expect(members.map((m) => [m.full_name, m.role])).toEqual([['Surya', 'organizer']]);
    expect(await db.categories.where('trip_id').equals(id).count()).toBe(7);
  });
  it('keeps two trips isolated', async () => {
    const a = await createTrip({ ...base, name: 'A', organizer_name: 'Surya' });
    const b = await createTrip({ ...base, name: 'B', organizer_name: 'Asha' });
    await addMember(a, { full_name: 'Ravi', email: '', phone: '', role: 'member' });
    expect(await db.members.where('trip_id').equals(a).count()).toBe(2);
    expect(await db.members.where('trip_id').equals(b).count()).toBe(1);
    expect(await db.categories.where('trip_id').equals(b).count()).toBe(7);
  });
  it('archives members without deleting and protects the sole organizer', async () => {
    const id = await createTrip({ ...base, name: 'A', organizer_name: 'Surya' });
    await addMember(id, { full_name: 'Ravi', email: '', phone: '', role: 'member' });
    const all = await db.members.where('trip_id').equals(id).toArray();
    const org = all.find((m) => m.role === 'organizer'), ravi = all.find((m) => m.role === 'member');
    await setMemberStatus(ravi!, 'archived');
    expect((await db.members.get(ravi!.id))?.status).toBe('archived');
    await expect(setMemberStatus(org!, 'archived')).rejects.toThrow();
  });
  it('validates trip dates and name', () => {
    expect(validateTrip({ name: ' ', start_date: '', end_date: '' })).toHaveProperty('name');
    expect(validateTrip({ name: 'x', start_date: '2026-12-25', end_date: '2026-12-20' })).toHaveProperty('end_date');
    expect(validateTrip({ name: 'x', start_date: '2026-12-20', end_date: '2026-12-20' })).toEqual({});
  });
});

describe('transactions', () => {
  async function setup() {
    const t = await createTrip({ ...base, name: 'A', organizer_name: 'Surya' });
    await addMember(t, { full_name: 'Ravi', email: '', phone: '', role: 'member' });
    const members = await db.members.where('trip_id').equals(t).toArray();
    const cat = (await db.categories.where('trip_id').equals(t).toArray())[0]!;
    const input = (over: Partial<ExpenseInput> = {}): ExpenseInput => ({ title: '', amount_paise: 10001, paid_by: members[0]!.id, payment_mode: 'upi', category_id: cat.id, expense_date: '2026-12-21', notes: '', receipt_blob: null, split_method: 'equal', participant_ids: members.map((m) => m.id), split_inputs: {}, ...over });
    return { t, members, cat, input };
  }
  it('stores allocations that add up, defaults the title and writes an audit entry', async () => {
    const { t, cat, input } = await setup();
    const id = await addExpense(t, input());
    const e = (await db.expenses.get(id))!;
    expect(e.splits.reduce((a, s) => a + s.amount_paise, 0)).toBe(10001);
    expect(e.title).toBe(cat.name);
    expect(await db.audit_logs.where('entity_id').equals(id).count()).toBe(1);
  });
  it('rejects a payer or category from another trip', async () => {
    const a = await setup();
    const other = await createTrip({ ...base, name: 'B', organizer_name: 'Asha' });
    const foreign = (await db.members.where('trip_id').equals(other).toArray())[0]!;
    await expect(addExpense(a.t, a.input({ paid_by: foreign.id }))).rejects.toThrow();
    const foreignCat = (await db.categories.where('trip_id').equals(other).toArray())[0]!;
    await expect(addExpense(a.t, a.input({ category_id: foreignCat.id }))).rejects.toThrow();
  });
  it('edits bump the version with an audit trail, and deletes are soft', async () => {
    const { t, input } = await setup();
    const id = await addExpense(t, input());
    await updateExpense(id, input({ amount_paise: 20000 }));
    expect((await db.expenses.get(id))?.version).toBe(2);
    await deleteExpense(id);
    expect((await db.expenses.get(id))?.is_deleted).toBe(true);
    expect(await db.audit_logs.where('entity_id').equals(id).count()).toBe(3);
  });
  it('records a contribution only for a member of the same trip', async () => {
    const { t, members } = await setup();
    await addContribution(t, { member_id: members[1]!.id, amount_paise: 500000, payment_mode: 'cash', contribution_date: '2026-12-20' });
    await expect(addContribution(t, { member_id: 'nope', amount_paise: 100, payment_mode: 'cash', contribution_date: '2026-12-20' })).rejects.toThrow();
    await expect(addContribution(t, { member_id: members[0]!.id, amount_paise: 0, payment_mode: 'cash', contribution_date: '2026-12-20' })).rejects.toThrow();
  });
  it('journal (with reversals) always equals the ledger pool balance', async () => {
    const { t, members, input } = await setup();
    const ravi = members[1]!;
    await addContribution(t, { member_id: ravi.id, amount_paise: 300000, payment_mode: 'upi', contribution_date: '2026-12-20' });
    const e1 = await addExpense(t, input({ amount_paise: 80000 }));
    const e2 = await addExpense(t, input({ amount_paise: 5001, paid_by: ravi.id }));
    await updateExpense(e1, input({ amount_paise: 90000 }));
    await deleteExpense(e2);
    await addPayout(t, { member_id: ravi.id, amount_paise: 1000, payment_mode: 'cash', payout_date: '2026-12-22' });
    const [mem, ex, co, po, au] = await Promise.all([db.members, db.expenses, db.contributions, db.payouts, db.audit_logs].map((x) => x.where('trip_id').equals(t).toArray()));
    const L = computeLedger(mem as never, ex as never, co as never, po as never);
    const journal = buildJournal(au as never, L.holder_id);
    expect(journal.reduce((a, l) => a + l.pool_effect, 0)).toBe(L.pool_cash);
    expect(L.balances.reduce((a, b) => a + b.net, 0)).toBe(L.pool_cash);
    expect(journal.some((l) => l.kind === 'reversal')).toBe(true);
  });
});
