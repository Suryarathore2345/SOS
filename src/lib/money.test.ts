import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { formatINR, formatPlain, parseAmountToPaise } from './money';

describe('money', () => {
  it('parses valid amounts to integer paise', () => {
    expect(parseAmountToPaise('1,250.5')).toBe(125050);
    expect(parseAmountToPaise('99')).toBe(9900);
    expect(parseAmountToPaise('0.07')).toBe(7);
  });
  it('rejects zero, negative and malformed input', () => {
    for (const bad of ['', '0', '0.00', '-5', 'abc', '1.234', '.5']) expect(parseAmountToPaise(bad)).toBeNull();
  });
  it('formats with Indian grouping', () => {
    expect(formatINR(12500000)).toBe('₹1,25,000');
    expect(formatINR(125050)).toBe('₹1,250.50');
    expect(formatINR(-500)).toBe('−₹5');
  });
  it('round-trips any positive paise value', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 100_000_000_000 }), (n) => parseAmountToPaise(formatPlain(n)) === n));
  });
});
