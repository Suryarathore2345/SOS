import Dexie, { type Table } from 'dexie';
import type { Paise } from './money';
import { allocate, type SplitMethod } from './splits';

export type Role = 'organizer' | 'member' | 'read_only';
export interface Trip {
  id: string; name: string; destination: string; start_date: string; end_date: string; currency: string;
  budget_paise: Paise | null; description: string; status: 'active' | 'closed'; created_at: string; updated_at: string;
}
export interface Member {
  id: string; trip_id: string; full_name: string; email: string; phone: string; role: Role;
  status: 'active' | 'archived'; created_at: string; updated_at: string;
}
export interface Category {
  id: string; trip_id: string; name: string; icon: string; color: string; description: string;
  is_archived: boolean; created_at: string; updated_at: string;
}
export type PaymentMode = 'upi' | 'cash';
export interface Split { member_id: string; amount_paise: Paise }
export interface Expense {
  id: string; trip_id: string; title: string; amount_paise: Paise; payers: { member_id: string; amount_paise: Paise }[];
  payment_mode: PaymentMode; category_id: string; category_name: string; expense_date: string; notes: string;
  receipt_blob: Blob | null; split_method: SplitMethod; split_inputs: Record<string, number>; splits: Split[];
  is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export interface Contribution {
  id: string; trip_id: string; member_id: string; amount_paise: Paise; payment_mode: PaymentMode; contribution_date: string;
  is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export interface AuditLog {
  id: string; trip_id: string; entity_type: 'expense' | 'contribution' | 'payout'; entity_id: string; action: 'create' | 'update' | 'delete';
  before: unknown; after: unknown; created_at: string;
}
export interface ExpenseInput {
  title: string; amount_paise: Paise; paid_by: string; payment_mode: PaymentMode; category_id: string;
  expense_date: string; notes: string; receipt_blob: Blob | null; split_method: SplitMethod; participant_ids: string[]; split_inputs: Record<string, number>;
}
export type ContributionInput = Pick<Contribution, 'member_id' | 'amount_paise' | 'payment_mode' | 'contribution_date'>;
export type TripInput = Pick<Trip, 'name' | 'destination' | 'start_date' | 'end_date' | 'currency' | 'budget_paise' | 'description'>;
export type MemberInput = Pick<Member, 'full_name' | 'email' | 'phone' | 'role'>;
export type CategoryInput = Pick<Category, 'name' | 'icon' | 'color' | 'description'>;

class SosDb extends Dexie {
  trips!: Table<Trip, string>; members!: Table<Member, string>; categories!: Table<Category, string>;
  expenses!: Table<Expense, string>; contributions!: Table<Contribution, string>; payouts!: Table<Payout, string>; audit_logs!: Table<AuditLog, string>;
  constructor() {
    super('sos');
    // Every trip-owned table is indexed by trip_id so reads are always scoped to one trip.
    this.version(1).stores({ trips: 'id', members: 'id,trip_id', categories: 'id,trip_id' });
    this.version(2).stores({ expenses: 'id,trip_id,expense_date', contributions: 'id,trip_id', audit_logs: 'id,trip_id,entity_id' });
    this.version(3).stores({ payouts: 'id,trip_id' });
  }
}
export const db = new SosDb();

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export const DEFAULT_CATEGORIES: CategoryInput[] = [
  { name: 'Food', icon: 'utensils', color: '#C0763A', description: '' },
  { name: 'Beverages', icon: 'coffee', color: '#8A5A44', description: '' },
  { name: 'Hotel / Stay', icon: 'bed', color: '#4B8F91', description: '' },
  { name: 'Travel', icon: 'bus', color: '#30475E', description: '' },
  { name: 'Activities', icon: 'ticket', color: '#47745E', description: '' },
  { name: 'Shopping', icon: 'bag', color: '#7B6BA8', description: '' },
  { name: 'Other', icon: 'tag', color: '#6B7C8C', description: '' },
];

export function validateTrip(i: Pick<TripInput, 'name' | 'start_date' | 'end_date'>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!i.name.trim()) e.name = 'Give the trip a name';
  if (!i.start_date) e.start_date = 'Pick a start date';
  if (!i.end_date) e.end_date = 'Pick an end date';
  if (i.start_date && i.end_date && i.end_date < i.start_date) e.end_date = 'End date must be on or after the start date';
  return e;
}

/** Creates the trip, its organizer member and the default categories in one transaction. */
export async function createTrip(input: TripInput & { organizer_name: string }): Promise<string> {
  const { organizer_name, ...t } = input;
  const id = uid(), ts = now();
  await db.transaction('rw', db.trips, db.members, db.categories, async () => {
    await db.trips.add({ ...t, id, status: 'active', created_at: ts, updated_at: ts });
    await db.members.add({ id: uid(), trip_id: id, full_name: organizer_name, email: '', phone: '', role: 'organizer', status: 'active', created_at: ts, updated_at: ts });
    await db.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c, id: uid(), trip_id: id, is_archived: false, created_at: ts, updated_at: ts })));
  });
  return id;
}
export const updateTrip = (id: string, patch: Partial<TripInput>) => db.trips.update(id, { ...patch, updated_at: now() });
export const setTripStatus = (id: string, status: Trip['status']) => db.trips.update(id, { status, updated_at: now() });

