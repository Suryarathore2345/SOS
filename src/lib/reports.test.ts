import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { summarize } from './reports';
import { toCsv } from './exporters';
import type { Expense } from './db';

const exp = (amount: number, date: string, cat = 'c1', over: Partial<Expense> = {}): Expense => ({
  id: `${Math.random()}`, trip_id: 't', title: 'x', amount_paise: amount, payers: [{ member_id: 'a', amount_paise: amount }], payment_mode: 'upi', category_id: cat, category_name: cat,
  expense_date: date, notes: '', receipt_blob: null, split_method: 'equal', split_inputs: {}, splits: [{ member_id: 'a', amount_paise: amount }], is_deleted: false, version: 1, created_at: '', updated_at: '', ...over,
});

describe('summarize', () => {
  it('groups by category and day, fills empty days and ignores deleted rows', () => {
    const s = summarize([exp(1000, '2026-12-20', 'food'), exp(500, '2026-12-22', 'food'), exp(2000, '2026-12-22', 'hotel'), exp(9999, '2026-12-21', 'x', { is_deleted: true })], '2026-12-22');
    expect(s.total).toBe(3500);
    expect(s.today).toBe(2500);
    expect(s.by_category.map((c) => [c.id, c.amount])).toEqual([['hotel', 2000], ['food', 1500]]);
    expect(s.by_day).toEqual([{ date: '2026-12-20', amount: 1000 }, { date: '2026-12-21', amount: 0 }, { date: '2026-12-22', amount: 2500 }]);
    expect(s.largest?.amount_paise).toBe(2000);
  });
  it('category, day and member totals always equal the overall total', () => {
    fc.assert(fc.property(fc.array(fc.record({ a: fc.integer({ min: 1, max: 1_000_000 }), d: fc.integer({ min: 1, max: 28 }), c: fc.constantFrom('x', 'y', 'z') }), { maxLength: 30 }), (xs) => {
      const s = summarize(xs.map((x) => exp(x.a, `2026-12-${String(x.d).padStart(2, '0')}`, x.c)), '2026-12-01');
      const sum = (a: { amount: number }[]) => a.reduce((t, r) => t + r.amount, 0);
      return sum(s.by_category) === s.total && sum(s.by_day) === s.total && sum(s.by_member) === s.total;
    }));
  });
});

describe('toCsv', () => {
  it('adds a BOM, escapes quotes and commas, and neutralises formulas', () => {
    const out = toCsv([['a', 'b,c', 'say "hi"', '=SUM(A1)', 12.5]]);
    expect(out.startsWith('\ufeff')).toBe(true);
    expect(out).toContain('a,"b,c","say ""hi""",\'=SUM(A1),12.5');
  });
});
