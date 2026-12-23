import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { allocate, parseScaled } from './splits';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${String(i).padStart(2, '0')}`);
const total = fc.integer({ min: 1, max: 100_000_000_000 });
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

describe('allocate', () => {
  it('equal split always adds up and differs by at most 1 paise', () => {
    fc.assert(fc.property(total, fc.integer({ min: 1, max: 40 }), (t, n) => {
      const r = allocate(t, 'equal', ids(n), {});
      if (!r.ok) return false;
      const v = Object.values(r.shares);
      return sum(r.shares) === t && Math.max(...v) - Math.min(...v) <= 1;
    }));
  });
  it('is deterministic regardless of participant order', () => {
    fc.assert(fc.property(total, fc.integer({ min: 2, max: 20 }), (t, n) => {
      const a = allocate(t, 'equal', ids(n), {}), b = allocate(t, 'equal', [...ids(n)].reverse(), {});
      return JSON.stringify(a) === JSON.stringify(b) || (a.ok && b.ok && ids(n).every((id) => a.shares[id] === b.shares[id]));
    }));
  });
  it('weighted split adds up exactly and never goes negative', () => {
    fc.assert(fc.property(total, fc.array(fc.integer({ min: 1, max: 100000 }), { minLength: 1, maxLength: 15 }), (t, w) => {
      const r = allocate(t, 'weighted', ids(w.length), Object.fromEntries(w.map((x, i) => [ids(w.length)[i]!, x])));
      return r.ok && sum(r.shares) === t && Object.values(r.shares).every((x) => x >= 0);
    }));
  });
  it('splits ₹100 three ways as 33.34 / 33.33 / 33.33', () => {
    const r = allocate(10000, 'equal', ['a', 'b', 'c'], {});
    expect(r.ok && r.shares).toEqual({ a: 3334, b: 3333, c: 3333 });
  });
  it('validates percentage and exact totals', () => {
    expect(allocate(10000, 'percentage', ['a', 'b'], { a: 6000, b: 3950 }).ok).toBe(false);
    expect(allocate(10000, 'percentage', ['a', 'b'], { a: 6000, b: 4000 })).toEqual({ ok: true, shares: { a: 6000, b: 4000 } });
    expect(allocate(10000, 'exact', ['a', 'b'], { a: 9000, b: 500 }).ok).toBe(false);
    expect(allocate(10000, 'exact', ['a', 'b'], { a: 9000, b: 1000 }).ok).toBe(true);
  });
  it('rejects empty participants and parses decimals', () => {
    expect(allocate(100, 'equal', [], {}).ok).toBe(false);
    expect(parseScaled('12.5')).toBe(1250);
    expect(parseScaled('0')).toBeNull();
  });
});
