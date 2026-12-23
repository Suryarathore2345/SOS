import type { AuditLog } from './db';
import type { Paise } from './money';

export interface JournalLine { at: string; kind: 'entry' | 'reversal'; entity_type: AuditLog['entity_type']; title: string; amount_paise: Paise; pool_effect: Paise }
type Snap = { title?: string; amount_paise: Paise; payers?: { member_id: string; amount_paise: Paise }[]; splits?: { member_id: string; amount_paise: Paise }[] };

/** How one transaction moves the pool balance (same rule as computeLedger). */
export function poolEffect(type: AuditLog['entity_type'], s: Snap, holderId: string | null): Paise {
  if (type === 'contribution') return s.amount_paise;
  if (type === 'payout') return -s.amount_paise;
  const paid = (s.payers ?? []).filter((p) => p.member_id === holderId).reduce((a, p) => a + p.amount_paise, 0);
  const share = (s.splits ?? []).filter((p) => p.member_id === holderId).reduce((a, p) => a + p.amount_paise, 0);
  return share - paid;
}

/** Append-only journal built from the audit log: edits and deletes appear as reversals, never as erased rows. */
export function buildJournal(audit: AuditLog[], holderId: string | null): JournalLine[] {
  const title = (t: AuditLog['entity_type'], s: Snap) => (t === 'expense' ? (s.title ?? 'Expense') : t === 'contribution' ? 'Money received' : 'Paid out');
  const line = (a: AuditLog, kind: JournalLine['kind'], s: Snap): JournalLine => {
    const eff = poolEffect(a.entity_type, s, holderId);
    return { at: a.created_at, kind, entity_type: a.entity_type, title: title(a.entity_type, s), amount_paise: s.amount_paise, pool_effect: kind === 'reversal' ? -eff : eff };
  };
  const out: JournalLine[] = [];
  for (const a of [...audit].sort((x, y) => x.created_at.localeCompare(y.created_at))) {
    if (a.action !== 'create') out.push(line(a, 'reversal', a.before as Snap));
    if (a.action !== 'delete') out.push(line(a, 'entry', a.after as Snap));
  }
  return out;
}
