/** Money is stored everywhere as integer paise (1 rupee = 100 paise). Never use floats for amounts. */
export type Paise = number;

/** Parses user input like "1,250.50" into paise. Returns null for invalid, zero or negative amounts. */
export function parseAmountToPaise(input: string): Paise | null {
  const s = input.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [rupees, frac = ''] = s.split('.');
  const paise = Number(rupees) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null;
}

/** Plain decimal string with two places, e.g. 125050 -> "1250.50". */
export function formatPlain(paise: Paise): string {
  const abs = Math.abs(paise);
  return `${paise < 0 ? '-' : ''}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

const inr = new Intl.NumberFormat('en-IN');

/** Display format with Indian digit grouping, e.g. 12500000 -> "₹1,25,000"; decimals shown only when needed. */
export function formatINR(paise: Paise): string {
  const abs = Math.abs(paise);
  const rupees = inr.format(Math.trunc(abs / 100));
  const p = abs % 100;
  return `${paise < 0 ? '−' : ''}₹${rupees}${p ? `.${String(p).padStart(2, '0')}` : ''}`;
}

/** Format in any trip currency. INR uses Indian grouping via formatINR. */
export function formatMoney(paise: Paise, currency: string): string {
  if (currency === 'INR') return formatINR(paise);
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(paise / 100);
}
