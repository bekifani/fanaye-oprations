import { addDays, dayKey, weekdayIso } from '../common/time';

export type KpiPeriodType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
export type Aggregation = 'SUM' | 'AVERAGE' | 'LATEST';

/**
 * Reporting window containing a date. Weeks run Monday to Sunday.
 * Returns inclusive date keys.
 */ 

export function periodWindow(period: KpiPeriodType | string, dateKey: string): { start: string; end: string } {
  switch (period) {
    case 'DAILY':
      return { start: dateKey, end: dateKey };
    case 'WEEKLY': {
      const start = addDays(dateKey, -(weekdayIso(dateKey) - 1));
      return { start, end: addDays(start, 6) };
    }
    case 'MONTHLY': {
      const y = Number(dateKey.slice(0, 4));
      const m = Number(dateKey.slice(5, 7));
      return {
        start: `${y}-${String(m).padStart(2, '0')}-01`,
        end: dayKey(new Date(Date.UTC(y, m, 0))),
      };
    }
    case 'QUARTERLY': {
      const y = Number(dateKey.slice(0, 4));
      const m = Number(dateKey.slice(5, 7));
      const qStart = Math.floor((m - 1) / 3) * 3; // 0-based month index
      return {
        start: dayKey(new Date(Date.UTC(y, qStart, 1))),
        end: dayKey(new Date(Date.UTC(y, qStart + 3, 0))),
      };
    }
    default:
      return { start: dateKey, end: dateKey };
  }
}

/** Aggregates approved values per the KPI's aggregation method. */
export function aggregate(method: Aggregation | string, rows: Array<{ value: number; submittedAt: Date }>): number {
  if (rows.length === 0) return 0;
  if (method === 'AVERAGE') return rows.reduce((s, r) => s + r.value, 0) / rows.length;
  if (method === 'LATEST') {
    const sorted = [...rows].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
    return sorted[sorted.length - 1].value;
  }
  return rows.reduce((s, r) => s + r.value, 0);
}

/** Achievement % = actual / target x 100, capped so one KPI cannot distort the score. */
export function achievementPct(actual: number, target: number, cap: number): number {
  if (!target || target <= 0) return 0;
  return Math.min((actual / target) * 100, cap);
}