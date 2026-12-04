'use client';

import { useState } from 'react';
import { LogIn, LogOut, Coffee } from 'lucide-react';
import { api } from '@/lib/api';
import { DIRECTORY_ROLES, COMPANY_ROLES, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { isoDate, query } from '@/lib/query';
import { fmtDateTime, fmtMinutes, fmtPct, label } from '@/lib/format';
import { Alert, Button, Card, EmptyState, Field, Loading, Metric, Modal, PageHeader, StatusBadge, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'mine' | 'team' | 'summary';

export default function AttendancePage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const toast = useToast();
  const isCompany = can('company.view');
  const canSeeTeam = can('attendance.view_all');
  const [tab, setTab] = useState<Tab>('mine');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [from, setFrom] = useState(isoDate(-6));
  const [to, setTo] = useState(isoDate());

  const status = useData<any>('/attendance/status');
  const mine = useData<any[]>('/attendance/mine');
  const records = useData<any[]>(tab === 'team' ? '/attendance/records' : null);
  const summary = useData<any[]>(tab === 'summary' ? `/attendance/summary${query({ from, to })}` : null);

  async function act(path: string, done: string) {
    setBusy(true);
    try {
      await api(path, { method: 'POST' });
      toast.success(done);
      status.reload();
      mine.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function correct(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const v = clean(formValues(e));
      const body: Record<string, unknown> = { reason: v.reason };
      if (v.clockIn) body.clockIn = new Date(v.clockIn).toISOString();
      if (v.clockOut) body.clockOut = new Date(v.clockOut).toISOString();
      if (v.breakMinutes) body.breakMinutes = Number(v.breakMinutes);
      if (v.status) body.status = v.status;
      await api(`/attendance/records/${editing.id}/correct`, { method: 'PATCH', body });
      toast.success('Correction saved and logged');
      setEditing(null);
      records.reload();
      mine.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const st = status.data;
  const clockedIn = !!st?.clockedIn;

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle="Clock in and out, breaks, and team attendance with a full correction trail."
        actions={
          tab === 'mine' ? (
            <>
              {!clockedIn && <Button icon={<LogIn size={16} />} loading={busy} onClick={() => act('/attendance/clock-in', 'Clocked in')}>Clock in</Button>}
              {clockedIn && (
                <>
                  <Button variant="secondary" icon={<Coffee size={16} />} disabled={busy} onClick={() => act('/attendance/break/start', 'Break started')}>Start break</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => act('/attendance/break/end', 'Break ended')}>End break</Button>
                  <Button variant="danger" icon={<LogOut size={16} />} disabled={busy} onClick={() => act('/attendance/clock-out', 'Clocked out')}>Clock out</Button>
                </>
              )}
            </>
          ) : undefined
        }
      />

      <div style={{ marginBottom: 12 }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'mine', label: 'My attendance' },
            ...(canSeeTeam ? [{ value: 'team' as Tab, label: 'Team records' }] : []),
            ...(isCompany ? [{ value: 'summary' as Tab, label: 'Summary' }] : []),
          ]}
        />
      </div>

      {tab === 'mine' && (
        <>
          {status.error && <Alert>{status.error}</Alert>}
          {st && (
            <div style={autoGrid(190)}>
              <Metric label="Status" value={clockedIn ? 'Clocked in' : 'Not clocked in'} sub={st.record?.clockIn ? `In ${fmtDateTime(st.record.clockIn)}` : undefined} />
              <Metric label="Worked today" value={fmtMinutes(st.metrics?.workedMinutes ?? st.metrics?.worked ?? 0)} />
              <Metric label="Late today" value={st.metrics?.late ? 'Yes' : 'No'} />
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <Card title="Recent days" flush>
              <AttendanceTable rows={mine.data ?? []} loading={mine.loading} />
            </Card>
          </div>
        </>
      )}

      {tab === 'team' && (
        <Card title="Team records" flush>
          {records.loading && !records.data ? (
            <div className="card-body"><Loading rows={4} /></div>
          ) : (
            <AttendanceTable
              rows={records.data ?? []}
              showEmployee
              onCorrect={(r: any) => setEditing(r)}
            />
          )}
        </Card>
      )}

      {tab === 'summary' && (
        <>
          <div className="row wrap" style={{ marginBottom: 12 }}>
            <Field label="From"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          <Card title="Per employee" flush>
            <Table
              rowKey={(r: any) => r.employee.id}
              rows={summary.data ?? []}
              empty={<EmptyState title="No data in this range" />}
              columns={[
                { key: 'name', header: 'Employee', render: (r: any) => <span style={{ fontWeight: 550 }}>{r.employee.fullName}</span> },
                { key: 'pct', header: 'Attendance', render: (r: any) => fmtPct(r.attendancePct) },
                { key: 'hours', header: 'Worked hours', align: 'right', render: (r: any) => r.workedHours },
                { key: 'late', header: 'Late arrivals', align: 'right', render: (r: any) => r.lateArrivals },
                { key: 'abs', header: 'Absences', align: 'right', render: (r: any) => r.absences ?? '—' },
              ]}
            />
          </Card>
        </>
      )}

      <Modal
        open={!!editing}
        title="Correct attendance record"
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="correct-form" loading={busy}>Save correction</Button>
          </>
        }
      >
        <form id="correct-form" className="stack" onSubmit={correct}>
          <p className="small muted">Original values are kept in the correction history. A reason is required.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Clock in"><input className="input" type="datetime-local" name="clockIn" defaultValue={toLocalInput(editing?.clockIn)} /></Field>
            <Field label="Clock out"><input className="input" type="datetime-local" name="clockOut" defaultValue={toLocalInput(editing?.clockOut)} /></Field>
            <Field label="Break minutes"><input className="input" type="number" min="0" name="breakMinutes" defaultValue={editing?.breakMinutes ?? 0} /></Field>
            <Field label="Status">
              <select className="input" name="status" defaultValue={editing?.status ?? 'PRESENT'}>
                {['PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE', 'HOLIDAY'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Reason" required hint="At least 5 characters">
            <textarea className="input" name="reason" required minLength={5} rows={3} />
          </Field>
        </form>
      </Modal>
    </>
  );
}

function AttendanceTable({
  rows,
  loading,
  showEmployee,
  onCorrect,
}: {
  rows: any[];
  loading?: boolean;
  showEmployee?: boolean;
  onCorrect?: (r: any) => void;
}) {
  if (loading) return <div className="card-body"><Loading rows={4} /></div>;
  return (
    <Table
      rowKey={(r: any) => r.id}
      rows={rows}
      empty={<EmptyState title="No attendance records" />}
      columns={[
        ...(showEmployee ? [{ key: 'emp', header: 'Employee', render: (r: any) => r.employee?.fullName ?? '—' }] : []),
        { key: 'date', header: 'Date', render: (r: any) => fmtDateTime(r.date) },
        { key: 'in', header: 'In', render: (r: any) => (r.clockIn ? fmtDateTime(r.clockIn) : '—') },
        { key: 'out', header: 'Out', render: (r: any) => (r.clockOut ? fmtDateTime(r.clockOut) : '—') },
        { key: 'break', header: 'Break', align: 'right', render: (r: any) => (r.breakMinutes ? `${r.breakMinutes} min` : '—') },
        { key: 'status', header: 'Status', render: (r: any) => <StatusBadge status={r.status} /> },
        ...(onCorrect
          ? [{ key: 'act', header: '', align: 'right' as const, render: (r: any) => <Button size="sm" variant="ghost" onClick={() => onCorrect(r)}>Correct</Button> }]
          : []),
      ]}
    />
  );
}

function toLocalInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

function autoGrid(min: number) {
  return { display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 16 } as const;
}
