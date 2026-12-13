'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Coffee, LogIn, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { notifyClockChange } from '../lib/clock';
import { Button, Modal, errMsg, useToast } from './ui';

type Kind = 'clock-in' | 'lunch' | 'clock-out';

function parseHHMM(s: string): number {
  const [h, m] = String(s || '00:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

function dismissKey(date: string, kind: Kind) {
  return `ops_remind_${date}_${kind}`;
}

function playChime() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.07, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55);
    osc.start();
    osc.stop(ctx.currentTime + 0.56);
    osc.onended = () => ctx.close();
  } catch {
    /* browsers may block audio until a click; the modal still shows */
  }
}

const COPY: Record<Kind, { title: string; body: string; action: string; icon: typeof LogIn; path: string; done: string }> = {
  'clock-in': {
    title: 'Time to clock in',
    body: 'Good morning. Clock in to start your day on the platform.',
    action: 'Clock in',
    icon: LogIn,
    path: '/attendance/clock-in',
    done: 'Clocked in',
  },
  lunch: {
    title: 'Lunch break',
    body: 'It is midday. Start your lunch break when you are ready.',
    action: 'Start lunch break',
    icon: Coffee,
    path: '/attendance/break/start',
    done: 'Break started',
  },
  'clock-out': {
    title: 'Time to clock out',
    body: 'The workday is wrapping up. Clock out when you are heading home. You can clock back in later if you return.',
    action: 'Clock out',
    icon: LogOut,
    path: '/attendance/clock-out',
    done: 'Clocked out',
  },
};

/** Persistent 08:30 / 12:00 / 17:00 attendance prompts. Stays until the action or Close. */
export function AttendanceReminders() {
  const toast = useToast();
  const [status, setStatus] = useState<any>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const sounded = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api<any>('/attendance/status');
      setStatus(s);
    } catch {
      /* not signed in or no attendance permission */
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 20_000);
    const onVis = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [load]);

  useEffect(() => {
    if (!status?.date) {
      setKind(null);
      return;
    }
    const date = status.date as string;
    const now = status.nowMinutes ?? 0;
    const sch = status.schedule ?? {};
    const dismissed = (k: Kind) => {
      try { return window.localStorage.getItem(dismissKey(date, k)) === '1'; } catch { return false; }
    };

    let next: Kind | null = null;
    if (now >= parseHHMM(sch.workStart || '08:30') && !status.clockedIn && !status.record?.clockOut && !dismissed('clock-in')) {
      next = 'clock-in';
    } else if (now >= parseHHMM(sch.clockOutReminder || '17:00') && status.clockedIn && !dismissed('clock-out')) {
      next = 'clock-out';
    } else if (now >= parseHHMM(sch.lunchStart || '12:00') && status.clockedIn && !status.onBreak && !dismissed('lunch')) {
      next = 'lunch';
    }
    setKind(next);
  }, [status]);

  useEffect(() => {
    if (!kind || !status?.date) return;
    const stamp = `${status.date}:${kind}`;
    if (sounded.current === stamp) return;
    sounded.current = stamp;
    playChime();
  }, [kind, status?.date]);

  function dismiss() {
    if (kind && status?.date) {
      try { window.localStorage.setItem(dismissKey(status.date, kind), '1'); } catch { /* ignore */ }
    }
    setKind(null);
  }

  async function act() {
    if (!kind) return;
    const spec = COPY[kind];
    setBusy(true);
    try {
      await api(spec.path, { method: 'POST' });
      toast.success(spec.done);
      notifyClockChange();
      dismiss();
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const spec = kind ? COPY[kind] : null;
  const Icon = spec?.icon;

  return (
    <Modal open={!!spec} persist title={spec?.title ?? ''} onClose={dismiss} width={420} footer={spec ? (
      <>
        <Button variant="ghost" onClick={dismiss}>Close</Button>
        <Button loading={busy} icon={Icon ? <Icon size={16} /> : undefined} onClick={act}>
          {spec.action}
        </Button>
      </>
    ) : undefined}
    >
      {spec && <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{spec.body}</p>}
    </Modal>
  );
}
