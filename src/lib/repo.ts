import { supabase } from './supabase';
import type { Paise } from './money';
import type { SplitMethod } from './splits';

const opId = () => crypto.randomUUID();

async function rpc<T = unknown>(fn: string, params: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, params);
  if (error) throw new Error(error.message);
  return data as T;
}

// ── Types matching Supabase schema ──────────────────────────────────────────

export type Role = 'organizer' | 'member' | 'read_only';
export type PaymentMode = 'upi' | 'cash';

export interface Profile { id: string; full_name: string; avatar_url: string }
export interface Trip {
  id: string; name: string; destination: string; start_date: string; end_date: string;
  currency: string; budget_paise: number | null; description: string; status: 'active' | 'closed';
  created_at: string; updated_at: string;
}
export interface TripMember {
  id: string; trip_id: string; user_id: string | null; full_name: string; email: string; phone: string;
  role: Role; status: 'active' | 'archived'; created_at: string; updated_at: string;
}
export interface Category {
  id: string; trip_id: string; name: string; icon: string; color: string; description: string;
  is_archived: boolean; created_at: string; updated_at: string;
}
export interface Expense {
  id: string; trip_id: string; title: string; amount_paise: number; payment_mode: PaymentMode;
  category_id: string; category_name: string; expense_date: string; notes: string;
  split_method: SplitMethod; split_inputs: Record<string, number>;
  is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export interface ExpensePayer { id: string; expense_id: string; member_id: string; amount_paise: number }
export interface ExpenseSplit { id: string; expense_id: string; member_id: string; amount_paise: number }
export interface Contribution {
  id: string; trip_id: string; member_id: string; amount_paise: number; payment_mode: PaymentMode;
  contribution_date: string; is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export interface Payout {
  id: string; trip_id: string; member_id: string; amount_paise: number; payment_mode: PaymentMode;
  payout_date: string; is_deleted: boolean; version: number; created_at: string; updated_at: string;
}
export interface AuditLog {
  id: string; trip_id: string; entity_type: string; entity_id: string; action: string;
  before_data: unknown; after_data: unknown; performed_by: string | null; created_at: string;
}
export interface Invite {
  id: string; trip_id: string; role: Role; max_uses: number; used_count: number;
  expires_at: string | null; is_revoked: boolean; created_at: string;
}

// ── Reads ───────────────────────────────────────────────────────────────────

export async function fetchMyTrips(): Promise<Trip[]> {
  const { data, error } = await supabase.from('trips').select('*').order('created_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchTrip(tripId: string): Promise<Trip | null> {
  const { data, error } = await supabase.from('trips').select('*').eq('id', tripId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchMembers(tripId: string): Promise<TripMember[]> {
  const { data, error } = await supabase.from('trip_members').select('*').eq('trip_id', tripId).order('created_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchCategories(tripId: string): Promise<Category[]> {
  const { data, error } = await supabase.from('categories').select('*').eq('trip_id', tripId).order('name');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchExpenses(tripId: string): Promise<Expense[]> {
  const { data, error } = await supabase.from('expenses').select('*').eq('trip_id', tripId).order('expense_date', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface ExpenseWithDetails extends Expense {
  payers: { member_id: string; amount_paise: number }[];
  splits: { member_id: string; amount_paise: number }[];
}

export async function fetchExpenseWithDetails(expenseId: string): Promise<ExpenseWithDetails | null> {
  const { data: expense, error } = await supabase.from('expenses').select('*').eq('id', expenseId).single();
  if (error || !expense) return null;
  const [payersRes, splitsRes] = await Promise.all([
    supabase.from('expense_payers').select('*').eq('expense_id', expenseId),
    supabase.from('expense_splits').select('*').eq('expense_id', expenseId),
  ]);
  return {
    ...expense,
    payers: (payersRes.data ?? []).map(p => ({ member_id: p.member_id, amount_paise: p.amount_paise })),
    splits: (splitsRes.data ?? []).map(s => ({ member_id: s.member_id, amount_paise: s.amount_paise })),
  };
}

export async function fetchExpensePayers(expenseIds: string[]): Promise<ExpensePayer[]> {
  if (!expenseIds.length) return [];
  const { data, error } = await supabase.from('expense_payers').select('*').in('expense_id', expenseIds);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchExpenseSplits(expenseIds: string[]): Promise<ExpenseSplit[]> {
  if (!expenseIds.length) return [];
  const { data, error } = await supabase.from('expense_splits').select('*').in('expense_id', expenseIds);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchContributions(tripId: string): Promise<Contribution[]> {
  const { data, error } = await supabase.from('contributions').select('*').eq('trip_id', tripId).order('contribution_date', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchPayouts(tripId: string): Promise<Payout[]> {
  const { data, error } = await supabase.from('payouts').select('*').eq('trip_id', tripId).order('payout_date', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchAuditLogs(tripId: string): Promise<AuditLog[]> {
  const { data, error } = await supabase.from('audit_logs').select('*').eq('trip_id', tripId).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchInvites(tripId: string): Promise<Invite[]> {
  const { data, error } = await supabase.from('invites').select('*').eq('trip_id', tripId).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchMyMembership(tripId: string, userId: string): Promise<TripMember | null> {
  const { data, error } = await supabase.from('trip_members').select('*')
    .eq('trip_id', tripId).eq('user_id', userId).eq('status', 'active').maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// ── Writes (all via RPC) ────────────────────────────────────────────────────

export interface TripInput {
  name: string; destination: string; start_date: string; end_date: string;
  currency: string; budget_paise: Paise | null; description: string;
}

export async function createTrip(input: TripInput & { organizer_name: string }): Promise<string> {
  const result = await rpc<{ trip_id: string }>('create_trip', {
    p_client_op_id: opId(),
    p_name: input.name, p_destination: input.destination,
    p_start_date: input.start_date, p_end_date: input.end_date,
    p_currency: input.currency, p_budget_paise: input.budget_paise,
    p_description: input.description, p_organizer_name: input.organizer_name,
  });
  return result.trip_id;
}

export async function updateTrip(tripId: string, patch: Partial<TripInput>): Promise<void> {
  await rpc('update_trip', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_name: patch.name ?? null, p_destination: patch.destination ?? null,
    p_start_date: patch.start_date ?? null, p_end_date: patch.end_date ?? null,
    p_currency: patch.currency ?? null,
    p_budget_paise: 'budget_paise' in patch ? (patch.budget_paise ?? -1) : null,
    p_description: patch.description ?? null,
  });
}

export async function setTripStatus(tripId: string, status: 'active' | 'closed'): Promise<void> {
  if (status === 'closed') await rpc('close_trip', { p_client_op_id: opId(), p_trip_id: tripId });
  else await rpc('reopen_trip', { p_client_op_id: opId(), p_trip_id: tripId });
}

export type MemberInput = { full_name: string; email: string; phone: string; role: Role };

export async function addMember(tripId: string, input: MemberInput): Promise<void> {
  await rpc('add_member', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_full_name: input.full_name, p_email: input.email, p_phone: input.phone, p_role: input.role,
  });
}

export async function updateMember(memberId: string, patch: Partial<MemberInput & { status: 'active' | 'archived' }>): Promise<void> {
  await rpc('update_member', {
    p_client_op_id: opId(), p_member_id: memberId,
    p_full_name: patch.full_name ?? null, p_email: patch.email ?? null,
    p_phone: patch.phone ?? null, p_role: patch.role ?? null, p_status: patch.status ?? null,
  });
}

export async function revokeMember(tripId: string, memberId: string): Promise<void> {
  await rpc('revoke_member', { p_client_op_id: opId(), p_trip_id: tripId, p_member_id: memberId });
}

export type CategoryInput = { name: string; icon: string; color: string; description: string };

export async function addCategory(tripId: string, input: CategoryInput): Promise<void> {
  await rpc('add_category', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_name: input.name, p_icon: input.icon, p_color: input.color, p_description: input.description,
  });
}

export async function updateCategory(categoryId: string, patch: Partial<CategoryInput & { is_archived: boolean }>): Promise<void> {
  await rpc('update_category', {
    p_client_op_id: opId(), p_category_id: categoryId,
    p_name: patch.name ?? null, p_icon: patch.icon ?? null, p_color: patch.color ?? null,
    p_description: patch.description ?? null, p_is_archived: patch.is_archived ?? null,
  });
}

export interface ExpenseInput {
  title: string; amount_paise: Paise; paid_by: string; payment_mode: PaymentMode;
  category_id: string; expense_date: string; notes: string;
  split_method: SplitMethod; participant_ids: string[]; split_inputs: Record<string, number>;
}

export async function addExpense(tripId: string, input: ExpenseInput): Promise<string> {
  const result = await rpc<{ expense_id: string }>('add_expense', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_title: input.title, p_amount_paise: input.amount_paise, p_paid_by: input.paid_by,
    p_payment_mode: input.payment_mode, p_category_id: input.category_id,
    p_expense_date: input.expense_date, p_notes: input.notes,
    p_split_method: input.split_method, p_participant_ids: input.participant_ids,
    p_split_inputs: input.split_inputs,
  });
  return result.expense_id;
}

export async function updateExpense(expenseId: string, expectedVersion: number, input: ExpenseInput): Promise<void> {
  await rpc('update_expense', {
    p_client_op_id: opId(), p_expense_id: expenseId, p_expected_version: expectedVersion,
    p_title: input.title, p_amount_paise: input.amount_paise, p_paid_by: input.paid_by,
    p_payment_mode: input.payment_mode, p_category_id: input.category_id,
    p_expense_date: input.expense_date, p_notes: input.notes,
    p_split_method: input.split_method, p_participant_ids: input.participant_ids,
    p_split_inputs: input.split_inputs,
  });
}

export async function deleteExpense(expenseId: string): Promise<void> {
  await rpc('delete_expense', { p_client_op_id: opId(), p_expense_id: expenseId });
}

export async function fetchContribution(id: string): Promise<Contribution | null> {
  const { data, error } = await supabase.from('contributions').select('*').eq('id', id).single();
  if (error || !data) return null;
  return data;
}

export async function fetchPayout(id: string): Promise<Payout | null> {
  const { data, error } = await supabase.from('payouts').select('*').eq('id', id).single();
  if (error || !data) return null;
  return data;
}

export type ContributionInput = { member_id: string; amount_paise: Paise; payment_mode: PaymentMode; contribution_date: string };

export async function addContribution(tripId: string, input: ContributionInput): Promise<string> {
  const result = await rpc<{ contribution_id: string }>('add_contribution', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_member_id: input.member_id, p_amount_paise: input.amount_paise,
    p_payment_mode: input.payment_mode, p_contribution_date: input.contribution_date,
  });
  return result.contribution_id;
}

export async function updateContribution(contributionId: string, input: ContributionInput): Promise<void> {
  await rpc('update_contribution', {
    p_client_op_id: opId(), p_contribution_id: contributionId,
    p_member_id: input.member_id, p_amount_paise: input.amount_paise,
    p_payment_mode: input.payment_mode, p_contribution_date: input.contribution_date,
  });
}

export async function deleteContribution(contributionId: string): Promise<void> {
  await rpc('delete_contribution', { p_client_op_id: opId(), p_contribution_id: contributionId });
}

export type PayoutInput = { member_id: string; amount_paise: Paise; payment_mode: PaymentMode; payout_date: string };

export async function addPayout(tripId: string, input: PayoutInput): Promise<string> {
  const result = await rpc<{ payout_id: string }>('add_payout', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_member_id: input.member_id, p_amount_paise: input.amount_paise,
    p_payment_mode: input.payment_mode, p_payout_date: input.payout_date,
  });
  return result.payout_id;
}

export async function updatePayout(payoutId: string, input: PayoutInput): Promise<void> {
  await rpc('update_payout', {
    p_client_op_id: opId(), p_payout_id: payoutId,
    p_member_id: input.member_id, p_amount_paise: input.amount_paise,
    p_payment_mode: input.payment_mode, p_payout_date: input.payout_date,
  });
}

export async function deletePayout(payoutId: string): Promise<void> {
  await rpc('delete_payout', { p_client_op_id: opId(), p_payout_id: payoutId });
}

// ── Invites ─────────────────────────────────────────────────────────────────

async function hashToken(token: string): Promise<string> {
  const enc = new TextEncoder().encode(token);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function createInvite(tripId: string, role: Role = 'member', maxUses = 10, expiresAt: string | null = null): Promise<{ token: string; link: string }> {
  const token = crypto.randomUUID();
  const hash = await hashToken(token);
  await rpc('create_invite', {
    p_client_op_id: opId(), p_trip_id: tripId,
    p_token_hash: hash, p_role: role, p_max_uses: maxUses,
    p_expires_at: expiresAt,
  });
  const link = `${window.location.origin}${import.meta.env.BASE_URL}#/join/${token}`;
  return { token, link };
}

export async function redeemInvite(token: string): Promise<{ trip_id?: string; member_id: string; already_member?: boolean }> {
  const hash = await hashToken(token);
  return rpc('redeem_invite', { p_client_op_id: opId(), p_token_hash: hash });
}
