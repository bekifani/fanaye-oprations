'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, DIRECTORY_ROLES, useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { label } from '@/lib/format';
import { Alert, Button, EmptyState, Field, Loading, Modal, PageHeader, ProjectLogo, StatusBadge, Table, errMsg, useToast } from '@/components/ui';

const CATEGORIES = ['INTERNAL_PRODUCT', 'CLIENT_PROJECT', 'SAAS_PRODUCT', 'MARKETING_INITIATIVE', 'BUSINESS_DEVELOPMENT', 'INTERNAL_OPERATIONS'];
const STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'AT_RISK', 'COMPLETED', 'ARCHIVED'];

export default function ProjectsPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const router = useRouter();
  const toast = useToast();
  const projects = useData<any[]>('/projects');
  const people = useData<any[]>(user && can('page.employees') ? '/employees' : null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const canCreate = can('projects.create');

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await api<any>('/projects', { method: 'POST', body: clean(formValues(e)) });
      toast.success('Project created');
      setCreating(false);
      router.push(`/projects/${created.id}`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle="Every project in the company, with its status and team size."
        actions={canCreate ? <Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>New project</Button> : undefined}
      />
      {projects.error && <Alert>{projects.error}</Alert>}
      {projects.loading && !projects.data ? (
        <Loading rows={4} />
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(p: any) => p.id}
            rows={projects.data ?? []}
            onRowClick={(p: any) => router.push(`/projects/${p.id}`)}
            empty={<EmptyState title="No projects" body="Projects you are assigned to appear here." />}
            columns={[
              {
                key: 'name',
                header: 'Project',
                render: (p: any) => (
                  <span className="row">
                    <ProjectLogo name={p.name} color={p.color} />
                    <span>
                      <span style={{ fontWeight: 550, display: 'block' }}>{p.name}</span>
                      <span className="caption">{label(p.category)}</span>
                    </span>
                  </span>
                ),
              },
              { key: 'status', header: 'Status', render: (p: any) => <StatusBadge status={p.status} /> },
              { key: 'team', header: 'Assignments', align: 'right', render: (p: any) => p._count?.assignments ?? 0 },
              { key: 'tasks', header: 'Tasks', align: 'right', render: (p: any) => p._count?.tasks ?? 0 },
            ]}
          />
        </div>
      )}

      <Modal
        open={creating}
        title="New project"
        onClose={() => setCreating(false)}
        width={640}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" form="project-form" loading={busy}>Create project</Button>
          </>
        }
      >
        <form id="project-form" className="stack" onSubmit={onCreate}>
          <Field label="Name" required>
            <input className="input" name="name" required minLength={2} />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Category">
              <select className="input" name="category" defaultValue="INTERNAL_PRODUCT">
                {CATEGORIES.map((c) => <option key={c} value={c}>{label(c)}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select className="input" name="status" defaultValue="PLANNING">
                {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
            <Field label="Start date">
              <input className="input" type="date" name="startDate" />
            </Field>
            <Field label="Expected launch">
              <input className="input" type="date" name="expectedLaunchDate" />
            </Field>
          </div>
          <Field label="Description">
            <textarea className="input" name="description" rows={3} />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            {(['projectManagerId', 'operationalManagerId', 'marketingManagerId'] as const).map((key) => (
              <Field key={key} label={key === 'projectManagerId' ? 'Project manager' : key === 'operationalManagerId' ? 'Operations manager' : 'Marketing manager'}>
                <select className="input" name={key} defaultValue="">
                  <option value="">None</option>
                  {(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
              </Field>
            ))}
          </div>
        </form>
      </Modal>
    </>
  );
}
