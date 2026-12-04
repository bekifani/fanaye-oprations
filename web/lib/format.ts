/** Display helpers. Business dates are date-only keys (YYYY-MM-DD) and are formatted in UTC so they never shift. */

export function fmtDay(v?: string | Date | null): string {
  if (!v) return '—';
  const s = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) + 'T00:00:00Z' : v;
  const d = new Date(s as any);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'UTC' : undefined });
}

export function fmtDateTime(v?: string | Date | null): string {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtTime(v?: string | Date | null): string {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function fmtMinutes(m?: number | null): string {
  if (!m && m !== 0) return '—';
  const h = Math.floor(m / 60);
  const min = Math.round(m % 60);
  return `${h}h ${String(min).padStart(2, '0')}m`;
}

export function fmtPct(n?: number | null, digits = 0): string {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return `${Number(n).toFixed(digits)}%`;
}

export function fmtNum(n?: number | null, digits = 0): string {
  if (n === null || n === undefined || isNaN(n)) return '—';
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function fmtMoney(cents?: number | null, currency = 'USD'): string {
  if (cents === null || cents === undefined) return '—';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);
}

/** "IN_PROGRESS" -> "In progress" */
export function label(s?: string | null): string {
  if (!s) return '—';
  const t = s.replace(/_/g, ' ').toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function initials(name?: string | null): string {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function todayLong(): string {
  return new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysAgoIso(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

export function daysAheadIso(n: number): string {
  return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
}
