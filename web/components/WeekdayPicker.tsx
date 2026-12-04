'use client';

/** ISO weekdays: 1 = Monday ... 7 = Sunday (matches the API's weekdays field). */
export const WEEKDAYS = [
  { n: 1, short: 'Mon', long: 'Monday' },
  { n: 2, short: 'Tue', long: 'Tuesday' },
  { n: 3, short: 'Wed', long: 'Wednesday' },
  { n: 4, short: 'Thu', long: 'Thursday' },
  { n: 5, short: 'Fri', long: 'Friday' },
  { n: 6, short: 'Sat', long: 'Saturday' },
  { n: 7, short: 'Sun', long: 'Sunday' },
];

/** Toggle buttons for choosing weekdays. `single` allows exactly one day (weekly items). */
export function WeekdayPicker({ value, onChange, single = false }: { value: number[]; onChange: (v: number[]) => void; single?: boolean }) {
  function toggle(n: number) {
    if (single) return onChange([n]);
    onChange(value.includes(n) ? value.filter((d) => d !== n) : [...value, n].sort((a, b) => a - b));
  }
  return (
    <div className="row wrap" style={{ gap: 8 }} role="group" aria-label="Weekdays">
      {WEEKDAYS.map((d) => {
        const active = value.includes(d.n);
        return (
          <button
            key={d.n}
            type="button"
            aria-pressed={active}
            title={d.long}
            onClick={() => toggle(d.n)}
            style={{
              minWidth: 56,
              height: 38,
              padding: '0 12px',
              borderRadius: 999,
              border: `1px solid ${active ? 'var(--brand)' : 'var(--border-strong)'}`,
              background: active ? 'var(--brand)' : 'var(--surface-solid)',
              color: active ? '#fff' : 'var(--text-2)',
              fontWeight: 600,
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            {d.short}
          </button>
        );
      })}
    </div>
  );
}

/** Human text for a checklist schedule, e.g. "Mon, Wed, Fri" or "Day 15". */
export function scheduleText(recurrence: string, weekdays?: string | null): string {
  const names = (weekdays ?? '')
    .split(',')
    .map((n) => WEEKDAYS.find((d) => d.n === Number(n))?.short)
    .filter(Boolean);
  switch (recurrence) {
    case 'EVERY_WORKDAY':
      return 'Working days';
    case 'EVERY_CALENDAR_DAY':
      return 'Every day';
    case 'SELECTED_WEEKDAYS':
      return names.length ? names.join(', ') : 'Selected days';
    case 'WEEKLY':
      return names.length ? `Every ${WEEKDAYS.find((d) => d.n === Number(weekdays))?.long ?? names[0]}` : 'Weekly';
    case 'MONTHLY':
      return weekdays ? `Day ${weekdays} of the month` : 'Monthly';
    default:
      return recurrence;
  }
}
