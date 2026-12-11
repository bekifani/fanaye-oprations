'use client';

import { useEffect, useState } from 'react';
import { Calendar, Check, CheckCircle2, ChevronDown, ChevronRight, CircleDashed, Flag, LayoutGrid, List, MessageSquare, Plus, Search, User, X } from 'lucide-react';
import { api } from '@/lib/api';
import { DIRECTORY_ROLES, useAuth, useProjects } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { query, isoDate } from '@/lib/query';
import { fmtDateTime, label } from '@/lib/format';
import { BOARD_TO_CHECK, CHECK_TO_BOARD, ensureCompletion } from '@/lib/checklist';
import { scheduleText } from '@/components/WeekdayPicker';
import { EvidenceDialog } from '@/components/evidence';
import { TaskDetailModal } from '@/components/task-detail-modal';
import { Alert, Avatar, Button, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Tabs, errMsg, useToast } from '@/components/ui';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
/** Board columns, in order. Checklist items use the same columns. */
const TASK_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'SKIPPED'];

type Scope = 'mine' | 'all';

export default function TasksPage() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { selected, projects } = useProjects();
  const toast = useToast();
  const [view, setView] = useState<'board' | 'list'>('list');
  const [scope, setScope] = useState<Scope>('mine');
  const [search, setSearch] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  // '' = all dates. Checklist items always follow the chosen day, defaulting to today.
  const [date, setDate] = useState('');
  const checklistDay = date || isoDate(0);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createdCount, setCreatedCount] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [overCol, setOverCol] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [evid, setEvid] = useState<{ row: any; refId: string } | null>(null);

  const projectId = selected !== 'company' ? selected : undefined;
  const tasks = useData<any[]>(`/tasks${query({ projectId, dueOn: date || undefined, mine: scope === 'mine' ? 'true' : undefined })}`);
  const dayChecklist = useData<any>(projectId ? `/checklists/my${query({ projectId, date: checklistDay })}` : null);
  const people = useData<any[]>(user && can('page.employees') ? '/employees' : null);

  // Board cards: tasks, plus the signed-in user's checklist items for the day.
  const q = search.trim().toLowerCase();
  const filteredTasks = (tasks.data ?? []).filter((t: any) => !q || t.title?.toLowerCase().includes(q) || t.project?.name?.toLowerCase().includes(q));
  const taskCards = filteredTasks.map((t: any) => ({ key: `task:${t.id}`, kind: 'task' as const, task: t, status: t.status }));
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
      const { recurrence, ...rest } = v as Record<string, any>;
      if (recurrence && recurrence !== 'NONE') {
        // Recurring: create a template; a task instance is generated each due day and kept for tracking.
        await api<any>('/task-templates', { method: 'POST', body: { ...rest, recurrence } });
        toast.success('Recurring task created');
      } else {
        await api<any>('/tasks', { method: 'POST', body: rest });
        toast.success('Task created');
      }
      setCreatedCount((n) => n + 1);
      // Keep the modal open for the next one: reset the form but stay on the page.
      (e.target as HTMLFormElement).reset();
      setFormKey((k) => k + 1);
      tasks.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setCreatedCount(0);
    setFormKey((k) => k + 1);
    setCreating(true);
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
    setOverCol(null);
    if (card) moveCard(card, status);
  }

  // Deep link: notifications / dashboard open /tasks?task=<id> in the modal.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('task');
    if (id) setDetailId(id);
  }, []);

  // Selection belongs to the current filter set.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [scope, date, projectId, search, view]);

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGroup(ids: string[]) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const all = ids.every((id) => next.has(id));
      ids.forEach((id) => (all ? next.delete(id) : next.add(id)));
      return next;
    });
  }

  async function bulkSetStatus(status: string) {
    const targets = filteredTasks.filter((t: any) => selectedIds.has(t.id) && t.status !== status);
    if (!targets.length) return;
    let ok = 0;
    for (const t of targets) {
      try {
        await api(`/tasks/${t.id}`, { method: 'PATCH', body: { status } });
        ok++;
      } catch {
        /* keep going; the count below reports failures */
      }
    }
    toast.success(ok ? `${ok} task${ok === 1 ? '' : 's'} set to ${label(status)}` : 'No tasks could be updated');
    if (ok < targets.length) toast.error(`${targets.length - ok} could not be updated`);
    setSelectedIds(new Set());
    tasks.reload();
  }

  return (
    <>
      <PageHeader
        title="Tasks"
        subtitle="Your tasks and checklist items. Move cards across the board as the work progresses."
        actions={<Button icon={<Plus size={16} />} onClick={openCreate}>New task</Button>}
      />

      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
        <div
          className="row"
          style={{ gap: 3, padding: 3, background: 'var(--sunken)', border: '1px solid var(--border)', borderRadius: 12, width: 'fit-content' }}
        >
          {([
            { value: 'list', label: 'List', icon: <List size={15} /> },
            { value: 'board', label: 'Board', icon: <LayoutGrid size={15} /> },
          ] as const).map((v) => (
            <button
              key={v.value}
              type="button"
              onClick={() => setView(v.value)}
              className="row"
              style={{
                gap: 6,
                padding: '6px 14px',
                borderRadius: 9,
                border: 0,
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: view === v.value ? 600 : 500,
                color: view === v.value ? 'var(--ink)' : 'var(--muted)',
                background: view === v.value ? '#fff' : 'transparent',
                boxShadow: view === v.value ? '0 1px 2px rgba(19,32,26,0.12)' : 'none',
                transition: 'all 0.18s ease',
              }}
            >
              {v.icon} {v.label}
            </button>
          ))}
        </div>
      </div>

      <div className="row wrap" style={{ gap: 10, marginBottom: 16, justifyContent: 'space-between' }}>
        <div className="row wrap" style={{ gap: 8 }}>
          <span
            className="small"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: '9999px',
              background: 'var(--sunken)',
              border: '1px solid var(--border)',
              color: 'var(--ink)',
              fontWeight: 500,
            }}
          >
            Group: Status
          </span>
          <Tabs<Scope>
            value={scope}
            onChange={setScope}
            items={[
              { value: 'mine', label: 'Assigned to me' },
              { value: 'all', label: 'All tasks' },
            ]}
          />
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 'auto', height: 32, padding: '0 10px', fontSize: 12.5 }} aria-label="Filter by date" />
          <Button size="sm" variant="secondary" onClick={() => setDate(isoDate(0))}>Today</Button>
          {date && <Button size="sm" variant="ghost" onClick={() => setDate('')}>All dates</Button>}
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <div className="topbar-search-box" style={{ width: 200, height: 32 }}>
            <Search size={13} className="muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              aria-label="Search tasks"
            />
          </div>
          <Button
            size="sm"
            variant={showClosed ? 'secondary' : 'ghost'}
            icon={<CheckCircle2 size={14} />}
            onClick={() => setShowClosed((v) => !v)}
          >
            Closed
          </Button>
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

      {selectedIds.size > 0 && (
        <div
          role="toolbar"
          aria-label="Bulk actions"
          className="row between wrap"
          style={{
            position: 'fixed',
            left: '50%',
            bottom: 24,
            transform: 'translateX(-50%)',
            zIndex: 90,
            gap: 14,
            padding: '10px 12px 10px 18px',
            borderRadius: 999,
            background: '#0b0f0d',
            color: '#fff',
            boxShadow: '0 12px 36px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.25)',
            border: '1px solid rgba(255,255,255,0.08)',
            maxWidth: 'calc(100vw - 32px)',
            animation: 'bulkBar 0.22s ease-out',
          }}
        >
          <span className="row" style={{ gap: 8, fontWeight: 600, fontSize: 13 }}>
            <span style={{ display: 'inline-grid', placeItems: 'center', width: 22, height: 22, borderRadius: '50%', background: 'var(--moss)', color: '#fff', fontSize: 12 }}>
              {selectedIds.size}
            </span>
            selected
          </span>
          <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.14)' }} />
          <span className="row wrap" style={{ gap: 4 }}>
            <span className="small" style={{ opacity: 0.6, marginRight: 4 }}>Set status</span>
            {TASK_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => bulkSetStatus(s)}
                style={{ padding: '5px 11px', borderRadius: 999, border: '1px solid transparent', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'background 0.15s ease' }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.08)')}
              >
                {label(s)}
              </button>
            ))}
          </span>
          <button
            type="button"
            aria-label="Clear selection"
            onClick={() => setSelectedIds(new Set())}
            style={{ display: 'inline-grid', placeItems: 'center', width: 28, height: 28, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,0.08)', color: '#fff', cursor: 'pointer' }}
          >
            <X size={14} />
          </button>
          <style>{`@keyframes bulkBar { from { opacity: 0; transform: translate(-50%, 10px) } to { opacity: 1; transform: translate(-50%, 0) } }`}</style>
        </div>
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
                onDragOver={(e) => { e.preventDefault(); setOverCol(status); }}
                onDragLeave={() => setOverCol((c) => (c === status ? null : c))}
                onDrop={(e) => {
                  e.preventDefault();
                  dropOn(status);
                }}
                style={{
                  background: overCol === status ? 'var(--sage)' : 'var(--sunken)',
                  borderRadius: 14,
                  padding: 10,
                  minHeight: 260,
                  border: overCol === status ? '1.5px dashed var(--forest-2)' : '1px solid var(--border)',
                  transition: 'all 0.15s ease',
                }}
              >
                <div className="row between" style={{ padding: '4px 4px 10px' }}>
                  <span className="row" style={{ gap: 8 }}>
                    <StatusBadge status={status} />
                    <span
                      className="small"
                      style={{ minWidth: 20, textAlign: 'center', padding: '1px 7px', borderRadius: 999, background: '#fff', border: '1px solid var(--border)', fontWeight: 600 }}
                    >
                      {column.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Add task to ${label(status)}`}
                    onClick={openCreate}
                    className="icon-btn"
                    style={{ display: 'inline-grid', placeItems: 'center' }}
                  >
                    <Plus size={15} />
                  </button>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  {column.length === 0 && <span className="small faint" style={{ padding: 4 }}>Drop cards here</span>}
                  {column.map((card) => (
                    <BoardCard
                      key={card.key}
                      card={card}
                      dragging={dragKey === card.key}
                      selected={card.kind === 'task' && selectedIds.has(card.task.id)}
                      onToggleSelect={card.kind === 'task' ? () => toggleSelected(card.task.id) : undefined}
                      onDragStart={() => setDragKey(card.key)}
                      onDragEnd={() => { setDragKey(null); setOverCol(null); }}
                      onOpen={() => card.kind === 'task' && setDetailId(card.task.id)}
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
        <ClickUpListView
          tasks={filteredTasks}
          scope={scope}
          showClosed={showClosed}
          selectedIds={selectedIds}
          onToggle={toggleSelected}
          onToggleGroup={toggleGroup}
          onOpen={(id) => setDetailId(id)}
          onStatusChange={(t, nextStatus) => moveCard({ kind: 'task', key: `t:${t.id}`, status: t.status, task: t }, nextStatus)}
          onAddTask={openCreate}
        />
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
        width={620}
        onClose={() => setCreating(false)}
        footer={
          <>
            <span className="small muted" style={{ marginRight: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 size={14} />
              {createdCount > 0 ? `${createdCount} created · keep going or close` : 'The dialog stays open so you can add several'}
            </span>
            <Button variant="ghost" onClick={() => setCreating(false)}>Done</Button>
            <Button type="submit" form="task-form" loading={busy} icon={<Plus size={15} />}>Create task</Button>
          </>
        }
      >
        <TaskForm key={formKey} id="task-form" onSubmit={onCreate} projects={projects} people={people.data ?? []} selected={selected} />
      </Modal>

      <TaskDetailModal
        taskId={detailId}
        people={people.data ?? []}
        onClose={() => setDetailId(null)}
        onNavigate={(id) => setDetailId(id)}
        onChanged={() => tasks.reload()}
      />
    </>
  );
}

/** Round checkbox — checks the box to select; the box itself also marks Done via the status pill. */
function TaskCheck({ checked, onToggle, done, labelText }: { checked: boolean; onToggle?: () => void; done?: boolean; labelText: string }) {
  const filled = checked || done;
  return (
    <button
      type="button"
      aria-label={checked ? `Deselect ${labelText}` : `Select ${labelText}`}
      aria-pressed={checked}
      onClick={(e) => { e.stopPropagation(); onToggle?.(); }}
      style={{
        width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
        display: 'inline-grid', placeItems: 'center', cursor: onToggle ? 'pointer' : 'default',
        border: filled ? '2px solid var(--forest)' : '2px solid var(--border-strong)',
        background: filled ? 'var(--forest)' : '#fff', color: '#fff',
        transition: 'all 0.15s ease',
      }}
    >
      {filled && <Check size={12} strokeWidth={3.5} />}
    </button>
  );
}

const PRIORITY_BAR: Record<string, string> = { URGENT: 'var(--danger)', HIGH: '#e07a2f', MEDIUM: 'var(--gold)', LOW: 'var(--border-strong)' };

function BoardCard({
  card,
  dragging,
  selected,
  onToggleSelect,
  onDragStart,
  onDragEnd,
  onOpen,
  onMove,
  onEvidence,
}: {
  card: any;
  dragging?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOpen: () => void;
  onMove: (status: string) => void;
  onEvidence: () => void;
}) {
  const isCheck = card.kind === 'check';
  const title = isCheck ? card.row.item.title : card.task.title;
  const evidenceCount = isCheck ? card.row.completion?.evidence?.length ?? 0 : 0;
  const done = card.status === 'DONE';
  const overdue = !isCheck && card.task.dueDate && !done && card.status !== 'SKIPPED' && new Date(card.task.dueDate).getTime() < Date.now();
  const comments = !isCheck ? card.task._count?.comments ?? 0 : 0;
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className="card"
      style={{
        padding: 12,
        cursor: isCheck ? 'grab' : 'pointer',
        borderLeft: `3px solid ${isCheck ? 'var(--gold)' : (PRIORITY_BAR[card.task?.priority] ?? 'transparent')}`,
        borderColor: selected ? 'var(--forest)' : undefined,
        boxShadow: dragging ? '0 14px 30px rgba(19,32,26,0.22)' : selected ? '0 0 0 2px var(--forest), 0 6px 18px rgba(19,32,26,0.12)' : '0 1px 2px rgba(19,32,26,0.06)',
        opacity: dragging ? 0.55 : done ? 0.68 : 1,
        transform: dragging ? 'rotate(1.2deg)' : undefined,
        transition: 'box-shadow 0.18s ease, transform 0.18s ease, border-color 0.15s ease',
      }}
      onMouseEnter={(e) => { if (!dragging) { e.currentTarget.style.boxShadow = selected ? '0 0 0 2px var(--forest), 0 8px 20px rgba(19,32,26,0.14)' : '0 6px 18px rgba(19,32,26,0.10)'; e.currentTarget.style.transform = 'translateY(-1px)'; } }}
      onMouseLeave={(e) => { e.currentTarget.style.boxShadow = dragging ? '0 14px 30px rgba(19,32,26,0.22)' : selected ? '0 0 0 2px var(--forest), 0 6px 18px rgba(19,32,26,0.12)' : '0 1px 2px rgba(19,32,26,0.06)'; e.currentTarget.style.transform = dragging ? 'rotate(1.2deg)' : 'none'; }}
    >
      <div className="row" style={{ gap: 8, alignItems: 'flex-start', marginBottom: 4 }}>
        {!isCheck && <span style={{ marginTop: 1 }}><TaskCheck checked={!!selected} done={done} onToggle={onToggleSelect} labelText={title} /></span>}
        <div style={{ fontWeight: 550, textDecoration: done ? 'line-through' : undefined, color: done ? 'var(--muted)' : undefined, flex: 1, minWidth: 0 }}>{title}</div>
        {isCheck && <Avatar name="You" size="xs" />}
      </div>
      {isCheck ? (
        <div className="small muted" style={{ marginLeft: 28 }}>
          Checklist · {card.row.item.position}
          <div className="faint">{scheduleText(card.row.item.recurrence, card.row.item.weekdays)}{card.row.item.dueTime ? ` · due ${card.row.item.dueTime}` : ''}</div>
          {card.row.overdue && card.row.status === 'PENDING' && <div style={{ color: 'var(--danger)', fontWeight: 600 }}>Overdue</div>}
        </div>
      ) : (
        <div className="small muted" style={{ marginLeft: 28 }}>{card.task.project?.name ?? ''}</div>
      )}
      <div className="row between small" style={{ marginTop: 8, marginLeft: isCheck ? 0 : 28 }}>
        {isCheck ? <StatusBadge status={card.row.item.priority} /> : <StatusBadge status={card.task.priority} />}
        {!isCheck && (card.task.assignee?.fullName ? <span className="row" style={{ gap: 6 }} title={card.task.assignee.fullName}><Avatar name={card.task.assignee.fullName} size="xs" /><span className="muted truncate" style={{ maxWidth: 110 }}>{card.task.assignee.fullName}</span></span> : <span className="muted">Unassigned</span>)}
      </div>
      {!isCheck && (
        <div className="row wrap" style={{ marginTop: 6, marginLeft: 28, gap: 10 }}>
          {card.task.dueDate && <span className="small" style={{ color: overdue ? 'var(--danger)' : 'var(--muted)', fontWeight: overdue ? 700 : undefined }}>📅 {fmtDateTime(card.task.dueDate)}{overdue ? ' · overdue' : ''}</span>}
          {comments > 0 && <span className="small faint row" style={{ gap: 4 }}><MessageSquare size={12} /> {comments}</span>}
        </div>
      )}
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
          <span className="small faint">{comments} comment{comments === 1 ? '' : 's'}</span>
        )}
      </div>
    </div>
  );
}


/** Small icon chip used as a field's leading adornment. */
function FieldIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      style={{
        position: 'absolute',
        left: 12,
        top: '50%',
        transform: 'translateY(-50%)',
        display: 'inline-flex',
        color: 'var(--muted)',
        pointerEvents: 'none',
      }}
    >
      {children}
    </span>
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
  const [assignee, setAssignee] = useState('');
  const chosen = people.find((p) => p.id === assignee);
  return (
    <form id={id} className="stack" onSubmit={onSubmit} style={{ gap: 18 }}>
      {/* Title leads the form, like a document heading. */}
      <div className="stack" style={{ gap: 6 }}>
        <input
          className="input"
          name="title"
          required
          minLength={2}
          placeholder="What needs to be done?"
          autoFocus
          style={{ fontSize: 18, fontWeight: 600, padding: '12px 14px', height: 'auto', letterSpacing: '-0.01em' }}
        />
        <span className="field-hint">Give the task a short, clear name.</span>
      </div>

      <div className="grid-2" style={{ gap: 14 }}>
        <Field label="Project" required>
          <select className="input" name="projectId" required defaultValue={selected !== 'company' ? selected : ''}>
            <option value="" disabled>Choose a project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Assignee">
          <div style={{ position: 'relative' }}>
            {chosen ? (
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', zIndex: 1 }}>
                <Avatar name={chosen.fullName} size="xs" />
              </span>
            ) : (
              <FieldIcon><User size={16} /></FieldIcon>
            )}
            <select
              className="input"
              name="assigneeId"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              style={{ paddingLeft: chosen ? 40 : 36 }}
            >
              <option value="">Unassigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
          </div>
        </Field>
      </div>

      <Field label="Description">
        <textarea className="input" name="description" rows={3} placeholder="Add context, links or acceptance notes…" />
      </Field>

      <div style={{ height: 1, background: 'var(--border)', margin: '2px 0' }} />

      <div className="grid-2" style={{ gap: 14 }}>
        <Field label="Priority">
          <div style={{ position: 'relative' }}>
            <FieldIcon><Flag size={15} /></FieldIcon>
            <select className="input" name="priority" defaultValue="MEDIUM" style={{ paddingLeft: 36 }}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
            </select>
          </div>
        </Field>
        <Field label="Status">
          <div style={{ position: 'relative' }}>
            <FieldIcon><CircleDashed size={15} /></FieldIcon>
            <select className="input" name="status" defaultValue="NOT_STARTED" style={{ paddingLeft: 36 }}>
              {TASK_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          </div>
        </Field>
        <Field label="Due date" className="span-2">
          <div style={{ position: 'relative' }}>
            <FieldIcon><Calendar size={15} /></FieldIcon>
            <input className="input" type="date" name="dueDate" style={{ paddingLeft: 36 }} />
          </div>
        </Field>
        <Field label="Repeat" className="span-2">
          <select className="input" name="recurrence" defaultValue="NONE">
            <option value="NONE">Does not repeat</option>
            <option value="EVERY_WORKDAY">Every workday</option>
            <option value="EVERY_CALENDAR_DAY">Every day</option>
            <option value="WEEKLY">Every week</option>
          </select>
        </Field>
      </div>
    </form>
  );
}

const LIST_STATUS_ORDER = ['IN_PROGRESS', 'NOT_STARTED', 'BLOCKED', 'DONE', 'SKIPPED'] as const;

function ClickUpListView({
  tasks,
  scope,
  showClosed,
  selectedIds,
  onToggle,
  onToggleGroup,
  onOpen,
  onStatusChange,
  onAddTask,
}: {
  tasks: any[];
  scope: Scope;
  showClosed: boolean;
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onToggleGroup: (ids: string[]) => void;
  onOpen: (id: string) => void;
  onStatusChange: (task: any, nextStatus: string) => void;
  onAddTask: () => void;
}) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (status: string) => setCollapsed((prev) => ({ ...prev, [status]: !prev[status] }));

  return (
    <div className="stack" style={{ gap: 22 }}>
      {LIST_STATUS_ORDER.map((status) => {
        // Every status keeps its section. Closed statuses stay listed but only show rows when "Closed" is on.
        const all = tasks.filter((t) => t.status === status);
        const closed = status === 'DONE' || status === 'SKIPPED';
        const group = closed && !showClosed ? [] : all;
        const closedHidden = closed && !showClosed && all.length > 0;
        const isCollapsed = !!collapsed[status];

        return (
          <div key={status} style={{ background: '#fff' }}>
            <div className="row" style={{ gap: 8, padding: '6px 0 8px' }}>
              <TaskCheck
                checked={group.length > 0 && group.every((t) => selectedIds.has(t.id))}
                onToggle={() => onToggleGroup(group.map((t) => t.id))}
                labelText={`${label(status)} group`}
              />
              <button
                type="button"
                onClick={() => toggle(status)}
                className="row"
                style={{
                  gap: 8,
                  padding: '4px 10px 4px 4px',
                  background: 'transparent',
                  border: 0,
                  borderRadius: 8,
                  cursor: 'pointer',
                }}
              >
                {isCollapsed ? <ChevronRight size={15} className="muted" /> : <ChevronDown size={15} className="muted" />}
                <StatusBadge status={status} />
                <span
                  className="small"
                  style={{ minWidth: 20, textAlign: 'center', padding: '1px 7px', borderRadius: 999, background: 'var(--sunken)', border: '1px solid var(--border)', fontWeight: 600 }}
                >
                  {group.length}
                </span>
              </button>
            </div>

            {!isCollapsed && (
              <div style={{ overflowX: 'auto' }}>
                <table className="table" style={{ margin: 0, borderTop: '1px solid var(--border)' }}>
                  <thead>
                    <tr style={{ background: '#fff' }}>
                      <th style={{ width: 36 }} aria-label="Select" />
                      <th style={{ width: '42%', fontSize: 12, fontWeight: 500 }}>Name</th>
                      <th style={{ fontSize: 12, fontWeight: 500 }}>Assignee</th>
                      <th style={{ fontSize: 12, fontWeight: 500 }}>Due date</th>
                      <th style={{ fontSize: 12, fontWeight: 500 }}>Priority</th>
                      <th style={{ fontSize: 12, fontWeight: 500 }}>Status</th>
                      <th style={{ textAlign: 'right', fontSize: 12, fontWeight: 500 }}>Comments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '14px 12px', color: 'var(--text-3)', fontSize: 12.5 }}>
                          {closedHidden
                            ? `${all.length} closed task${all.length === 1 ? '' : 's'} hidden · turn on “Closed” to show`
                            : `No tasks in ${label(status)}`}
                        </td>
                      </tr>
                    )}
                    {group.map((t) => {
                      const isDone = t.status === 'DONE';
                      const isOverdue = !isDone && t.status !== 'SKIPPED' && t.dueDate && new Date(t.dueDate).getTime() < Date.now();
                      return (
                      <tr key={t.id} onClick={() => onOpen(t.id)} style={{ cursor: 'pointer', background: selectedIds.has(t.id) ? 'var(--sage)' : undefined }}>
                        <td>
                          <TaskCheck checked={selectedIds.has(t.id)} done={isDone} onToggle={() => onToggle(t.id)} labelText={t.title} />
                        </td>
                        <td>
                          <div className="row" style={{ gap: 10 }}>
                            <span
                              aria-hidden
                              style={{
                                width: 9,
                                height: 9,
                                borderRadius: '9999px',
                                border: status === 'NOT_STARTED' ? '1.5px dashed var(--muted)' : 'none',
                                background:
                                  status === 'DONE'
                                    ? 'var(--success)'
                                    : status === 'BLOCKED'
                                      ? 'var(--danger)'
                                      : status === 'IN_PROGRESS'
                                        ? 'var(--brand)'
                                        : 'transparent',
                                flexShrink: 0,
                              }}
                            />
                            <div className="row" style={{ gap: 8, minWidth: 0 }}>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); onOpen(t.id); }}
                                style={{ fontWeight: 500, background: 'none', border: 0, cursor: 'pointer', color: 'var(--brand)', padding: 0, textAlign: 'left', textDecoration: isDone ? 'line-through' : undefined }}
                              >
                                {t.title}
                              </button>
                              {t.project?.name && <span className="caption">{t.project.name}</span>}
                            </div>
                          </div>
                        </td>
                        <td>
                          {t.assignee?.fullName ? (
                            <span className="row" style={{ gap: 8 }}>
                              <Avatar name={t.assignee.fullName} size="xs" />
                              <span className="small">{t.assignee.fullName}</span>
                            </span>
                          ) : (
                            <span className="faint small">—</span>
                          )}
                        </td>
                        <td className="small" style={{ color: isOverdue ? 'var(--danger)' : 'var(--muted)', fontWeight: isOverdue ? 700 : undefined }}>{t.dueDate ? fmtDateTime(t.dueDate) : '—'}{isOverdue ? ' · overdue' : ''}</td>
                        <td>
                          <span className="row" style={{ gap: 6 }}>
                            <Flag size={13} className="muted" />
                            <StatusBadge status={t.priority} />
                          </span>
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <select
                            className="input"
                            value={t.status}
                            aria-label={`Change status for ${t.title}`}
                            onChange={(e) => onStatusChange(t, e.target.value)}
                            style={{ width: 'auto', height: 28, padding: '2px 8px', fontSize: 12, borderRadius: 6 }}
                          >
                            {LIST_STATUS_ORDER.map((s) => (
                              <option key={s} value={s}>{label(s)}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className="row" style={{ justifyContent: 'flex-end', gap: 4, color: 'var(--muted)' }}>
                            <MessageSquare size={13} />
                            <span className="small">{t._count?.comments ?? t.comments?.length ?? 0}</span>
                          </span>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div style={{ padding: '6px 4px', borderBottom: '1px solid var(--border)' }}>
                  <Button size="sm" variant="ghost" icon={<Plus size={14} />} onClick={onAddTask}>
                    Add Task
                  </Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Animated empty-state illustration: floating cards, a pulsing check and drifting dots. */
function TaskEmptyArt() {
  const float = (delay: number): React.CSSProperties => ({
    animation: 'taskFloat 4.5s ease-in-out infinite',
    animationDelay: `${delay}s`,
    transformOrigin: 'center',
  });
  const draw = (delay: number): React.CSSProperties => ({
    strokeDasharray: 120,
    strokeDashoffset: 120,
    animation: 'taskDraw 2.4s ease-in-out infinite alternate',
    animationDelay: `${delay}s`,
  });
  return (
    <svg width={184} height={132} viewBox="0 0 184 132" fill="none" role="img" aria-label="No tasks">
      <style>{`
        @keyframes taskFloat { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-7px) } }
        @keyframes taskDraw { 0% { stroke-dashoffset: 120 } 100% { stroke-dashoffset: 0 } }
        @keyframes taskPulse { 0%,100% { transform: scale(1); opacity: .5 } 50% { transform: scale(1.5); opacity: 0 } }
        @keyframes taskDot { 0%,100% { opacity: .15; transform: translateY(0) } 50% { opacity: .6; transform: translateY(-4px) } }
      `}</style>

      {/* soft ground shadow */}
      <ellipse cx="92" cy="118" rx="46" ry="6" fill="var(--forest)" opacity="0.08" />

      {/* back card */}
      <g style={float(0.4)}>
        <rect x="96" y="30" width="58" height="40" rx="10" fill="#fff" stroke="var(--border)" strokeWidth="1.5" />
        <rect x="106" y="41" width="30" height="5" rx="2.5" fill="var(--sage)" />
        <rect x="106" y="52" width="20" height="5" rx="2.5" fill="var(--sand)" />
        <circle cx="143" cy="57" r="5" fill="var(--gold-soft)" />
      </g>

      {/* front card */}
      <g style={float(0)}>
        <rect x="30" y="38" width="76" height="54" rx="12" fill="#fff" stroke="var(--border)" strokeWidth="1.5" />
        <rect x="42" y="50" width="44" height="6" rx="3" fill="var(--sage)" />
        <rect x="42" y="62" width="30" height="6" rx="3" fill="var(--sand)" />
        <rect x="42" y="74" width="38" height="6" rx="3" fill="var(--sand)" />
        <circle cx="94" cy="53" r="4" fill="var(--gold-soft)" />
      </g>

      {/* check badge with pulsing ring */}
      <g transform="translate(78 60)">
        <circle r="18" fill="var(--forest)" opacity="0.10" style={{ animation: 'taskPulse 2.4s ease-in-out infinite', transformOrigin: 'center' }} />
        <circle r="14" fill="var(--forest)" />
        <path d="M-6 0 L-1.5 5 L6.5 -5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" style={draw(0)} />
      </g>

      {/* drifting dots */}
      <circle cx="18" cy="50" r="3" fill="var(--moss)" style={{ animation: 'taskDot 3s ease-in-out infinite' }} />
      <circle cx="166" cy="92" r="3" fill="var(--gold)" style={{ animation: 'taskDot 3s ease-in-out infinite', animationDelay: '1s' }} />
      <circle cx="150" cy="20" r="2.5" fill="var(--sage)" style={{ animation: 'taskDot 3s ease-in-out infinite', animationDelay: '0.5s' }} />
    </svg>
  );
}
