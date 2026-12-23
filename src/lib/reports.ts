import type { Expense } from './db';
import type { Paise } from './money';

export interface Summary {
  total: Paise; count: number; today: Paise; largest: Expense | null;
  by_category: { id: string; name: string; amount: Paise }[];
  by_day: { date: string; amount: Paise }[];
  by_member: { member_id: string; amount: Paise }[];
}

function fillDays(days: Map<string, number>): { date: string; amount: number }[] {
  const keys = [...days.keys()].sort();
  if (!keys.length) return [];
  const out: { date: string; amount: number }[] = [];
  let t = Date.parse(`${keys[0]}T00:00:00Z`);
  const end = Date.parse(`${keys[keys.length - 1]}T00:00:00Z`);
  for (let i = 0; t <= end && i < 366; i++, t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    out.push({ date: d, amount: days.get(d) ?? 0 });
  }
  return out;
}

/** Spending summary from non-deleted expenses. Days with no spending inside the range are included as zero. */
export function summarize(expenses: Expense[], today: string): Summary {
  const cat = new Map<string, { id: string; name: string; amount: number }>();
  const day = new Map<string, number>(), mem = new Map<string, number>();
  let total = 0, todayTotal = 0, count = 0, largest: Expense | null = null;
  for (const e of expenses) {
    if (e.is_deleted) continue;
    count++; total += e.amount_paise;
    if (e.expense_date === today) todayTotal += e.amount_paise;
    if (!largest || e.amount_paise > largest.amount_paise) largest = e;
    const c = cat.get(e.category_id) ?? { id: e.category_id, name: e.category_name, amount: 0 };
    c.amount += e.amount_paise; cat.set(e.category_id, c);
    day.set(e.expense_date, (day.get(e.expense_date) ?? 0) + e.amount_paise);
    for (const s of e.splits) mem.set(s.member_id, (mem.get(s.member_id) ?? 0) + s.amount_paise);
  }
  return {
    total, count, today: todayTotal, largest,
    by_category: [...cat.values()].sort((a, b) => b.amount - a.amount),
    by_day: fillDays(day),
    by_member: [...mem.entries()].map(([member_id, amount]) => ({ member_id, amount })).sort((a, b) => b.amount - a.amount),
  };
}
