'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { Alert, Button, Card, Field, Loading, PageHeader, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'company' | 'invites' | 'password';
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
            ...(can('employees.create') ? [{ value: 'invites' as Tab, label: 'Team invites' }] : []),
            { value: 'password', label: 'Change password' },
          ]}
        />
      </div>
      {tab === 'company' && isAdmin && <CompanySettings />}
      {tab === 'invites' && can('employees.create') && <InviteGenerator />}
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

function InviteGenerator() {
  const { projects } = useProjects();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [projectId, setProjectId] = useState('');
  const [position, setPosition] = useState('');
  const [positions, setPositions] = useState<string[]>([]);

  // Positions come from the people already assigned to the chosen project.
  useEffect(() => {
    if (!projectId) return setPositions([]);
    api<{ assignments?: Array<{ position: string }> }>(`/projects/${projectId}`)
      .then((p) => setPositions([...new Set((p.assignments ?? []).map((a) => a.position))].filter(Boolean) as string[]))
      .catch(() => setPositions([]));
  }, [projectId]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = clean(formValues(e));
    setBusy(true);
    setLink(null);
    try {
      const r = await api<{ token: string }>('/auth/invites', {
        method: 'POST',
        body: { email: v.email, fullName: v.fullName, role: v.role, jobTitle: v.jobTitle, projectId: projectId || undefined, position: position || undefined },
      });
      setLink(`${window.location.origin}/invite/${r.token}`);
      toast.success('Invite link created');
      e.currentTarget.reset();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Invite a team member">
      <form className="stack" onSubmit={submit} style={{ maxWidth: 640 }}>
        <div className="grid-2" style={{ gap: 12 }}>
          <Field label="Full name" required>
            <input className="input" name="fullName" required placeholder="e.g. Sara Bekele" />
          </Field>
          <Field label="Email" required>
            <input className="input" type="email" name="email" required placeholder="name@company.com" />
          </Field>
          <Field label="Role">
            <select className="input" name="role" defaultValue="EMPLOYEE">
              {ADMIN_ROLES.map((r: any) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
          <Field label="Job title">
            <input className="input" name="jobTitle" placeholder="e.g. Sales Representative" />
          </Field>
          <Field label="Project">
            <select className="input" value={projectId} onChange={(e) => { setProjectId(e.target.value); setPosition(''); }}>
              <option value="">No project</option>
              {projects.map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Position">
            {positions.length ? (
              <select className="input" value={position} onChange={(e) => setPosition(e.target.value)}>
                <option value="">Choose a position</option>
                {positions.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            ) : (
              <input className="input" value={position} onChange={(e) => setPosition(e.target.value)} placeholder="e.g. Sales Representative" />
            )}
          </Field>
        </div>
        <Button type="submit" loading={busy} style={{ alignSelf: 'flex-start' }}>Generate invite link</Button>
        {link && (
          <div className="stack" style={{ gap: 6 }}>
            <span className="small muted">Share this link. It expires in 7 days and can be used once.</span>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
              <Button type="button" variant="secondary" onClick={() => { navigator.clipboard?.writeText(link); toast.success('Copied'); }}>Copy</Button>
            </div>
          </div>
        )}
      </form>
    </Card>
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
