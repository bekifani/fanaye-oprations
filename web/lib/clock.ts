'use client';

import { useCallback, useEffect } from 'react';
import { useData } from './useData';

export function notifyClockChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ops:clock'));
}

/** Today's attendance and whether Saturday weekly work is due. */
export function useClock() {
  const state = useData<any>('/attendance/status');
  const d = state.data;

  useEffect(() => {
    const on = () => state.reload();
    window.addEventListener('ops:clock', on);
    return () => window.removeEventListener('ops:clock', on);
  }, [state.reload]);

  return {
    loading: state.loading && !d,
    clockedIn: !!d?.clockedIn,
    onBreak: !!d?.onBreak,
    clockedOut: !!d?.record?.clockOut && !d?.clockedIn,
    date: d?.date as string | undefined,
    record: d?.record,
    weekly: d?.weekly as { weekday: string; date: string; isToday: boolean; todayName: string } | undefined,
    reload: state.reload,
  };
}
