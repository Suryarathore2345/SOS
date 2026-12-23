import { useEffect, useState, useCallback } from 'react';
import { computeLedger, type Ledger } from './ledger';
import {
  fetchMembers, fetchExpenses, fetchExpensePayers, fetchExpenseSplits,
  fetchContributions, fetchPayouts, fetchAuditLogs, fetchCategories,
} from './repo';
import { fetchWithCache } from './offlineCache';
import type { Member, Expense, Contribution, Payout, AuditLog, Category } from './db';

interface LedgerData {
  members: Member[];
  expenses: Expense[];
  contributions: Contribution[];
  payouts: Payout[];
  audit: AuditLog[];
  categories: Category[];
  ledger: Ledger;
}

export function useLedgerData(tripId?: string): LedgerData | undefined | null {
  const [data, setData] = useState<LedgerData | undefined | null>(undefined);

  const refresh = useCallback(async () => {
    if (!tripId) { setData(null); return; }
    try {

    const [rawMembers, rawExpenses, rawContributions, rawPayouts, rawAudit, categories] = await Promise.all([
      fetchWithCache(`members.${tripId}`, () => fetchMembers(tripId)),
      fetchWithCache(`expenses.${tripId}`, () => fetchExpenses(tripId)),
      fetchWithCache(`contributions.${tripId}`, () => fetchContributions(tripId)),
      fetchWithCache(`payouts.${tripId}`, () => fetchPayouts(tripId)),
      fetchWithCache(`audit.${tripId}`, () => fetchAuditLogs(tripId)),
      fetchWithCache(`categories.${tripId}`, () => fetchCategories(tripId)),
    ]);

    const expenseIds = rawExpenses.map(e => e.id);
    const cacheKey = `payers_splits.${tripId}`;
    const [payers, splits] = await fetchWithCache(cacheKey, () => Promise.all([
      fetchExpensePayers(expenseIds),
      fetchExpenseSplits(expenseIds),
    ]));

    const payersByExpense = new Map<string, { member_id: string; amount_paise: number }[]>();
    for (const p of payers) {
      const list = payersByExpense.get(p.expense_id) ?? [];
      list.push({ member_id: p.member_id, amount_paise: p.amount_paise });
      payersByExpense.set(p.expense_id, list);
    }

    const splitsByExpense = new Map<string, { member_id: string; amount_paise: number }[]>();
    for (const s of splits) {
      const list = splitsByExpense.get(s.expense_id) ?? [];
      list.push({ member_id: s.member_id, amount_paise: s.amount_paise });
      splitsByExpense.set(s.expense_id, list);
    }

    // Bridge Supabase types to Dexie types for computeLedger compatibility
    const members: Member[] = rawMembers.map(m => ({
      id: m.id, trip_id: m.trip_id, full_name: m.full_name, email: m.email, phone: m.phone,
      role: m.role, status: m.status, created_at: m.created_at, updated_at: m.updated_at,
    }));

    const expenses: Expense[] = rawExpenses.map(e => ({
      id: e.id, trip_id: e.trip_id, title: e.title, amount_paise: e.amount_paise,
      payers: payersByExpense.get(e.id) ?? [],
      payment_mode: e.payment_mode, category_id: e.category_id, category_name: e.category_name,
      expense_date: e.expense_date, notes: e.notes, receipt_blob: null,
      split_method: e.split_method, split_inputs: e.split_inputs as Record<string, number>,
      splits: splitsByExpense.get(e.id) ?? [],
      is_deleted: e.is_deleted, version: e.version, created_at: e.created_at, updated_at: e.updated_at,
    }));

    const contributions: Contribution[] = rawContributions.map(c => ({
      id: c.id, trip_id: c.trip_id, member_id: c.member_id, amount_paise: c.amount_paise,
      payment_mode: c.payment_mode, contribution_date: c.contribution_date,
      is_deleted: c.is_deleted, version: c.version, created_at: c.created_at, updated_at: c.updated_at,
    }));

    const payouts: Payout[] = rawPayouts.map(p => ({
      id: p.id, trip_id: p.trip_id, member_id: p.member_id, amount_paise: p.amount_paise,
      payment_mode: p.payment_mode, payout_date: p.payout_date,
      is_deleted: p.is_deleted, version: p.version, created_at: p.created_at, updated_at: p.updated_at,
    }));

    const audit: AuditLog[] = rawAudit.map(a => ({
      id: a.id, trip_id: a.trip_id,
      entity_type: a.entity_type as AuditLog['entity_type'],
      entity_id: a.entity_id,
      action: a.action as AuditLog['action'],
      before: a.before_data, after: a.after_data, created_at: a.created_at,
    }));

    const ledger = computeLedger(members, expenses, contributions, payouts);
    setData({ members, expenses, contributions, payouts, audit, categories, ledger });

    } catch {
      // All fetches use fetchWithCache — if even cache fails, show nothing
      setData(null);
    }
  }, [tripId]);

  useEffect(() => { refresh(); }, [refresh]);

  return data;
}

export { type LedgerData };
