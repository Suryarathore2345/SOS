import { describe, expect, it } from 'vitest';
import { computeLedger } from './ledger';
import type { Contribution, Expense, Member, Payout } from './db';

const mem = (id: string, role: Member['role'] = 'member'): Member => ({ id, trip_id: 't', full_name: id, email: '', phone: '', role, status: 'active', created_at: id === 'org' ? 'a' : `b${id}`, updated_at: '' });
const exp = (amount: number, by: string, shares: Record<string, number>): Expense => ({
  id: String(Math.random()), trip_id: 't', title: 'x', amount_paise: amount, payers: [{ member_id: by, amount_paise: amount }], payment_mode: 'upi', category_id: 'c', category_name: 'c',
  expense_date: '2026-12-20', notes: '', receipt_blob: null, split_method: 'exact', split_inputs: {}, splits: Object.entries(shares).map(([member_id, amount_paise]) => ({ member_id, amount_paise })),
  is_deleted: false, version: 1, created_at: '', updated_at: '',
});
const con = (member_id: string, amount_paise: number): Contribution => ({ id: member_id, trip_id: 't', member_id, amount_paise, payment_mode: 'upi', contribution_date: '', is_deleted: false, version: 1, created_at: '', updated_at: '' });
const friends = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'];
const members = [mem('org', 'organizer'), ...friends.map((f) => mem(f))];
const all = (v: number) => Object.fromEntries(['org', ...friends].map((i) => [i, v]));
const contribs = friends.map((f) => con(f, 300000));
const sumNet = (l: ReturnType<typeof computeLedger>) => l.balances.reduce((a, b) => a + b.net, 0);

describe('computeLedger', () => {
  it('₹21,000 collected, ₹8,000 hotel split 8 ways: pool ₹14,000 and every friend has ₹2,000 advance', () => {
    const l = computeLedger(members, [exp(800000, 'org', all(100000))], contribs, []);
    expect(l.pool_cash).toBe(1400000);
    expect(l.due.map((d) => d.amount_paise)).toEqual(Array(7).fill(200000));
    expect(l.balances.find((b) => b.member_id === 'org')?.net).toBe(0);
    expect(sumNet(l)).toBe(l.pool_cash);
  });
  it('after ₹24,000 more the pool is −₹7,000 and each friend owes ₹1,000', () => {
    const l = computeLedger(members, [exp(800000, 'org', all(100000)), exp(2400000, 'org', all(300000))], contribs, []);
    expect(l.pool_cash).toBe(-700000);
    expect(l.owes.map((d) => d.amount_paise)).toEqual(Array(7).fill(100000));
    expect(l.due).toEqual([]);
    expect(sumNet(l)).toBe(l.pool_cash);
  });
  it('a friend paying from their pocket is owed back by the pool', () => {
    const l = computeLedger(members, [exp(800000, 'org', all(100000)), exp(50000, 'f1', all(6250))], contribs, []);
    expect(l.balances.find((b) => b.member_id === 'f1')?.net).toBe(243750);
    expect(l.pool_cash).toBe(1406250);
    expect(sumNet(l)).toBe(l.pool_cash);
  });
  it('payouts and received money settle balances; deleted transactions are ignored', () => {
    const po: Payout = { id: 'p', trip_id: 't', member_id: 'f1', amount_paise: 200000, payment_mode: 'cash', payout_date: '', is_deleted: false, version: 1, created_at: '', updated_at: '' };
    const gone = { ...exp(999999, 'org', all(125000)), is_deleted: true };
    const l = computeLedger(members, [exp(800000, 'org', all(100000)), gone], contribs, [po]);
    expect(l.due).toHaveLength(6);
    expect(l.pool_cash).toBe(1200000);
    expect(sumNet(l)).toBe(l.pool_cash);
  });
});
