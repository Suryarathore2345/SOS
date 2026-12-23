import type { Paise } from './money';

export type SplitMethod = 'equal' | 'exact' | 'percentage' | 'weighted';
export type SplitResult = { ok: true; shares: Record<string, Paise> } | { ok: false; error: string };
const fail = (error: string): SplitResult => ({ ok: false, error });

/** "12.5" -> 1250 (value x100, two decimals max). null if invalid or not positive. */
export function parseScaled(s: string): number | null {
  const t = s.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [i = '0', f = ''] = t.split('.');
  const n = Number(i) * 100 + Number(f.padEnd(2, '0'));
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/**
 * Largest-remainder allocation in exact integer (BigInt) maths. The shares always add up to `total`.
 * Ties on the remainder are broken by ascending member id, so the result never depends on input order.
 */
function quota(total: Paise, ids: string[], weights: bigint[]): Record<string, Paise> {
  const sum = weights.reduce((a, b) => a + b, 0n);
  const T = BigInt(total);
  const rows = ids.map((id, i) => ({ id, share: (T * weights[i]!) / sum, rem: (T * weights[i]!) % sum }));
  let left = T - rows.reduce((a, r) => a + r.share, 0n);
  const order = [...rows].sort((a, b) => (a.rem === b.rem ? (a.id < b.id ? -1 : 1) : a.rem > b.rem ? -1 : 1));
  for (const r of order) { if (left <= 0n) break; r.share += 1n; left -= 1n; }
  return Object.fromEntries(rows.map((r) => [r.id, Number(r.share)]));
}

/**
 * inputs per method: exact = paise; percentage = percent x100; weighted = weight x100; equal = unused.
 */
export function allocate(total: Paise, method: SplitMethod, ids: string[], inputs: Record<string, number>): SplitResult {
  if (!Number.isSafeInteger(total) || total <= 0) return fail('Enter a valid amount');
  const uniq = [...new Set(ids)];
  if (!uniq.length) return fail('Choose at least one person');
  if (method === 'equal') return { ok: true, shares: quota(total, uniq, uniq.map(() => 1n)) };
  const vals = uniq.map((id) => inputs[id]);
  if (vals.some((v) => !v || v <= 0 || !Number.isSafeInteger(v))) return fail('Enter a value for everyone');
  const nums = vals as number[];
  const sum = nums.reduce((a, b) => a + b, 0);
  if (method === 'exact') {
    if (sum !== total) return fail('Amounts must add up to the full amount');
    return { ok: true, shares: Object.fromEntries(uniq.map((id, i) => [id, nums[i]!])) };
  }
  if (method === 'percentage' && sum !== 10000) return fail(`Percentages must add up to 100 (now ${sum / 100})`);
  return { ok: true, shares: quota(total, uniq, nums.map(BigInt)) };
}
