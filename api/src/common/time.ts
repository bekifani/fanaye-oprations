// Date helpers. Business dates are "YYYY-MM-DD" keys in the company timezone.
// Date-only columns (@db.Date) are stored as UTC midnight of that key.

export const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD from a Date (its UTC date part). */
export function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Today's date key in the company timezone (offset in minutes, e.g. 180 for UTC+3). */
export function todayKey(offsetMinutes: number, now: Date = new Date()): string {
  return dayKey(new Date(now.getTime() + offsetMinutes * 60000));
}

export function isValidKey(key: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(new Date(key + 'T00:00:00Z').getTime());
}

/** Value for a @db.Date column from a date key. */
export function dateOnly(key: string): Date {
  return new Date(key + 'T00:00:00.000Z');
}

export function addDays(key: string, days: number): string {
  return dayKey(new Date(dateOnly(key).getTime() + days * DAY_MS));
}

export function addMonths(key: string, months: number): string {
  const d = dateOnly(key);
  d.setUTCMonth(d.getUTCMonth() + months);
  return dayKey(d);
}

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((dateOnly(b).getTime() - dateOnly(a).getTime()) / DAY_MS);
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function weekdayIso(key: string): number {
  const d = dateOnly(key).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Saturday: the day weekly checklists and weekly recurring tasks are due. */
export const WEEKLY_WORKDAY = 6;

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function weekdayName(key: string): string {
  return WEEKDAY_NAMES[weekdayIso(key) - 1];
}

/** Saturday of the Monday-start week that contains `dateKey`. */
export function saturdayOfWeek(dateKey: string): string {
  const monday = addDays(dateKey, -(weekdayIso(dateKey) - 1));
  return addDays(monday, WEEKLY_WORKDAY - 1);
}

/** Minutes since local midnight for an instant, in the company timezone. */
export function localMinutes(d: Date, offsetMinutes: number): number {
  const l = new Date(d.getTime() + offsetMinutes * 60000);
  return l.getUTCHours() * 60 + l.getUTCMinutes();
}

/** "08:30" -> 510 */
export function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function minutesBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Parses an optional ISO date/datetime string; returns null for empty values. */
export function parseOptionalDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
