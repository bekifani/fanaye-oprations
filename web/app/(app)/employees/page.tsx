'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, ROLE_LABEL, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { label } from '@/lib/format';
import { Alert, Avatar, Button, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Filter = 'ACTIVE' | 'ALL' | 'INACTIVE';

export default function EmployeesPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('ACTIVE');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const people = useData<any[]>('/employees');
  const departments = useData<any[]>('/departments');
  const canCreate = can('employees.create');
  const isAdmin = can('employees.departments');
  const [deptOpen, setDeptOpen] = useState(false);
  const [deptName, setDeptName] = useState('');
  // Invite link generated for one employee (shown in a modal).
  const [invite, setInvite] = useState<{ name: string; link: string } | null>(null);

  async function inviteLink(e: any) {
    try {
      const r = await api<{ token: string }>('/auth/invites', { method: 'POST', body: { email: e.email, fullName: e.fullName } });
      setInvite({ name: e.fullName, link: `${window.location.origin}/invite/${r.token}` });
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function onCreateDepartment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/departments', { method: 'POST', body: { name: deptName.trim() } });
      toast.success(`Department "${deptName.trim()}" created`);
      setDeptName('');
      departments.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const rows = (people.data ?? []).filter((e) =>
    filter === 'ALL' ? true : filter === 'ACTIVE' ? ['ACTIVE', 'ON_LEAVE'].includes(e.status) : !['ACTIVE', 'ON_LEAVE'].includes(e.status),
  );

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await api<any>('/employees', { method: 'POST', body: clean(formValues(e)) });
      toast.success('Employee added');
      setCreating(false);
      router.push(`/employees/${created.id}`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Employees"
        subtitle="The company directory with roles, departments and employment status."
        actions={
          canCreate ? (
            <>
              {isAdmin && (
                <Button variant="secondary" onClick={() => setDeptOpen(true)}>Departments</Button>
              )}
              <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>Add employee</Button>
            </>
          ) : undefined
        }
      />
      <div style={{ marginBottom: 12 }}>
        <Tabs<Filter>
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'ACTIVE', label: 'Active', count: (people.data ?? []).filter((e) => ['ACTIVE', 'ON_LEAVE'].includes(e.status)).length },
            { value: 'INACTIVE', label: 'Left or suspended' },
            { value: 'ALL', label: 'All', count: people.data?.length ?? 0 },
          ]}
        />
      </div>
      {people.error && <Alert>{people.error}</Alert>}
      {people.loading && !people.data ? (
        <Loading rows={5} />
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(e: any) => e.id}
            rows={rows}
            onRowClick={(e: any) => router.push(`/employees/${e.id}`)}
            empty={<EmptyState title="No employees here" />}
            columns={[
              {
                key: 'name',
                header: 'Employee',
                render: (e: any) => (
                  <span className="row">
                    <Avatar name={e.fullName} />
                    <span>
                      <span style={{ fontWeight: 550, display: 'block' }}>{e.fullName}</span>
                      <span className="caption">{e.employeeCode} · {e.email}</span>
                    </span>
                  </span>
                ),
              },
              { key: 'title', header: 'Job title', render: (e: any) => e.jobTitle ?? '—' },
              { key: 'dept', header: 'Department', render: (e: any) => e.department?.name ?? '—' },
              { key: 'role', header: 'Role', render: (e: any) => <span className="small">{ROLE_LABEL[e.role as keyof typeof ROLE_LABEL] ?? label(e.role)}</span> },
              { key: 'status', header: 'Status', render: (e: any) => <StatusBadge status={e.status} /> },
              ...(canCreate ? [{
                key: 'invite',
                header: '',
                align: 'right' as const,
                render: (e: any) => (
                  <Button size="sm" variant="ghost" onClick={(ev: React.MouseEvent) => { ev.stopPropagation(); inviteLink(e); }}>
                    Invite link
                  </Button>
                ),
              }] : []),
            ]}
          />
        </div>
      )}

      <Modal
        open={deptOpen}
        title="Departments"
        onClose={() => setDeptOpen(false)}
        width={480}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeptOpen(false)}>Close</Button>
            <Button type="submit" form="department-form" loading={busy} disabled={deptName.trim().length < 2}>Add department</Button>
          </>
        }
      >
        <div className="stack">
          <form id="department-form" className="row" style={{ gap: 8 }} onSubmit={onCreateDepartment}>
            <input
              className="input"
              style={{ flex: 1 }}
              name="name"
              placeholder="e.g. Sales, Operations, Finance"
              minLength={2}
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              aria-label="Department name"
            />
          </form>
          {(departments.data ?? []).length === 0 ? (
            <span className="small faint">No departments yet.</span>
          ) : (
            <div className="stack" style={{ gap: 6 }}>
              {(departments.data ?? []).map((d) => (
                <div key={d.id} className="row between small" style={{ padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 10 }}>
                  <span style={{ fontWeight: 550 }}>{d.name}</span>
                  <span className="faint">{people.data?.filter((p) => p.departmentId === d.id).length ?? 0} people</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={!!invite}
        title="Invite link"
        onClose={() => setInvite(null)}
        width={560}
        footer={<Button variant="secondary" onClick={() => setInvite(null)}>Close</Button>}
      >
        <div className="stack" style={{ gap: 8 }}>
          <p className="small muted" style={{ margin: 0 }}>
            Share this link with <strong>{invite?.name}</strong>. It expires in 7 days and can be used once to set a password.
          </p>
          <div className="row" style={{ gap: 8 }}>
            <input className="input" readOnly value={invite?.link ?? ''} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <Button
              variant="secondary"
              onClick={() => { if (invite) { navigator.clipboard?.writeText(invite.link); toast.success('Copied'); } }}
            >
              Copy
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={creating}
        title="Add employee"
        onClose={() => setCreating(false)}
        width={640}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" form="employee-form" loading={busy}>Create</Button>
          </>
        }
      >
        <form id="employee-form" className="stack" onSubmit={onCreate}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Full name" required><input className="input" name="fullName" required minLength={2} /></Field>
            <Field label="Work email" required><input className="input" type="email" name="email" required /></Field>
            <Field label="Temporary password" required hint="At least 8 characters. The employee can change it after signing in.">
              <input className="input" type="password" name="password" required minLength={8} />
            </Field>
            <Field label="Employee code" hint="Leave empty to generate one"><input className="input" name="employeeCode" /></Field>
            <Field label="Job title"><input className="input" name="jobTitle" /></Field>
            <Field label="Phone"><input className="input" name="phone" /></Field>
            <Field label="Department">
              <select className="input" name="departmentId" defaultValue="">
                <option value="">None</option>
                {(departments.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </Field>
            <Field label="Manager">
              <select className="input" name="managerId" defaultValue="">
                <option value="">None</option>
                {(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
              </select>
            </Field>
            <Field label="Company role">
              <select className="input" name="role" defaultValue="EMPLOYEE">
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Joined on"><input className="input" type="date" name="joinedAt" /></Field>
          </div>
        </form>
      </Modal>
    </>
  );
}
