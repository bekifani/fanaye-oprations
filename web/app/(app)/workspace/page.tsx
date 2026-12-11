'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Clock, Coffee, LogIn, LogOut } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth, useProjects } from '@/lib/session';
import { useData } from '@/lib/useData';
import { query, autoGrid } from '@/lib/query';
import { fmtDateTime, fmtMinutes, fmtPct, label } from '@/lib/format';
import { EvidenceDialog } from '@/components/evidence';
import { ensureCompletion } from '@/lib/checklist';
import { Alert, Button, Card, EmptyState, Loading, Metric, Modal, PageHeader, Progress, StatusBadge, Table, achievementTone, errMsg, useToast } from '@/components/ui';

export default function WorkspacePage() {
  const { user } = useAuth();
  const { selected, projects } = useProjects();
  const toast = useToast();
  const ws = useData<any>(`/dashboard/workspace${query({ projectId: selected !== 'company' ? selected : undefined })}`);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [evid, setEvid] = useState<{ row: any; refId: string } | null>(null);

  const d = ws.data;
  // Evidence for the open dialog comes from the live checklist data, so uploads appear immediately.
  const evidRow = evid && d?.checklist ? d.checklist.rows.find((r: any) => r.item.id === evid.row.item.id) : null;
  // Daily items reset every midnight; weekly items stay all week and reset Monday.
  const dailyRows: any[] = (d?.checklist?.rows ?? []).filter((r: any) => r.cadence !== 'weekly');
  const weeklyRows: any[] = (d?.checklist?.rows ?? []).filter((r: any) => r.cadence === 'weekly');

  async function attendance(path: string, done: string) {
    setBusy(true);
    try {
      await api(path, { method: 'POST' });
      toast.success(done);
      ws.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function record(row: any, status: string, missedReason?: string) {
    setBusy(true);
    try {
      await api('/checklists/completions', {
        method: 'POST',
        body: { checklistItemId: row.item.id, date: d.checklist.date, status, missedReason },
      });
      toast.success(`${row.item.title}: ${label(status).toLowerCase()}`);
      ws.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  /** Opens the evidence dialog for a checklist row; the record is created first if it does not exist yet. */
  async function openEvidence(row: any) {
    try {
      const refId = await ensureCompletion(row, d.checklist.date);
      setEvid({ row, refId });
      ws.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function submitMissed() {
    if (!missing || reason.trim().length < 3) return;
    await record(missing, 'MISSED', reason.trim());
    setMissing(null);
    setReason('');
  }

  if (!user) return null;
  if (ws.loading && !d) return <Loading rows={5} />;
  if (ws.error) return <Alert>{ws.error}</Alert>;
  if (!d) return null;

  const clockedIn = d.attendance.clockedIn;
  const rec = d.attendance.record;
  const hasSelected = !!d.selectedProject;

  return (
    <>
      <PageHeader
        title={`Good ${greeting()}, ${user.fullName.split(' ')[0]}`}
        subtitle={hasSelected ? `${d.selectedProject.name} · ${d.selectedProject.positions.join(', ')}` : 'You are not assigned to a project yet.'}
        actions={
          <>
            {!clockedIn && (
              <Button icon={<LogIn size={16} />} loading={busy} onClick={() => attendance('/attendance/clock-in', 'Clocked in')}>
                Clock in
              </Button>
            )}
            {clockedIn && (
              <>
                <Button variant="secondary" icon={<Coffee size={16} />} disabled={busy} onClick={() => attendance('/attendance/break/start', 'Break started')}>
                  Start break
                </Button>
                <Button variant="secondary" disabled={busy} onClick={() => attendance('/attendance/break/end', 'Break ended')}>
                  End break
                </Button>
                <Button variant="danger" icon={<LogOut size={16} />} disabled={busy} onClick={() => attendance('/attendance/clock-out', 'Clocked out')}>
                  Clock out
                </Button>
              </>
            )}
          </>
        }
      />

      {!hasSelected && (
        <EmptyState
          icon={<Clock size={24} />}
          title="No project assignment"
          body="Ask your project manager to assign you. Your attendance and tasks still work from here."
        />
      )}

      <div style={autoGrid(190)}>
        <Metric
          label="Today"
          value={clockedIn ? 'Clocked in' : rec?.clockOut ? 'Finished' : 'Not clocked in'}
          sub={rec?.clockIn ? `In at ${fmtDateTime(rec.clockIn)}` : 'No clock-in recorded'}
          icon={<Clock size={16} />}
        />
        <Metric label="Checklist" value={`${d.checklist?.summary?.completed ?? 0}/${d.checklist?.rows?.length ?? 0}`} sub="Items completed today" />
        <Metric label="Weighted KPI" value={fmtPct(d.kpis?.weighted ?? null)} sub="Approved reports, this week" />
        <Metric label="Open tasks" value={d.tasks.length} sub={`${d.unreadNotifications} unread notifications`} />
      </div>

      {d.checklist && (
        <div style={{ marginTop: 16 }} className="stack">
          <Card title="Today's checklist" actions={<span className="small muted">{d.checklist.date}</span>} flush>
            <Table
              rowKey={(r: any) => r.item.id}
              rows={dailyRows}
              empty={<EmptyState title="Nothing scheduled today" />}
              columns={CHECKLIST_COLUMNS({ openEvidence, record, setMissing, busy })}
            />
          </Card>
          <Card
            title="This week's checklist"
            actions={<span className="small muted">Resets Monday · {d.checklist.summary?.weeklyDone ?? 0}/{d.checklist.summary?.weeklyTotal ?? 0} done</span>}
            flush
          >
            <Table
              rowKey={(r: any) => r.item.id}
              rows={weeklyRows}
              empty={<EmptyState title="No weekly items" body="Weekly tasks appear here and stay until the week resets on Monday." />}
              columns={CHECKLIST_COLUMNS({ openEvidence, record, setMissing, busy })}
            />
          </Card>
        </div>
      )}

      <div style={{ ...autoGrid(440), marginTop: 16, alignItems: 'start' }}>
        <Card title="My KPIs" actions={<Link href="/kpis" className="small">Report progress</Link>} flush>
          <Table
            rowKey={(i: any) => i.kpi.id}
            rows={d.kpis?.items ?? []}
            empty={<EmptyState title="No KPIs assigned" body="KPIs appear here once your manager sets targets for your position." />}
            columns={[
              { key: 'name', header: 'KPI', render: (i: any) => <span style={{ fontWeight: 550 }}>{i.kpi.name}</span> },
              { key: 'actual', header: 'Actual / target', render: (i: any) => `${i.actual} / ${i.target}${i.kpi.unit ? ` ${i.kpi.unit}` : ''}` },
              {
                key: 'ach',
                header: 'Achievement',
                render: (i: any) => (
                  <div style={{ minWidth: 120 }}>
                    <span className={`small tone-${achievementTone(i.achievement)}`} style={{ fontWeight: 600 }}>{fmtPct(i.achievement)}</span>
                    <Progress value={i.achievement} tone={achievementTone(i.achievement)} />
                  </div>
                ),
              },
            ]}
          />
        </Card>

        <Card title="My open tasks" actions={<Link href="/tasks" className="small">All tasks</Link>} flush>
          <Table
            rowKey={(t: any) => t.id}
            rows={d.tasks}
            onRowClick={(t: any) => (window.location.href = `/tasks?task=${t.id}`)}
            empty={<EmptyState title="No open tasks" />}
            columns={[
              { key: 'title', header: 'Task', render: (t: any) => <span style={{ fontWeight: 550 }}>{t.title}</span> },
              { key: 'project', header: 'Project', render: (t: any) => t.project?.name ?? '—' },
              { key: 'status', header: 'Status', render: (t: any) => <StatusBadge status={t.status} /> },
              { key: 'due', header: 'Due', render: (t: any) => (t.dueDate ? fmtDateTime(t.dueDate) : '—') },
            ]}
          />
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card title="Recent activity" flush>
          <Table
            rowKey={(a: any) => a.id}
            rows={d.activity}
            empty={<EmptyState title="No activity yet" />}
            columns={[
              { key: 'time', header: 'When', render: (a: any) => fmtDateTime(a.createdAt) },
              { key: 'summary', header: 'Activity', render: (a: any) => a.summary },
              { key: 'type', header: 'Type', render: (a: any) => <span className="small muted">{label(a.type)}</span> },
            ]}
          />
        </Card>
      </div>


      <EvidenceDialog
        open={!!evid}
        title={`Evidence: ${evid?.row?.item?.title ?? ''}`}
        onClose={() => setEvid(null)}
        kind="CHECKLIST_COMPLETION"
        refId={evid?.refId ?? null}
        items={evidRow?.completion?.evidence ?? []}
        onChanged={ws.reload}
        hint={evid?.row?.item?.requiresEvidence ? 'This item requires evidence before it can be marked Complete.' : 'Attach photos, files or a voice note for this item.'}
      />

      <Modal
        open={!!missing}
        title="Why was this missed?"
        onClose={() => setMissing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setMissing(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} disabled={reason.trim().length < 3} onClick={submitMissed}>Record as missed</Button>
          </>
        }
      >
        <p className="small muted" style={{ marginBottom: 12 }}>{missing?.item?.title}</p>
        <label className="field">
          <span className="field-label">Reason <em>*</em></span>
          <textarea className="input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain briefly, at least 3 characters" />
        </label>
      </Modal>
    </>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

/** Shared columns for the daily and weekly checklist tables. */
function CHECKLIST_COLUMNS(actions: {
  openEvidence: (r: any) => void;
  record: (r: any, status: string) => void;
  setMissing: (r: any) => void;
  busy: boolean;
}) {
  return [
    {
      key: 'item',
      header: 'Item',
      render: (r: any) => (
        <div>
          <div style={{ fontWeight: 550 }}>
            {r.item.title}
            <span
              className="caption"
              style={{ marginLeft: 8, padding: '1px 7px', borderRadius: 999, border: '1px solid var(--border)', background: 'var(--sunken)' }}
            >
              {r.cadence === 'weekly' ? 'Weekly' : 'Daily'}
            </span>
          </div>
          <div className="caption">
            {r.item.dueTime ? `Due ${r.item.dueTime}` : 'Any time'}
            {r.item.requiresEvidence ? ' · evidence required' : ''}
          </div>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (r: any) => <StatusBadge status={r.overdue && r.status === 'PENDING' ? 'OVERDUE' : r.status} text={r.overdue && r.status === 'PENDING' ? 'Overdue' : undefined} /> },
    {
      key: 'actions',
      header: '',
      align: 'right' as const,
      render: (r: any) => (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <Button size="sm" variant="ghost" onClick={() => actions.openEvidence(r)}>
            {`Evidence${r.completion?.evidence?.length ? ` (${r.completion.evidence.length})` : ''}`}
          </Button>
          {!(r.status === 'COMPLETED' || r.status === 'NOT_APPLICABLE') && (
            <>
              <Button size="sm" disabled={actions.busy} onClick={() => actions.record(r, 'COMPLETED')}>Complete</Button>
              <Button size="sm" variant="ghost" disabled={actions.busy} onClick={() => actions.setMissing(r)}>Missed</Button>
            </>
          )}
        </div>
      ),
    },
  ];
}
