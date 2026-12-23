import type { AuditLog, Category, Contribution, Expense, Member, Payout, Trip } from './db';
import type { Ledger } from './ledger';
import { formatPlain } from './money';
import { summarize } from './reports';

export interface ExportData { trip: Trip; members: Member[]; categories: Category[]; expenses: Expense[]; contributions: Contribution[]; payouts: Payout[]; audit: AuditLog[]; ledger: Ledger }
type Cell = string | number;

const esc = (v: Cell) => {
  // Cells that start with = + - @ could run as formulas in Excel, so they get a leading apostrophe.
  let s = typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : String(v);
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
};
/** UTF-8 CSV with a BOM so Excel shows ₹ and names correctly. */
export const toCsv = (rows: Cell[][]) => `\ufeff${rows.map((r) => r.map(esc).join(',')).join('\r\n')}\r\n`;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
const nameOf = (d: ExportData) => (id: string) => d.members.find((m) => m.id === id)?.full_name ?? '?';

export function transactionsCsv(d: ExportData): string {
  const n = nameOf(d);
  const rows: { date: string; at: string; cells: Cell[] }[] = [
    ...d.expenses.filter((e) => !e.is_deleted).map((e) => ({ date: e.expense_date, at: e.created_at, cells: [e.expense_date, 'expense', e.title, e.category_name, n(e.payers[0]?.member_id ?? ''), formatPlain(e.amount_paise), e.payment_mode, e.splits.map((s) => `${n(s.member_id)} ${formatPlain(s.amount_paise)}`).join('; '), e.notes] })),
    ...d.contributions.filter((c) => !c.is_deleted).map((c) => ({ date: c.contribution_date, at: c.created_at, cells: [c.contribution_date, 'money_received', 'Money received', '', n(c.member_id), formatPlain(c.amount_paise), c.payment_mode, '', ''] })),
    ...d.payouts.filter((p) => !p.is_deleted).map((p) => ({ date: p.payout_date, at: p.created_at, cells: [p.payout_date, 'paid_out', 'Paid out', '', n(p.member_id), formatPlain(p.amount_paise), p.payment_mode, '', ''] })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at));
  return toCsv([['date', 'type', 'title', 'category', 'person', `amount_${d.trip.currency.toLowerCase()}`, 'payment_mode', 'split_with', 'notes'], ...rows.map((r) => r.cells)]);
}

export function membersCsv(d: ExportData): string {
  const n = nameOf(d);
  return toCsv([
    ['member', 'is_collector', `contributed_${d.trip.currency.toLowerCase()}`, 'share', 'paid_personally', 'paid_out', 'net', 'status'],
    ...d.ledger.balances.map((b) => [n(b.member_id), b.is_holder ? 'yes' : 'no', formatPlain(b.contributed), formatPlain(b.share), formatPlain(b.paid_personally), formatPlain(b.paid_out), formatPlain(b.net), b.is_holder ? 'collector' : b.net > 0 ? 'gets_back' : b.net < 0 ? 'owes' : 'settled']),
  ]);
}

/** Full-fidelity backup (amounts in paise, deleted rows and audit log included, receipt images left out). */
export function backupJson(d: ExportData): string {
  const { ledger: _ledger, ...rest } = d;
  void _ledger;
  const expenses = d.expenses.map(({ receipt_blob, ...e }) => ({ ...e, has_receipt: !!receipt_blob }));
  return JSON.stringify({ format: 'sos-backup', version: 1, exported_at: new Date().toISOString(), ...rest, expenses }, null, 2);
}

/** Opens the share sheet on phones (WhatsApp, Drive...) and downloads on desktop. */
export async function deliver(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const pdfMoney = (p: number, cur: string) => `${p < 0 ? '-' : ''}${cur === 'INR' ? 'Rs' : cur} ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(p) / 100)}`;

/** PDF summary. The built-in PDF font has no rupee sign, so amounts are written as "Rs". */
export async function tripPdf(d: ExportData, today: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF();
  const cur = d.trip.currency, m = (p: number) => pdfMoney(p, cur), n = nameOf(d), L = d.ledger, S = summarize(d.expenses, today);
  const end = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  const head = { fillColor: [23, 50, 77] as [number, number, number] };
  doc.setFontSize(18); doc.text(`SOS - ${d.trip.name}`, 14, 18);
  doc.setFontSize(10); doc.text(`${[d.trip.destination, `${d.trip.start_date} to ${d.trip.end_date}`].filter(Boolean).join(' | ')}  (generated ${today})`, 14, 25);
  autoTable(doc, { startY: 30, head: [['Summary', '']], body: [['Total spent', m(S.total)], ['Money collected', m(L.total_collected)], ['Paid out', m(L.total_paid_out)], ['Pool balance', m(L.pool_cash)], ...(d.trip.budget_paise != null ? [['Budget', m(d.trip.budget_paise)]] : [])], headStyles: head, styles: { fontSize: 10 } });
  autoTable(doc, { startY: end(), head: [['Category', 'Amount']], body: S.by_category.map((c) => [c.name, m(c.amount)]), headStyles: head, styles: { fontSize: 10 } });
  autoTable(doc, { startY: end(), head: [['Member', 'Gave', 'Share', 'Balance']], body: L.balances.map((b) => [n(b.member_id) + (b.is_holder ? ' (collector)' : ''), m(b.contributed), m(b.share), b.is_holder ? '-' : b.net > 0 ? `Gets back ${m(b.net)}` : b.net < 0 ? `Owes ${m(-b.net)}` : 'Settled']), headStyles: head, styles: { fontSize: 10 } });
  const tx = [
    ...d.expenses.filter((e) => !e.is_deleted).map((e) => [e.expense_date, 'Expense', e.title, n(e.payers[0]?.member_id ?? ''), m(e.amount_paise)]),
    ...d.contributions.filter((c) => !c.is_deleted).map((c) => [c.contribution_date, 'Received', '', n(c.member_id), m(c.amount_paise)]),
    ...d.payouts.filter((p) => !p.is_deleted).map((p) => [p.payout_date, 'Paid out', '', n(p.member_id), m(p.amount_paise)]),
  ].sort((a, b) => a[0]!.localeCompare(b[0]!));
  autoTable(doc, { startY: end(), head: [['Date', 'Type', 'Title', 'Person', 'Amount']], body: tx, headStyles: head, styles: { fontSize: 9 } });
  return doc.output('blob');
}