async function otherActiveOrganizers(trip_id: string, except_id: string) {
  return db.members.where('trip_id').equals(trip_id).filter((m) => m.id !== except_id && m.role === 'organizer' && m.status === 'active').count();
}
const SOLE_ORGANIZER = 'A trip needs at least one active organizer.';

export async function addMember(trip_id: string, input: MemberInput) {
  const ts = now();
  await db.members.add({ ...input, id: uid(), trip_id, status: 'active', created_at: ts, updated_at: ts });
}
export async function updateMember(m: Member, patch: Partial<MemberInput>) {
  if (patch.role && patch.role !== 'organizer' && m.role === 'organizer' && m.status === 'active' && (await otherActiveOrganizers(m.trip_id, m.id)) === 0) throw new Error(SOLE_ORGANIZER);
  await db.members.update(m.id, { ...patch, updated_at: now() });
}
/** Members are archived, never deleted, so financial history stays intact. */
export async function setMemberStatus(m: Member, status: Member['status']) {
  if (status === 'archived' && m.role === 'organizer' && (await otherActiveOrganizers(m.trip_id, m.id)) === 0) throw new Error(SOLE_ORGANIZER);
  await db.members.update(m.id, { status, updated_at: now() });
}

export async function addCategory(trip_id: string, input: CategoryInput) {
  const ts = now();
  await db.categories.add({ ...input, id: uid(), trip_id, is_archived: false, created_at: ts, updated_at: ts });
}
export const updateCategory = (id: string, patch: Partial<CategoryInput>) => db.categories.update(id, { ...patch, updated_at: now() });
export const setCategoryArchived = (id: string, is_archived: boolean) => db.categories.update(id, { is_archived, updated_at: now() });

// ---------- Transactions. All rules are enforced here (not in the UI); a server RPC will mirror them later. ----------
const strip = (r: { receipt_blob?: Blob | null }) => { const { receipt_blob, ...rest } = r; return { ...rest, has_receipt: !!receipt_blob }; };
const audit = (trip_id: string, entity_type: AuditLog['entity_type'], entity_id: string, action: AuditLog['action'], before: unknown, after: unknown) =>
  db.audit_logs.add({ id: uid(), trip_id, entity_type, entity_id, action, before, after, created_at: now() });
const TX_TABLES = () => [db.expenses, db.contributions, db.payouts, db.members, db.categories, db.audit_logs];

async function buildExpense(trip_id: string, i: ExpenseInput, existing?: Expense) {
  const members = await db.members.where('trip_id').equals(trip_id).toArray();
  const ids = new Set(members.map((m) => m.id));
  if (!ids.has(i.paid_by)) throw new Error('The payer is not a member of this trip.');
  if (i.participant_ids.some((id) => !ids.has(id))) throw new Error('A participant is not a member of this trip.');
  const cat = await db.categories.get(i.category_id);
  if (!cat || cat.trip_id !== trip_id) throw new Error('Pick a category from this trip.');
  const r = allocate(i.amount_paise, i.split_method, i.participant_ids, i.split_inputs);
  if (!r.ok) throw new Error(r.error);
  return {
    trip_id, title: i.title.trim() || cat.name, amount_paise: i.amount_paise, payers: [{ member_id: i.paid_by, amount_paise: i.amount_paise }],
    payment_mode: i.payment_mode, category_id: cat.id,
    category_name: existing && existing.category_id === cat.id ? existing.category_name : cat.name,
    expense_date: i.expense_date, notes: i.notes.trim(), receipt_blob: i.receipt_blob, split_method: i.split_method, split_inputs: i.split_inputs,
    splits: Object.entries(r.shares).map(([member_id, amount_paise]) => ({ member_id, amount_paise })),
  };
}
export async function addExpense(trip_id: string, i: ExpenseInput): Promise<string> {
  const id = uid();
  await db.transaction('rw', TX_TABLES(), async () => {
    const ts = now();
    const e: Expense = { ...(await buildExpense(trip_id, i)), id, is_deleted: false, version: 1, created_at: ts, updated_at: ts };
    await db.expenses.add(e);
    await audit(trip_id, 'expense', id, 'create', null, strip(e));
  });
  return id;
}
export async function updateExpense(id: string, i: ExpenseInput) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.expenses.get(id);
    if (!old || old.is_deleted) throw new Error('This expense no longer exists.');
    const e: Expense = { ...old, ...(await buildExpense(old.trip_id, i, old)), version: old.version + 1, updated_at: now() };
    await db.expenses.put(e);
    await audit(old.trip_id, 'expense', id, 'update', strip(old), strip(e));
  });
}
export async function deleteExpense(id: string) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.expenses.get(id);
    if (!old || old.is_deleted) return;
    const e = { ...old, is_deleted: true, version: old.version + 1, updated_at: now() };
    await db.expenses.put(e);
    await audit(old.trip_id, 'expense', id, 'delete', strip(old), strip(e));
  });
}

