'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, DIRECTORY_ROLES, ROLE_LABEL, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { fmtDateTime, label } from '@/lib/format';
import { Alert, Avatar, Button, Card, EmptyState, Field, Loading, PageHeader, StatusBadge, errMsg, useToast } from '@/components/ui';

export default function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { can } = usePermissions();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const isSelf = id === 'me' || (!!user && id === user.id);
  const profile = useData<any>(id === 'me' ? '/employees/me' : `/employees/${id}`);
  const p = profile.data;
  const timeline = useData<any[]>(p ? `/employees/${p.id}/timeline` : null);
  const sessions = useData<any[]>(p && user && can('employees.edit') && p.id !== user.id ? `/employees/${p.id}/sessions` : null);
  const departments = useData<any[]>(editing ? '/departments' : null);
  const people = useData<any[]>(editing ? '/employees' : null);

  if (!user) return null;
  const canEditAll = can('employees.edit');
  const canView = isSelf || can('page.employees');

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!p) return;
    setBusy(true);
    try {
      const raw: Record<string, any> = formValues(e);
      const body: Record<string, any> = clean(raw);
      if (isSelf && !canEditAll) {
        await api('/employees/me', { method: 'PATCH', body: { phone: body.phone, emergencyContact: body.emergencyContact } });
      } else {
        // An empty department or manager choice clears that field.
        if (canEditAll && !isSelf) {
          body.departmentId = raw.departmentId || null;
          body.managerId = raw.managerId || null;
        }
        await api(`/employees/${p.id}`, { method: 'PATCH', body });
      }
      toast.success('Profile saved');
      setEditing(false);
      profile.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  if (!canView) return <Alert>You do not have access to this profile.</Alert>;
  if (profile.error) return <Alert>{profile.error}</Alert>;
  if (!p) return <Loading rows={5} />;

  const fullEdit = canEditAll && !isSelf;
  const selfEdit = isSelf && !canEditAll;

  return (
    <>
      <PageHeader
        title={p.fullName}
        subtitle={`${p.jobTitle ?? 'No job title'} · ${p.employeeCode}`}
        actions={
          (fullEdit || selfEdit || (isSelf && canEditAll)) && !editing ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>Edit profile</Button>
          ) : undefined
        }
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 16, alignItems: 'start' }}>
        <Card title="Profile">
          {editing ? (
            <form className="stack" onSubmit={save}>
              {fullEdit && (
                <>
                  <Field label="Full name"><input className="input" name="fullName" defaultValue={p.fullName} /></Field>
                  <Field label="Email"><input className="input" type="email" name="email" defaultValue={p.email} /></Field>
                  <Field label="Job title"><input className="input" name="jobTitle" defaultValue={p.jobTitle ?? ''} /></Field>
                  <Field label="Department">
                    <select className="input" name="departmentId" defaultValue={p.departmentId ?? ''}>
                      <option value="">None</option>
                      {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Manager" hint="Their KPI reports are reviewed by this person">
                    <select className="input" name="managerId" defaultValue={p.managerId ?? ''}>
                      <option value="">None</option>
                      {(people.data ?? []).filter((x) => x.id !== p.id).map((x) => <option key={x.id} value={x.id}>{x.fullName}{x.jobTitle ? ` · ${x.jobTitle}` : ''}</option>)}
                    </select>
                  </Field>
                  <Field label="Company role">
                    <select className="input" name="role" defaultValue={p.role}>
                      {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select className="input" name="status" defaultValue={p.status}>
                      {['ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'RESIGNED', 'TERMINATED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                    </select>
                  </Field>
                </>
              )}
              <Field label="Phone"><input className="input" name="phone" defaultValue={p.phone ?? ''} /></Field>
              <Field label="Emergency contact"><input className="input" name="emergencyContact" defaultValue={p.emergencyContact ?? ''} /></Field>
              <div className="row">
                <Button type="submit" loading={busy}>Save</Button>
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              </div>
            </form>
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              <div className="row">
                <Avatar name={p.fullName} size="lg" />
                <div>
                  <div style={{ fontWeight: 600 }}>{p.fullName}</div>
                  <div className="caption">{p.email}</div>
                </div>
              </div>
              <dl className="stack small" style={{ gap: 10 }}>
                <div className="row between"><dt className="muted">Department</dt><dd>{p.department?.name ?? '—'}</dd></div>
                <div className="row between"><dt className="muted">Company role</dt><dd>{ROLE_LABEL[p.role as keyof typeof ROLE_LABEL] ?? label(p.role)}</dd></div>
                <div className="row between"><dt className="muted">Status</dt><dd><StatusBadge status={p.status} /></dd></div>
                <div className="row between"><dt className="muted">Manager</dt><dd>{p.manager?.fullName ?? '—'}</dd></div>
                <div className="row between"><dt className="muted">Phone</dt><dd>{p.phone ?? '—'}</dd></div>
                <div className="row between"><dt className="muted">Emergency contact</dt><dd>{p.emergencyContact ?? '—'}</dd></div>
                <div className="row between"><dt className="muted">Joined</dt><dd>{p.joinedAt ? fmtDateTime(p.joinedAt) : '—'}</dd></div>
              </dl>
            </div>
          )}
        </Card>

        <Card title="Project assignments" flush>
          {(p.assignments ?? []).length === 0 ? (
            <div className="card-body"><span className="small faint">Not assigned to any project.</span></div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Project</th><th>Position</th><th>Status</th></tr></thead>
                <tbody>
                  {p.assignments.map((a: any) => (
                    <tr key={a.id}>
                      <td>{a.project?.name}</td>
                      <td>{a.position}</td>
                      <td>{a.active ? <StatusBadge status="ACTIVE" text="Active" /> : <StatusBadge status="INACTIVE" />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {fullEdit && (
        <div style={{ marginTop: 16 }}>
          <Card title="Account security">
            <p className="small muted" style={{ marginTop: 0 }}>
              A new password signs this person out of every device. Open sessions are listed below.
            </p>
            <div className="stack" style={{ gap: 12, maxWidth: 420 }}>
              <Field label="New password">
                <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <Field label="Confirm password">
                <input className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </Field>
              <div className="row">
                <Button
                  loading={busy}
                  onClick={async () => {
                    if (password.length < 8) return toast.error('Use at least 8 characters');
                    if (password !== confirm) return toast.error('Passwords do not match');
                    setBusy(true);
                    try {
                      await api(`/employees/${p.id}/reset-password`, { method: 'POST', body: { password } });
                      toast.success('Password reset. They need to sign in again.');
                      setPassword('');
                      setConfirm('');
                      sessions.reload();
                      timeline.reload();
                    } catch (err) {
                      toast.error(errMsg(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Reset password
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api(`/employees/${p.id}/sessions/revoke`, { method: 'POST' });
                      toast.success('Signed out of every device');
                      sessions.reload();
                    } catch (err) {
                      toast.error(errMsg(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Sign out everywhere
                </Button>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              {(sessions.data ?? []).length === 0 ? (
                <span className="small faint">No open sessions.</span>
              ) : (
                <table className="table">
                  <thead><tr><th>Device</th><th>Last used</th></tr></thead>
                  <tbody>
                    {(sessions.data ?? []).map((s: any) => (
                      <tr key={s.id}>
                        <td className="small">{s.userAgent || 'Unknown device'}{s.ip ? ` · ${s.ip}` : ''}</td>
                        <td className="small muted">{fmtDateTime(s.lastUsedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </div>
      )}

      <div style={{ marginTop: 16 }}>
        <Card title="Timeline" flush>
          {timeline.loading && !timeline.data ? (
            <div className="card-body"><Loading rows={3} /></div>
          ) : (timeline.data ?? []).length === 0 ? (
            <EmptyState title="No activity yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>When</th><th>Event</th></tr></thead>
                <tbody>
                  {(timeline.data ?? []).map((t: any) => (
                    <tr key={t.id}>
                      <td className="small muted">{fmtDateTime(t.createdAt)}</td>
                      <td>{t.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
