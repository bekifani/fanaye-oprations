'use client';

import { useEffect, useMemo, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData } from '@/lib/useData';
import { Alert, Avatar, Card, EmptyState, Loading, PageHeader } from '@/components/ui';
import { ChecklistMatrix } from '@/components/ChecklistMatrix';

/** Checklist matrix for any person: pick who, pick the project, see their tasks day by day. */
export default function ChecklistsPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { selected } = useProjects();
  const directory = can('page.employees');
  const people = useData<any[]>(directory ? '/employees' : null);

  const [employeeId, setEmployeeId] = useState<string>('');
  const [projectId, setProjectId] = useState<string>(selected !== 'company' ? selected : '');

  // Default to yourself, or the first person in the directory.
  useEffect(() => {
    if (!employeeId) {
      const first = directory ? people.data?.[0]?.id : user?.id;
      if (first) setEmployeeId(first);
    }
  }, [directory, people.data, user, employeeId]);

  const person = useMemo(() => {
    if (employeeId && employeeId === user?.id) return user;
    return (people.data ?? []).find((p) => p.id === employeeId);
  }, [employeeId, people.data, user]);

  const projects: { id: string; name: string }[] = useMemo(() => {
    const list: any[] = person?.assignments ?? [];
    const seen = new Map<string, { id: string; name: string }>();
    for (const a of list) if (a.project?.id && !seen.has(a.project.id)) seen.set(a.project.id, { id: a.project.id, name: a.project.name });
    return [...seen.values()];
  }, [person]);

  const canEdit = !!user && (employeeId === user.id || can('employees.edit') || can('company.view'));

  if (!user) return null;

  return (
    <>
      <PageHeader title="Checklist matrix" subtitle="Daily and weekly checklist tasks for a person, project by project." />

      <Card title="Who and where">
        <div className="row wrap" style={{ gap: 12, alignItems: 'flex-end' }}>
          <label className="stack" style={{ gap: 6 }}>
            <span className="small muted">Person</span>
            {directory ? (
              <select className="input" style={{ minWidth: 240 }} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
                {(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.jobTitle ? ` · ${p.jobTitle}` : ''}</option>)}
              </select>
            ) : (
              <span className="row" style={{ gap: 8 }}><Avatar name={user.fullName} size="sm" /> {user.fullName}</span>
            )}
          </label>
          {person && (
            <span className="row small muted" style={{ gap: 8, paddingBottom: 8 }}>
              <Avatar name={person.fullName} size="xs" />
              {person.jobTitle ?? 'No job title'} · {projects.length} project{projects.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
      </Card>

      <div style={{ marginTop: 16 }}>
        <Card title="Matrix">
          {people.loading && directory && !people.data ? (
            <Loading rows={4} />
          ) : people.error ? (
            <Alert>{people.error}</Alert>
          ) : !employeeId ? (
            <EmptyState icon={<ClipboardList size={22} />} title="Choose a person" body="Pick a person above to see their checklist." />
          ) : projects.length === 0 ? (
            <EmptyState title="Not on any project" body="This person needs an active project assignment before checklist items appear." />
          ) : (
            <ChecklistMatrix key={`${employeeId}-${projectId}`} employeeId={employeeId} projects={projects} canEdit={canEdit} />
          )}
        </Card>
      </div>
    </>
  );
}
