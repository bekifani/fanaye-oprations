'use client';

import { useState } from 'react';
import { useProjects } from '@/lib/session';
import { useData } from '@/lib/useData';
import { isoDate, query } from '@/lib/query';
import { fmtDateTime, label } from '@/lib/format';
import { Alert, EmptyState, Field, Loading, PageHeader, Table, UserCell } from '@/components/ui';

const TYPES = ['', 'CHECKLIST_COMPLETED', 'KPI_SUBMITTED', 'KPI_APPROVED', 'KPI_REJECTED', 'TASK_CREATED', 'TASK_STATUS_CHANGED', 'ATTENDANCE_CORRECTED', 'LEAVE_REQUESTED', 'LEAVE_DECIDED', 'SETTINGS_UPDATED', 'EMPLOYEE_UPDATED', 'PROJECT_UPDATED'];

export default function ActivityPage() {
  const { selected } = useProjects();
  const [type, setType] = useState('');
  const [from, setFrom] = useState(isoDate(-7));
  const [to, setTo] = useState(isoDate());
  const [expanded, setExpanded] = useState<string | null>(null);

  const path = `/activity${query({
    projectId: selected !== 'company' ? selected : undefined,
    type: type || undefined,
    from,
    to,
    limit: 200,
  })}`;
  const log = useData<any[]>(path);

  return (
    <>
      <PageHeader title="Activity logs" subtitle="Audit trail of every important change, with before and after values." />
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Field label="Event type">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{t ? label(t) : 'All events'}</option>)}
          </select>
        </Field>
        <Field label="From"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      {log.error && <Alert>{log.error}</Alert>}
      {log.loading && !log.data ? (
        <Loading rows={6} />
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(a: any) => a.id}
            rows={log.data ?? []}
            onRowClick={(a: any) => setExpanded(expanded === a.id ? null : a.id)}
            empty={<EmptyState title="Nothing in this range" />}
            columns={[
              { key: 'when', header: 'When', render: (a: any) => fmtDateTime(a.createdAt) },
              { key: 'actor', header: 'By', render: (a: any) => a.actor?.fullName ? <UserCell name={a.actor.fullName} size="xs" /> : 'System' },
              { key: 'type', header: 'Event', render: (a: any) => <span className="small">{label(a.type)}</span> },
              {
                key: 'sum',
                header: 'Summary',
                render: (a: any) => (
                  <div>
                    <div>{a.summary}</div>
                    {expanded === a.id && (a.before || a.after) && (
                      <pre className="small" style={{ marginTop: 8, background: 'var(--sunken)', padding: 10, borderRadius: 8, overflow: 'auto', maxWidth: 560 }}>
                        {JSON.stringify({ before: a.before, after: a.after }, null, 2)}
                      </pre>
                    )}
                  </div>
                ),
              },
              { key: 'proj', header: 'Project', render: (a: any) => a.project?.name ?? '—' },
            ]}
          />
        </div>
      )}
    </>
  );
}
