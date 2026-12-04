'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { Alert, Button, Card, Field, Loading, PageHeader, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'company' | 'password';
const WEEKDAYS = [
  { n: 1, label: 'Mon' },
  { n: 2, label: 'Tue' },
  { n: 3, label: 'Wed' },
  { n: 4, label: 'Thu' },
  { n: 5, label: 'Fri' },
  { n: 6, label: 'Sat' },
  { n: 7, label: 'Sun' },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const isAdmin = can('settings.manage');
  const [tab, setTab] = useState<Tab>('company');

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'password') setTab('password');
  }, []);

  return (
    <>
      <PageHeader title="Settings" subtitle="Company rules used across attendance, KPIs, leave and reminders." />
      <div style={{ marginBottom: 16 }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            ...(isAdmin ? [{ value: 'company' as Tab, label: 'Company' }] : []),
            { value: 'password', label: 'Change password' },
          ]}
        />
      </div>
      {tab === 'company' && isAdmin && <CompanySettings />}
      {tab === 'password' && <PasswordForm />}
      {!isAdmin && tab === 'company' && <Alert tone="info">Only administrators can change company settings.</Alert>}
    </>
  );
}

function CompanySettings() {
  const settings = useData<any>('/settings');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const s = settings.data;
  if (settings.error) return <Alert>{settings.error}</Alert>;
  if (!s) return <Loading rows={5} />;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const v = clean(formValues(e));
    const weekdays = WEEKDAYS.filter((d) => form.querySelector<HTMLInputElement>(`input[name="wd-${d.n}"]`)?.checked).map((d) => d.n);
    const body = {
      companyName: v.companyName,
      timezoneOffsetMinutes: Number(v.timezoneOffsetMinutes),
      workStart: v.workStart,
      workEnd: v.workEnd,
      graceMinutes: Number(v.graceMinutes),
      expectedHoursPerDay: Number(v.expectedHoursPerDay),
      workingWeekdays: weekdays,
      renewalReminderDays: parseList(v.renewalReminderDays),
      holidays: (v.holidays ?? '').split(/[\s,]+/).filter(Boolean),
      kpiMaxContribution: Number(v.kpiMaxContribution),
      leaveAllowance: {
        ANNUAL: Number(v.leaveAnnual),
        SICK: Number(v.leaveSick),
        EMERGENCY: Number(v.leaveEmergency),
      },
    };
    setBusy(true);
    try {
      await api('/settings', { method: 'PUT', body });
      toast.success('Settings saved');
      settings.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="stack" style={{ gap: 16 }}>
      <Card title="Company">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <Field label="Company name"><input className="input" name="companyName" defaultValue={s.companyName} /></Field>
          <Field label="Timezone offset (minutes)" hint="180 = UTC+3, Ethiopia"><input className="input" type="number" name="timezoneOffsetMinutes" defaultValue={s.timezoneOffsetMinutes} /></Field>
        </div>
      </Card>

      <Card title="Working hours">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <Field label="Work starts"><input className="input" name="workStart" defaultValue={s.workStart} placeholder="08:30" /></Field>
          <Field label="Work ends"><input className="input" name="workEnd" defaultValue={s.workEnd} placeholder="17:30" /></Field>
          <Field label="Grace minutes" hint="Arrivals after start + grace are marked late"><input className="input" type="number" min="0" name="graceMinutes" defaultValue={s.graceMinutes} /></Field>
          <Field label="Expected hours per day"><input className="input" type="number" step="0.5" name="expectedHoursPerDay" defaultValue={s.expectedHoursPerDay} /></Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <div className="field-label" style={{ marginBottom: 8 }}>Working days</div>
          <div className="chip-row">
            {WEEKDAYS.map((d) => (
              <label key={d.n} className="chip" style={{ cursor: 'pointer' }}>
                <input type="checkbox" name={`wd-${d.n}`} defaultChecked={(s.workingWeekdays ?? []).includes(d.n)} /> {d.label}
              </label>
            ))}
          </div>
        </div>
        <div style={{ marginTop: 16 }}>
          <Field label="Holidays" hint="Dates as YYYY-MM-DD, separated by commas">
            <input className="input" name="holidays" defaultValue={(s.holidays ?? []).join(', ')} />
          </Field>
        </div>
      </Card>

      <Card title="KPIs, leave and reminders">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <Field label="Max contribution per KPI (%)" hint="Caps how much one KPI can add above target"><input className="input" type="number" min="100" name="kpiMaxContribution" defaultValue={s.kpiMaxContribution} /></Field>
          <Field label="Renewal reminder days" hint="Comma-separated, e.g. 30, 14, 7, 3, 0"><input className="input" name="renewalReminderDays" defaultValue={(s.renewalReminderDays ?? []).join(', ')} /></Field>
          <Field label="Annual leave (days)"><input className="input" type="number" min="0" name="leaveAnnual" defaultValue={s.leaveAllowance?.ANNUAL ?? 21} /></Field>
          <Field label="Sick leave (days)"><input className="input" type="number" min="0" name="leaveSick" defaultValue={s.leaveAllowance?.SICK ?? 10} /></Field>
          <Field label="Emergency leave (days)"><input className="input" type="number" min="0" name="leaveEmergency" defaultValue={s.leaveAllowance?.EMERGENCY ?? 3} /></Field>
        </div>
      </Card>

      <div><Button type="submit" loading={busy}>Save settings</Button></div>
      <p className="small faint">Last changes are recorded in the activity log. Settings are shared by everyone in the company.</p>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = clean(formValues(e));
    setError(null);
    if (v.newPassword !== v.confirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: v.currentPassword, newPassword: v.newPassword } });
      toast.success('Password changed');
      e.currentTarget.reset();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Change password" >
      <form className="stack" style={{ maxWidth: 420 }} onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <Field label="Current password" required><input className="input" type="password" name="currentPassword" required autoComplete="current-password" /></Field>
        <Field label="New password" required hint="At least 8 characters"><input className="input" type="password" name="newPassword" required minLength={8} autoComplete="new-password" /></Field>
        <Field label="Confirm new password" required><input className="input" type="password" name="confirm" required minLength={8} autoComplete="new-password" /></Field>
        <div><Button type="submit" loading={busy}>Update password</Button></div>
      </form>
    </Card>
  );
}

function parseList(s?: string): number[] {
  return (s ?? '').split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n));
}
