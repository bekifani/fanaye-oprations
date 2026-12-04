/** Shared finance helpers. Amounts from the API are whole currency units (ETB). */

export type Preset = 'month' | 'last' | 'six';

export const PRESET_LABEL: Record<Preset, string> = {
  month: 'This month',
  last: 'Last month',
  six: 'Last 6 months',
};

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Local date range for a preset. */
export function rangeFor(p: Preset): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (p === 'month') return { from: ymd(new Date(y, m, 1)), to: ymd(now) };
  if (p === 'last') return { from: ymd(new Date(y, m - 1, 1)), to: ymd(new Date(y, m, 0)) };
  return { from: ymd(new Date(y, m - 5, 1)), to: ymd(now) };
}

export function currentMonth(): string {
  return ymd(new Date()).slice(0, 7);
}

export function money(n?: number | null): string {
  if (n === null || n === undefined) return '—';
  return `ETB ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "2026-11" -> "Nov 2026" */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export const PAYMENT_KINDS = [
  { value: 'SUBSCRIPTION', label: 'Subscription' },
  { value: 'SALE', label: 'Sale' },
  { value: 'OTHER_INCOME', label: 'Other income' },
];

export const PAYMENT_METHODS = ['Cash', 'Bank transfer', 'Mobile money', 'Card', 'Other'];

export const COST_CATEGORIES = ['Rent', 'Utilities', 'Software', 'Marketing', 'Transport', 'Equipment', 'Supplies', 'Other'];
