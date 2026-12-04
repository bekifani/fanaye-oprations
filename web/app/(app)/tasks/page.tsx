'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LayoutGrid, List, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { DIRECTORY_ROLES, useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { query, isoDate } from '@/lib/query';
import { fmtDateTime, label } from '@/lib/format';
import { BOARD_TO_CHECK, CHECK_TO_BOARD, ensureCompletion } from '@/lib/checklist';
import { scheduleText } from '@/components/WeekdayPicker';
import { EvidenceDialog } from '@/components/evidence';
import { Alert, Button, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Table, Tabs, errMsg, useToast } from '@/components/ui';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
/** Board columns, in order. Checklist items use the same columns. */
const TASK_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'SKIPPED'];

type Scope = 'mine' | 'all';

export default function TasksPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { selected, projects } = useProjects();
  const router = useRouter();
  const toast = useToast();
  const [view, setView] = useState<'board' | 'list'>('board');
  const [scope, setScope] = useState<Scope>('mine');
  // '' = all dates. Checklist items always follow the chosen day, defaulting to today.
  const [date, setDate] = useState('');
  const checklistDay = date || isoDate(0);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [evid, setEvid] = useState<{ row: any; refId: string } | null>(null);

  const projectId = selected !== 'company' ? selected : undefined;
  const tasks = useData<any[]>(`/tasks${query({ projectId, dueOn: date || undefined, mine: scope === 'mine' ? 'true' : undefined })}`);
  const dayChecklist = useData<any>(projectId ? `/checklists/my${query({ projectId, date: checklistDay })}` : null);
  const people = useData<any[]>(user && can('page.employees') ? '/employees' : null);

  // Board cards: tasks, plus the signed-in user's checklist items for the day.
  const taskCards = (tasks.data ?? []).map((t: any) => ({ key: `task:${t.id}`, kind: 'task' as const, task: t, status: t.status }));
  const checkRows: any[] = dayChecklist.data?.rows ?? [];
  const checkCards = checkRows.map((r: any) => ({
    key: `check:${r.item.id}`,
    kind: 'check' as const,
    row: r,
    status: CHECK_TO_BOARD[r.status] ?? 'NOT_STARTED',
  }));
  const cards = [...checkCards, ...taskCards];
  const liveEvidence = evid ? checkRows.find((r: any) => r.item.id === evid.row.item.id) : null;

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const v = clean(formValues(e));
      const created = await api<any>('/tasks', { method: 'POST', body: v });
      toast.success('Task created');
      setCreating(false);
      router.push(`/tasks/${created.id}`);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  /** Moves a card to another column. Tasks are PATCHed; checklist items record a completion. */
  async function moveCard(card: any, status: string) {
    if (card.status === status) return;
    try {
      if (card.kind === 'task') {
        await api(`/tasks/${card.task.id}`, { method: 'PATCH', body: { status } });
      } else {
        await api('/checklists/completions', {
          method: 'POST',
          body: { checklistItemId: card.row.item.id, date: checklistDay, status: BOARD_TO_CHECK[status] },
        });
      }
      toast.success(`Moved to ${label(status)}`);
      tasks.reload();
      dayChecklist.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function openEvidence(row: any) {
    try {
      const refId = await ensureCompletion(row, checklistDay);
      setEvid({ row, refId });
      dayChecklist.reload();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  function dropOn(status: string) {
    const card = cards.find((c) => c.key === dragKey);
    setDragKey(null);
    if (card) moveCard(card, status);
  }

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle="Your tasks and checklist items. Move cards across the board as the work progresses."
        actions={<Button icon={<Plus size={16} />} onClick={() => setCreating(true)}>New task</Button>}
      />

      <div className="row wrap" style={{ gap: 12, marginBottom: 16, justifyContent: 'space-between' }}>
        <div className="row wrap" style={{ gap: 10 }}>
          <Tabs<Scope>
            value={scope}
            onChange={setScope}
            items={[
              { value: 'mine', label: 'Assigned to me' },
              { value: 'all', label: 'All tasks' },
            ]}
          />
          <label className="row small" style={{ gap: 8 }}>
            <span className="muted">Due on</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 'auto' }} aria-label="Filter by date" />
          </label>
          <Button size="sm" variant="secondary" onClick={() => setDate(isoDate(0))}>Today</Button>
          <Button size="sm" variant="ghost" onClick={() => setDate('')}>All dates</Button>
        </div>
        <div className="row" style={{ gap: 4 }} role="group" aria-label="View">
          <Button size="sm" variant={view === 'board' ? 'primary' : 'ghost'} icon={<LayoutGrid size={15} />} onClick={() => setView('board')}>Board</Button>
          <Button size="sm" variant={view === 'list' ? 'primary' : 'ghost'} icon={<List size={15} />} onClick={() => setView('list')}>List</Button>
        </div>
      </div>

      {!projectId && (
        <p className="small muted" style={{ marginBottom: 12 }}>
          Pick a project in the top bar to include its checklist items on the board.
        </p>
      )}
      {projectId && dayChecklist.data && (
        <p className="small muted" style={{ marginBottom: 12 }}>
          Checklist items for {new Date(`${checklistDay}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
          {' '}· {dayChecklist.data.summary?.completed ?? 0}/{dayChecklist.data.summary?.total ?? 0} done
        </p>
      )}

      {tasks.error && <Alert>{tasks.error}</Alert>}
      {(tasks.loading && !tasks.data) ? (
        <Loading rows={5} />
      ) : view === 'board' ? (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${TASK_STATUSES.length}, minmax(210px, 1fr))`, gap: 12, overflowX: 'auto', alignItems: 'start' }}>
          {TASK_STATUSES.map((status) => {
            const column = cards.filter((c) => c.status === status);
            return (
              <div
                key={status}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  dropOn(status);
                }}
                style={{ background: 'var(--sunken)', borderRadius: 14, padding: 10, minHeight: 260, border: '1px solid var(--border)' }}
              >
                <div className="row between" style={{ padding: '4px 4px 10px' }}>
                  <StatusBadge status={status} />
                  <span className="small muted">{column.length}</span>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  {column.length === 0 && <span className="small faint" style={{ padding: 4 }}>Drop cards here</span>}
                  {column.map((card) => (
                    <BoardCard
                      key={card.key}
                      card={card}
                      onDragStart={() => setDragKey(card.key)}
                      onOpen={() => card.kind === 'task' && router.push(`/tasks/${card.task.id}`)}
                      onMove={(s) => moveCard(card, s)}
                      onEvidence={() => card.kind === 'check' && openEvidence(card.row)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card card-flush">
          <Table
            rowKey={(t: any) => t.id}
            rows={tasks.data ?? []}
            onRowClick={(t: any) => router.push(`/tasks/${t.id}`)}
            empty={<EmptyState title="No tasks here" body={scope === 'mine' ? 'Tasks assigned to you appear here.' : 'No tasks match these filters.'} />}
            columns={[
              { key: 'title', header: 'Task', render: (t: any) => <Link href={`/tasks/${t.id}`} onClick={(e) => e.stopPropagation()} style={{ fontWeight: 550 }}>{t.title}</Link> },
              { key: 'project', header: 'Project', render: (t: any) => t.project?.name ?? '—' },
              { key: 'assignee', header: 'Assignee', render: (t: any) => t.assignee?.fullName ?? <span className="faint">Unassigned</span> },
              { key: 'priority', header: 'Priority', render: (t: any) => <StatusBadge status={t.priority} /> },
              { key: 'status', header: 'Status', render: (t: any) => <StatusBadge status={t.status} /> },
              { key: 'due', header: 'Due', render: (t: any) => (t.dueDate ? fmtDateTime(t.dueDate) : '—') },
            ]}
          />
        </div>
      )}

      <EvidenceDialog
        open={!!evid}
        title={`Evidence: ${evid?.row?.item?.title ?? ''}`}
        onClose={() => setEvid(null)}
        kind="CHECKLIST_COMPLETION"
        refId={evid?.refId ?? null}
        items={liveEvidence?.completion?.evidence ?? []}
        onChanged={() => dayChecklist.reload()}
        hint={evid?.row?.item?.requiresEvidence ? 'This item requires evidence before it can be marked Done.' : 'Attach photos, files or a voice note for this item.'}
      />

      <Modal
        open={creating}
        title="New task"
        onClose={() => setCreating(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" form="task-form" loading={busy}>Create task</Button>
          </>
        }
      >
        <TaskForm id="task-form" onSubmit={onCreate} projects={projects} people={people.data ?? []} selected={selected} />
      </Modal>
    </>
  );
}

function BoardCard({
  card,
  onDragStart,
  onOpen,
  onMove,
  onEvidence,
}: {
  card: any;
  onDragStart: () => void;
  onOpen: () => void;
  onMove: (status: string) => void;
  onEvidence: () => void;
}) {
  const isCheck = card.kind === 'check';
  const title = isCheck ? card.row.item.title : card.task.title;
  const evidenceCount = isCheck ? card.row.completion?.evidence?.length ?? 0 : 0;
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className="card"
      style={{ padding: 12, cursor: isCheck ? 'grab' : 'pointer', borderLeft: isCheck ? '3px solid var(--gold)' : undefined }}
    >
      <div style={{ fontWeight: 550, marginBottom: 4 }}>{title}</div>
      {isCheck ? (
        <div className="small muted">
          Checklist · {card.row.item.position}
          <div className="faint">{scheduleText(card.row.item.recurrence, card.row.item.weekdays)}{card.row.item.dueTime ? ` · due ${card.row.item.dueTime}` : ''}</div>
          {card.row.overdue && card.row.status === 'PENDING' && <div style={{ color: 'var(--danger)' }}>Overdue</div>}
        </div>
      ) : (
        <div className="small muted">{card.task.project?.name ?? ''}</div>
      )}
      <div className="row between small" style={{ marginTop: 8 }}>
        {isCheck ? <StatusBadge status={card.row.item.priority} /> : <StatusBadge status={card.task.priority} />}
        <span className="muted">{isCheck ? 'You' : card.task.assignee?.fullName ?? 'Unassigned'}</span>
      </div>
      {!isCheck && card.task.dueDate && <div className="small faint" style={{ marginTop: 6 }}>Due {fmtDateTime(card.task.dueDate)}</div>}
      <div className="row between wrap" style={{ marginTop: 10, gap: 6 }} onClick={(e) => e.stopPropagation()}>
        <select
          className="input"
          value={card.status}
          onChange={(e) => onMove(e.target.value)}
          aria-label={`Change status of ${title}`}
          style={{ width: 'auto', height: 32, fontSize: 12, padding: '0 8px' }}
        >
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>{label(s)}</option>
          ))}
        </select>
        {isCheck ? (
          <button type="button" className="small" onClick={onEvidence} style={{ background: 'none', border: 0, color: 'var(--brand)', cursor: 'pointer', fontWeight: 600 }}>
            Evidence{evidenceCount ? ` (${evidenceCount})` : ''}
          </button>
        ) : (
          <span className="small faint">{card.task._count?.comments ?? 0} comment{card.task._count?.comments === 1 ? '' : 's'}</span>
        )}
      </div>
    </div>
  );
}

function TaskForm({
  id,
  onSubmit,
  projects,
  people,
  selected,
}: {
  id: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  projects: Array<{ id: string; name: string }>;
  people: any[];
  selected: string;
}) {
  return (
    <form id={id} className="stack" onSubmit={onSubmit}>
      <Field label="Project" required>
        <select className="input" name="projectId" required defaultValue={selected !== 'company' ? selected : ''}>
          <option value="" disabled>Choose a project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Title" required>
        <input className="input" name="title" required minLength={2} />
      </Field>
      <Field label="Description">
        <textarea className="input" name="description" rows={3} />
      </Field>
      <div className="grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Field label="Priority">
          <select className="input" name="priority" defaultValue="MEDIUM">
            {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="input" name="status" defaultValue="NOT_STARTED">
            {TASK_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
        </Field>
        <Field label="Due date">
          <input className="input" type="date" name="dueDate" />
        </Field>
        <Field label="Assignee">
          <select className="input" name="assigneeId" defaultValue="">
            <option value="">Unassigned</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
          </select>
        </Field>
      </div>
    </form>
  );
}
