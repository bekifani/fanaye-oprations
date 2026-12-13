'use client';

import { useEffect, useState } from 'react';
import { Activity, Calendar, ChevronDown, Flag, MessageSquare, Paperclip, Send, Trash2, User } from 'lucide-react';
import { api } from '@/lib/api';
import { usePermissions } from '@/lib/permissions';
import { useData } from '@/lib/useData';
import { fmtDateTime, label } from '@/lib/format';
import { Avatar, Badge, Button, Loading, Modal, StatusBadge, errMsg, useToast } from '@/components/ui';
import { CoverPicker } from '@/components/cover-upload';
import { EvidenceSection } from '@/components/evidence';

const STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'SKIPPED'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

/**
 * Full task detail in a modal: editable title/description, status, priority,
 * assignee, due date, subtasks, discussion and evidence — no page navigation.
 */
export function TaskDetailModal({
  taskId,
  people,
  onClose,
  onNavigate,
  onChanged,
}: {
  taskId: string | null;
  people: any[];
  onClose: () => void;
  onNavigate: (id: string) => void;
  onChanged: () => void;
}) {
  const { can } = usePermissions();
  const toast = useToast();
  const task = useData<any>(taskId ? `/tasks/${taskId}` : null);
  const t = task.data;
  const isManager = can('projects.manage_all');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('NOT_STARTED');
  const [priority, setPriority] = useState('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [coverColor, setCoverColor] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [comment, setComment] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Sync editable fields whenever a (different) task loads.
  useEffect(() => {
    if (!t) return;
    setTitle(t.title ?? '');
    setDescription(t.description ?? '');
    setStatus(t.status ?? 'NOT_STARTED');
    setPriority(t.priority ?? 'MEDIUM');
    setAssigneeId(t.assigneeId ?? '');
    setDueDate(t.dueDate ? String(t.dueDate).slice(0, 10) : '');
    setCoverColor(t.coverColor ?? '');
    setCoverUrl(t.coverUrl ?? '');
    setDirty(false);
    setComment('');
    setSubTitle('');
  }, [t?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function patch(body: Record<string, any>, okMsg?: string) {
    if (!taskId) return;
    try {
      await api(`/tasks/${taskId}`, { method: 'PATCH', body });
      if (okMsg) toast.success(okMsg);
      task.reload();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function saveText() {
    if (title.trim().length < 2) return toast.error('Title needs at least 2 characters');
    await patch({ title: title.trim(), description: description.trim() || '' }, 'Saved');
    setDirty(false);
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim() || !taskId) return;
    setBusy(true);
    try {
      await api(`/tasks/${taskId}/comments`, { method: 'POST', body: { body: comment.trim() } });
      setComment('');
      task.reload();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function addSubtask(e: React.FormEvent) {
    e.preventDefault();
    if (!subTitle.trim() || !t) return;
    try {
      await api('/tasks', { method: 'POST', body: { projectId: t.projectId, title: subTitle.trim(), parentId: t.id } });
      setSubTitle('');
      toast.success('Subtask added');
      task.reload();
      onChanged();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function remove() {
    if (!taskId || !window.confirm('Delete this task? This cannot be undone.')) return;
    try {
      await api(`/tasks/${taskId}`, { method: 'DELETE' });
      toast.success('Task deleted');
      onClose();
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  const assigneeOptions = t?.assignee && !people.some((p) => p.id === t.assignee.id)
    ? [{ id: t.assignee.id, fullName: t.assignee.fullName }, ...people]
    : people;

  const doneSubs = (t?.subtasks ?? []).filter((s: any) => s.status === 'DONE').length;

  return (
    <Modal open={!!taskId} title={t?.title ?? 'Task'} width={1020} onClose={onClose}>
      {!t ? (
        task.error ? <p className="small" style={{ color: 'var(--danger)' }}>{task.error}</p> : <Loading rows={5} />
      ) : (
        <div className="stack" style={{ gap: 18 }}>
          {(coverUrl || coverColor) && (
            <div
              aria-hidden
              style={{
                height: 140,
                margin: '-4px -4px 0',
                borderRadius: 12,
                backgroundColor: coverColor || 'var(--sunken)',
                backgroundImage: coverUrl ? `url("${String(coverUrl).replace(/"/g, '%22')}")` : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            />
          )}

          {/* header: title + status pill (ClickUp style) */}
          <div className="row wrap" style={{ gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
            <input
              className="input"
              value={title}
              aria-label="Task title"
              onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
              style={{ fontSize: 22, fontWeight: 700, height: 'auto', padding: '6px 10px', border: '1px solid transparent', background: 'transparent', flex: 1, minWidth: 220, letterSpacing: '-0.01em' }}
              onFocus={(e) => (e.currentTarget.style.borderColor = 'var(--border)')}
              onBlur={(e) => (e.currentTarget.style.borderColor = 'transparent')}
            />
            <span style={{ position: 'relative' }}>
              <select
                value={status}
                aria-label="Task status"
                onChange={(e) => { setStatus(e.target.value); patch({ status: e.target.value }); }}
                style={{
                  appearance: 'none', WebkitAppearance: 'none', padding: '7px 30px 7px 12px', borderRadius: 999, cursor: 'pointer',
                  border: 0, fontWeight: 700, fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.02em',
                  color: status === 'DONE' ? '#fff' : status === 'BLOCKED' ? '#fff' : status === 'IN_PROGRESS' ? '#fff' : 'var(--ink)',
                  background: status === 'DONE' ? 'var(--success)' : status === 'BLOCKED' ? 'var(--danger)' : status === 'IN_PROGRESS' ? 'var(--brand)' : status === 'SKIPPED' ? 'var(--sunken)' : 'var(--gold-soft)',
                }}
              >
                {STATUSES.map((s) => <option key={s} value={s} style={{ color: 'var(--ink)', background: '#fff', textTransform: 'none' }}>{label(s)}</option>)}
              </select>
              <ChevronDown size={14} aria-hidden style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: status === 'IN_PROGRESS' || status === 'DONE' || status === 'BLOCKED' ? '#fff' : 'var(--ink)' }} />
            </span>
          </div>

          {/* meta strip */}
          <div className="row wrap small muted" style={{ gap: 14 }}>
            <span className="row" style={{ gap: 6 }}><span style={{ width: 9, height: 9, borderRadius: 3, background: t.project?.color ?? 'var(--brand)', display: 'inline-block' }} />{t.project?.name ?? 'Project'}</span>
            <span>Created by {t.createdBy?.fullName ?? '—'} · {fmtDateTime(t.createdAt)}</span>
            {t.completedAt && <span style={{ color: 'var(--success)', fontWeight: 600 }}>Completed {fmtDateTime(t.completedAt)}</span>}
          </div>

          {/* compact property row */}
          <div className="row wrap" style={{ gap: 8 }}>
            <span className="row" style={{ gap: 6, padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border)', background: '#fff', fontSize: 12.5 }}>
              <User size={13} className="muted" />
              <select value={assigneeId} aria-label="Assignee" onChange={(e) => { setAssigneeId(e.target.value); patch({ assigneeId: e.target.value || '' }, 'Assignee updated'); }} style={{ border: 0, background: 'transparent', fontSize: 12.5, cursor: 'pointer', maxWidth: 160 }}>
                <option value="">Unassigned</option>
                {assigneeOptions.map((p: any) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
              </select>
            </span>
            <span className="row" style={{ gap: 6, padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border)', background: '#fff', fontSize: 12.5 }}>
              <Calendar size={13} className="muted" />
              <input type="date" value={dueDate} aria-label="Due date" onChange={(e) => { setDueDate(e.target.value); patch({ dueDate: e.target.value }); }} style={{ border: 0, background: 'transparent', fontSize: 12.5, cursor: 'pointer' }} />
            </span>
            <span className="row" style={{ gap: 6, padding: '5px 10px', borderRadius: 8, border: '1px solid var(--border)', background: '#fff', fontSize: 12.5 }}>
              <Flag size={13} className="muted" />
              <select value={priority} aria-label="Task priority" onChange={(e) => { setPriority(e.target.value); patch({ priority: e.target.value }); }} style={{ border: 0, background: 'transparent', fontSize: 12.5, cursor: 'pointer' }}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
              </select>
            </span>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', background: '#fff' }} className="stack">
            <strong style={{ fontSize: 13 }}>Cover banner</strong>
            <CoverPicker
              coverColor={coverColor}
              coverUrl={coverUrl}
              onColor={(c) => { setCoverColor(c); patch({ coverColor: c }); }}
              onUrl={(url) => { setCoverUrl(url); patch({ coverUrl: url }); }}
              onClear={() => { setCoverColor(''); setCoverUrl(''); patch({ coverColor: '', coverUrl: '' }); }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(250px, 1fr)', gap: 18, alignItems: 'start' }} className="task-detail-grid">
            <div className="stack" style={{ gap: 18 }}>
              {/* description (editable) */}
              <div className="stack" style={{ gap: 8 }}>
                <textarea
                  className="input"
                  rows={5}
                  value={description}
                  placeholder="Add a description…"
                  aria-label="Task description"
                  onChange={(e) => { setDescription(e.target.value); setDirty(true); }}
                />
                {dirty && (
                  <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
                    <Button size="sm" variant="ghost" onClick={() => { setTitle(t.title ?? ''); setDescription(t.description ?? ''); setDirty(false); }}>Reset</Button>
                    <Button size="sm" onClick={saveText}>Save changes</Button>
                  </div>
                )}
                {!dirty && !description.trim() && <span className="small faint">No description yet — type above and save.</span>}
              </div>

              {/* subtasks */}
              <section>
                <div className="row between" style={{ marginBottom: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>Subtasks</strong>
                  <span className="small faint">{doneSubs}/{(t.subtasks ?? []).length} done</span>
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  {(t.subtasks ?? []).length === 0 && <span className="small faint">No subtasks.</span>}
                  {(t.subtasks ?? []).map((s: any) => (
                    <div key={s.id} className="row between" style={{ padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 10, background: '#fff' }}>
                      <button type="button" className="small" onClick={() => onNavigate(s.id)} style={{ background: 'none', border: 0, cursor: 'pointer', fontWeight: 550, color: 'var(--brand)', textAlign: 'left', padding: 0 }}>
                        {s.title}
                      </button>
                      <span className="row" style={{ gap: 8 }}>
                        {s.assignee?.fullName && <span className="small faint">{s.assignee.fullName}</span>}
                        <StatusBadge status={s.status} />
                      </span>
                    </div>
                  ))}
                </div>
                <form className="row" style={{ gap: 8, marginTop: 8 }} onSubmit={addSubtask}>
                  <input className="input" value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="Add a subtask…" aria-label="New subtask title" style={{ height: 34 }} />
                  <Button type="submit" size="sm" variant="secondary" disabled={!subTitle.trim()}>Add</Button>
                </form>
              </section>

              {/* discussion */}
              <section>
                <strong style={{ fontSize: 13.5, display: 'block', marginBottom: 8 }}>Discussion ({(t.comments ?? []).length})</strong>
                <div className="stack" style={{ gap: 10 }}>
                  {(t.comments ?? []).length === 0 && <span className="small faint">No comments yet.</span>}
                  {(t.comments ?? []).map((c: any) => (
                    <div key={c.id} style={{ padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)', background: c.management ? 'var(--brand-soft)' : '#fff' }}>
                      <div className="row between small" style={{ marginBottom: 4 }}>
                        <span className="row" style={{ gap: 8 }}>
                          <Avatar name={c.author?.fullName ?? '?'} size="xs" />
                          <strong>{c.author?.fullName ?? 'Someone'}</strong>
                          <span className="faint">· {fmtDateTime(c.createdAt)}</span>
                        </span>
                        <Badge tone={c.management ? 'brand' : 'neutral'}>{c.management ? 'Management' : 'Team member'}</Badge>
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
                    </div>
                  ))}
                  <form className="stack" style={{ gap: 6 }} onSubmit={postComment}>
                    <textarea className="input" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={isManager ? 'Write a management comment…' : 'Write a comment for the team…'} aria-label="Comment" />
                    <div className="row between small">
                      <span className="faint row" style={{ gap: 5 }}><MessageSquare size={13} />{isManager ? 'Posted as management.' : 'Posted as a team member.'}</span>
                      <Button type="submit" size="sm" loading={busy} disabled={!comment.trim()} icon={<Send size={13} />}>Post</Button>
                    </div>
                  </form>
                </div>
              </section>
            </div>

            {/* side: activity + evidence */}
            <div className="stack" style={{ gap: 14 }}>
              <div style={{ border: '1px solid var(--border)', borderRadius: 14, padding: 14, background: '#fff' }} className="stack">
                <strong style={{ fontSize: 13.5 }} className="row" ><span className="row" style={{ gap: 6 }}><Activity size={15} /> Activity</span></strong>
                <ul className="stack" style={{ gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
                  <li className="small muted row" style={{ gap: 8 }}><Avatar name={t.createdBy?.fullName ?? '?'} size="xs" /><span><strong>{t.createdBy?.fullName ?? 'Someone'}</strong> created this task · {fmtDateTime(t.createdAt)}</span></li>
                  {(t.comments ?? []).slice(-4).map((c: any) => (
                    <li key={c.id} className="small muted row" style={{ gap: 8 }}>
                      <Avatar name={c.author?.fullName ?? '?'} size="xs" />
                      <span><strong>{c.author?.fullName ?? 'Someone'}</strong> commented · {fmtDateTime(c.createdAt)}</span>
                    </li>
                  ))}
                  {t.completedAt && <li className="small muted row" style={{ gap: 8 }}><span style={{ color: 'var(--success)', fontWeight: 600 }}>Completed · {fmtDateTime(t.completedAt)}</span></li>}
                </ul>
              </div>

              <div style={{ border: '1px solid var(--border)', borderRadius: 14, padding: 14, background: '#fff' }} className="stack">
                <strong style={{ fontSize: 13.5 }} className="row"><span className="row" style={{ gap: 6 }}><Paperclip size={15} /> Evidence</span></strong>
                <EvidenceSection kind="TASK" refId={t.id} items={t.evidence ?? []} onChanged={() => { task.reload(); onChanged(); }} />
              </div>

              <Button variant="danger" icon={<Trash2 size={15} />} onClick={remove}>Delete task</Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