async function checkContribution(trip_id: string, i: { member_id: string; amount_paise: Paise }) {
  if (!Number.isSafeInteger(i.amount_paise) || i.amount_paise <= 0) throw new Error('Enter a valid amount.');
  const m = await db.members.get(i.member_id);
  if (!m || m.trip_id !== trip_id) throw new Error('That person is not a member of this trip.');
}
export async function addContribution(trip_id: string, i: ContributionInput): Promise<string> {
  const id = uid();
  await db.transaction('rw', TX_TABLES(), async () => {
    await checkContribution(trip_id, i);
    const ts = now();
    const c: Contribution = { ...i, id, trip_id, is_deleted: false, version: 1, created_at: ts, updated_at: ts };
    await db.contributions.add(c);
    await audit(trip_id, 'contribution', id, 'create', null, c);
  });
  return id;
}
export async function updateContribution(id: string, i: ContributionInput) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.contributions.get(id);
    if (!old || old.is_deleted) throw new Error('This payment no longer exists.');
    await checkContribution(old.trip_id, i);
    const c = { ...old, ...i, version: old.version + 1, updated_at: now() };
    await db.contributions.put(c);
    await audit(old.trip_id, 'contribution', id, 'update', old, c);
  });
}
export async function deleteContribution(id: string) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.contributions.get(id);
    if (!old || old.is_deleted) return;
    const c = { ...old, is_deleted: true, version: old.version + 1, updated_at: now() };
    await db.contributions.put(c);
    await audit(old.trip_id, 'contribution', id, 'delete', old, c);
  });
}

/** Money the pool holder pays out: refunds of unused advance and reimbursements to friends who paid from their own pocket. */
export interface Payout {
  id: string; trip_id: string; member_id: string; amount_paise: Paise; payment_mode: PaymentMode; payout_date: string;
  is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export type PayoutInput = Pick<Payout, 'member_id' | 'amount_paise' | 'payment_mode' | 'payout_date'>;
export async function addPayout(trip_id: string, i: PayoutInput): Promise<string> {
  const id = uid();
  await db.transaction('rw', TX_TABLES(), async () => {
    await checkContribution(trip_id, i);
    const ts = now();
    const p: Payout = { ...i, id, trip_id, is_deleted: false, version: 1, created_at: ts, updated_at: ts };
    await db.payouts.add(p);
    await audit(trip_id, 'payout', id, 'create', null, p);
  });
  return id;
}
export async function updatePayout(id: string, i: PayoutInput) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.payouts.get(id);
    if (!old || old.is_deleted) throw new Error('This payout no longer exists.');
    await checkContribution(old.trip_id, i);
    const p = { ...old, ...i, version: old.version + 1, updated_at: now() };
    await db.payouts.put(p);
    await audit(old.trip_id, 'payout', id, 'update', old, p);
  });
}
export async function deletePayout(id: string) {
  await db.transaction('rw', TX_TABLES(), async () => {
    const old = await db.payouts.get(id);
    if (!old || old.is_deleted) return;
    const p = { ...old, is_deleted: true, version: old.version + 1, updated_at: now() };
    await db.payouts.put(p);
    await audit(old.trip_id, 'payout', id, 'delete', old, p);
  });
}
