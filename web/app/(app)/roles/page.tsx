'use client';
import { Fragment, useState } from 'react';

import { api } from '@/lib/api';
import { useData } from '@/lib/useData';
import { usePermissions } from '@/lib/permissions';
import { label } from '@/lib/format';
import { Alert, Button, Card, Loading, PageHeader, errMsg, useToast } from '@/components/ui';

type Permission = { key: string; label: string; group: string };
type Grant = { subjectType: string; subject: string; permission: string };
type Matrix = { permissions: Permission[]; roles: string[]; positions: string[]; grants: Grant[] };

const ROLE_LABEL: Record<string, string> = {
  OPERATIONS_MANAGER: 'Operations manager',
  HR_MANAGER: 'HR manager',
  MARKETING_MANAGER: 'Marketing manager',
  TECH_LEAD: 'Tech lead',
  STRATEGY_CUSTOMER_RELATIONS: 'Strategy & customer relations',
  SOCIAL_MEDIA_MANAGER: 'Social media manager',
  EMPLOYEE: 'Employee',
};

export default function RolesPage() {
  const { can, loading } = usePermissions();
  const matrix = useData<Matrix>(can('permissions.manage') ? '/permissions/matrix' : null);
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  if (loading) return <Loading rows={3} />;
  if (!can('permissions.manage')) {
    return <Alert>You do not have access to Roles &amp; Permissions. An administrator can grant it here.</Alert>;
  }
  if (matrix.error) return <Alert>{matrix.error}</Alert>;
  const m = matrix.data;
  if (!m) return <Loading rows={5} />;

  const granted = new Set(m.grants.map((g) => `${g.subjectType}|${g.subject}|${g.permission}`));

  async function toggle(subjectType: string, subject: string, permission: string, value: boolean) {
    const id = `${subjectType}|${subject}|${permission}`;
    setPending(id);
    try {
      await api('/permissions', { method: 'PUT', body: { subjectType, subject, permission, granted: value } });
      matrix.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setPending(null);
    }
  }

  async function resetDefaults() {
    if (!window.confirm('Restore the starting permissions for every company role? Position grants are kept.')) return;
    try {
      await api('/permissions/reset', { method: 'POST' });
      toast.success('Starting permissions restored');
      matrix.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  const groups = [...new Set(m.permissions.map((p) => p.group))];

  function Grid({ title, subjectType, subjects, nameOf, hint }: { title: string; subjectType: string; subjects: string[]; nameOf: (s: string) => string; hint: string }) {
    return (
      <Card title={title} flush>
        <div style={{ padding: '0 16px 4px' }}>
          <span className="small muted">{hint}</span>
        </div>
        {subjects.length === 0 ? (
          <div className="card-body"><span className="small faint">Nothing to show yet.</span></div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Permission</th>
                  {subjects.map((s) => <th key={s} style={{ textAlign: 'center', minWidth: 110 }}>{nameOf(s)}</th>)}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={`${subjectType}-${g}`}>
                    <tr>
                      <td colSpan={subjects.length + 1} className="small muted" style={{ fontWeight: 600 }}>{g}</td>
                    </tr>
                    {m!.permissions.filter((p) => p.group === g).map((p) => (
                      <tr key={p.key}>
                        <td>{p.label}</td>
                        {subjects.map((s) => {
                          const id = `${subjectType}|${s}|${p.key}`;
                          return (
                            <td key={s} style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                aria-label={`${p.label} for ${nameOf(s)}`}
                                checked={granted.has(id)}
                                disabled={pending === id}
                                onChange={(e) => toggle(subjectType, s, p.key, e.target.checked)}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Roles & Permissions"
        subtitle="Choose what each company role and each position can see and do. An employee gets everything granted to their company role and to any position they hold on a project."
      />
      <div className="row between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <Alert tone="info">Super admins and admins always have every permission. Changes apply the next time a user opens or refreshes a page.</Alert>
        <Button variant="secondary" onClick={resetDefaults}>Restore starting permissions</Button>
      </div>
      <div className="stack" style={{ gap: 16, marginTop: 16 }}>
        <Grid
          title="Company roles"
          subjectType="ROLE"
          subjects={m.roles}
          nameOf={(s) => ROLE_LABEL[s] ?? label(s)}
          hint="Applies to everyone with that company role."
        />
        <Grid
          title="Positions"
          subjectType="POSITION"
          subjects={m.positions}
          nameOf={(s) => s}
          hint="Applies to anyone assigned to a project in that position."
        />
      </div>
    </>
  );
}
