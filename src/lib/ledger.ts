import type { Contribution, Expense, Member, Payout } from './db';
import type { Paise } from './money';

export interface MemberBalance { member_id: string; is_holder: boolean; contributed: Paise; share: Paise; paid_personally: Paise; paid_out: Paise; net: Paise }
export interface Transfer { member_id: string; amount_paise: Paise }
export interface Ledger {
  holder_id: string | null; balances: MemberBalance[]; pool_cash: Paise; total_collected: Paise; total_spent: Paise;
  total_paid_out: Paise; holder_share: Paise; owes: Transfer[]; due: Transfer[];
}

/** The pool holder is the earliest active organizer: they collect the money and pay the bills. */
export function getHolder(members: Member[]): Member | undefined {
  const active = members.filter((m) => m.status === 'active').sort((a, b) => a.created_at.localeCompare(b.created_at));
  return active.find((m) => m.role === 'organizer') ?? active[0];
}

/**
 * Rules: expenses the holder pays come out of the pool; a friend who pays is owed back by the pool;
 * the holder's own share of every expense is covered by the holder, never from friends' advances.
 * net > 0: the pool owes the member. net < 0: the member owes the pool.
 * Invariant: the sum of all nets equals pool_cash.
 */
export function computeLedger(members: Member[], expenses: Expense[], contributions: Contribution[], payouts: Payout[]): Ledger {
  const holder = getHolder(members);
  const hid = holder?.id ?? null;
  const bal = new Map<string, MemberBalance>(members.map((m) => [m.id, { member_id: m.id, is_holder: m.id === hid, contributed: 0, share: 0, paid_personally: 0, paid_out: 0, net: 0 }]));
  let holderPaid = 0, totalSpent = 0;
  for (const e of expenses.filter((x) => !x.is_deleted)) {
    totalSpent += e.amount_paise;
    for (const s of e.splits) { const b = bal.get(s.member_id); if (b) b.share += s.amount_paise; }
    for (const p of e.payers) {
      if (p.member_id === hid) holderPaid += p.amount_paise;
      else { const b = bal.get(p.member_id); if (b) b.paid_personally += p.amount_paise; }
    }
  }
  for (const c of contributions.filter((x) => !x.is_deleted)) { const b = bal.get(c.member_id); if (b) b.contributed += c.amount_paise; }
  for (const p of payouts.filter((x) => !x.is_deleted)) { const b = bal.get(p.member_id); if (b) b.paid_out += p.amount_paise; }
  const balances = [...bal.values()];
  for (const b of balances) b.net = b.is_holder ? b.contributed - b.paid_out : b.contributed + b.paid_personally - b.share - b.paid_out;
  const sum = (f: (b: MemberBalance) => number) => balances.reduce((a, b) => a + f(b), 0);
  const holder_share = hid ? (bal.get(hid)?.share ?? 0) : 0;
  const total_collected = sum((b) => b.contributed), total_paid_out = sum((b) => b.paid_out);
  const others = balances.filter((b) => !b.is_holder);
  return {
    holder_id: hid, balances, total_collected, total_paid_out, total_spent: totalSpent, holder_share,
    pool_cash: total_collected - total_paid_out - holderPaid + holder_share,
    owes: others.filter((b) => b.net < 0).map((b) => ({ member_id: b.member_id, amount_paise: -b.net })).sort((a, b) => b.amount_paise - a.amount_paise),
    due: others.filter((b) => b.net > 0).map((b) => ({ member_id: b.member_id, amount_paise: b.net })).sort((a, b) => b.amount_paise - a.amount_paise),
  };
}
