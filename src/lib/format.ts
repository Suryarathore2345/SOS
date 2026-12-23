const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Formats a plain 'YYYY-MM-DD' date (no timezone shifts). */
export const formatDate = (d: string) => (d ? dateFmt.format(new Date(`${d}T00:00:00Z`)) : '');
export const formatDateRange = (a: string, b: string) => `${formatDate(a)} – ${formatDate(b)}`;
export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
/** Today's date in India (YYYY-MM-DD), regardless of the device timezone. */
export const todayIST = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const formatDayShort = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`));
