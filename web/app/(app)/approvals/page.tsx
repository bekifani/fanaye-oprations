'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useProjects } from '@/lib/session';
import { useData } from '@/lib/useData';
import { query } from '@/lib/query';
import { fmtDateTime } from '@/lib/format';
import { EvidenceList } from '@/components/evidence';
import { Alert, Button, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'queue' | 'decided';
type Decision = 'START_REVIEW' | 'APPROVE' | 'REJECT' | 'REQUEST_REVISION';

export default function ApprovalsPage() {
  const { selected } = useProjects();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('queue');
  const [busy, setBusy] = useState(false);
  const [deciding, setDeciding] = useState<{ sub: any; decision: Decision } | null>(null);
  const [note, setNote] = useState('');

  const subs = useData<any[]>(`/kpis/submissions${query({ projectId: selected !== 'company' ? selected : undefined })}`);
  const all = subs.data ?? [];
  const queue = all.filter((s) => ['SUBMITTED', 'UNDER_REVIEW'].includes(s.status));
  const decided = all.filter((s) => ['APPROVED', 'REJECTED', 'REVISION_REQUESTED'].includes(s.status));
  const rows = tab === 'queue' ? queue : decided;

  async function review(sub: any, decision: Decision, extra: { reviewNote?: string; approvedValue?: number } = {}) {
    setBusy(true);
    try {
      await api(`/kpis/submissions/${sub.id}/review`, { method: 'POST', body: { decision, ...extra } });
      toast.success(
        decision === 'START_REVIEW' ? 'Review started' : decision === 'APPROVE' ? 'Report approved' : decision === 'REJECT' ? 'Report rejected' : 'Revision requested',
      );
      setDeciding(null);
      setNote('');
      subs.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  function onApproveClick(sub: any) {
    review(sub, 'APPROVE');
  }

  return (
    <>
      <PageHeader title="Approvals" subtitle="KPI results waiting for review. Approved results count toward performance." />
      <div style={{ marginBottom: 12 }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'queue', label: 'Waiting for review', count: queue.length },
            { value: 'decided', label: 'Decided', count: decided.length },
          ]}
        />
      </div>
      {subs.error && <Alert>{subs.error}</Alert>}
      {subs.loading && !subs.data ? (
        <Loading rows={5} />
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(s: any) => s.id}
            rows={rows}
            empty={<EmptyState title={tab === 'queue' ? 'Nothing waiting' : 'No decisions yet'} body={tab === 'queue' ? 'New KPI reports appear here when a team member submits them.' : undefined} />}
            columns={[
              {
                key: 'emp',
                header: 'Submitted by',
                render: (s: any) => (
                  <div>
                    <div style={{ fontWeight: 550 }}>{s.employee?.fullName ?? '—'}</div>
                    <div className="caption">{s.submittedAt ? fmtDateTime(s.submittedAt) : 'Not yet submitted'}</div>
                  </div>
                ),
              },
              {
                key: 'kpi',
                header: 'KPI',
                render: (s: any) => (
                  <div>
                    <div>{s.kpi?.name}</div>
                    <div className="caption">Target {s.kpi?.target}{s.kpi?.unit ? ` ${s.kpi.unit}` : ''}</div>
                  </div>
                ),
              },
              { key: 'value', header: 'Reported', align: 'right', render: (s: any) => <span style={{ fontWeight: 600 }}>{s.value}</span> },
              { key: 'notes', header: 'Notes', render: (s: any) => <span className="small muted">{s.notes ?? '—'}</span> },
              { key: 'ev', header: 'Evidence', render: (s: any) => <EvidenceList items={s.evidence ?? []} /> },
              { key: 'status', header: 'Status', render: (s: any) => <StatusBadge status={s.status} /> },
              {
                key: 'act',
                header: '',
                align: 'right',
                render: (s: any) => {
                  if (tab === 'decided') return <span className="small muted">{s.reviewedBy?.fullName ? `by ${s.reviewedBy.fullName}` : ''}</span>;
                  if (s.status === 'SUBMITTED') {
                    return <Button size="sm" variant="secondary" disabled={busy} onClick={() => review(s, 'START_REVIEW')}>Start review</Button>;
                  }
                  return (
                    <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
                      <Button size="sm" disabled={busy} onClick={() => onApproveClick(s)}>Approve</Button>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDeciding({ sub: s, decision: 'REQUEST_REVISION' })}>Revise</Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => setDeciding({ sub: s, decision: 'REJECT' })}>Reject</Button>
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      <Modal
        open={!!deciding}
        title={deciding?.decision === 'REJECT' ? 'Reject this report' : 'Request a revision'}
        onClose={() => setDeciding(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeciding(null)}>Cancel</Button>
            <Button
              variant={deciding?.decision === 'REJECT' ? 'danger' : 'primary'}
              loading={busy}
              disabled={note.trim().length < 3}
              onClick={() => deciding && review(deciding.sub, deciding.decision, { reviewNote: note.trim() })}
            >
              {deciding?.decision === 'REJECT' ? 'Reject report' : 'Send back for revision'}
            </Button>
          </>
        }
      >
        <p className="small muted" style={{ marginBottom: 12 }}>
          {deciding?.sub?.employee?.fullName} · {deciding?.sub?.kpi?.name} · reported {deciding?.sub?.value}
        </p>
        <Field label="Note to the employee" required hint="Explain what needs to change (at least 3 characters)">
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Modal>
    </>
  );
}
