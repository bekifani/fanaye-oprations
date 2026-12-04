'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData } from '@/lib/useData';
import { fmtDateTime, label } from '@/lib/format';
import { EvidenceSection } from '@/components/evidence';
import { Alert, Badge, Button, Card, Loading, PageHeader, StatusBadge, errMsg, useToast } from '@/components/ui';

const STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'DONE', 'SKIPPED'];

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { can } = usePermissions();
  const router = useRouter();
  const toast = useToast();
  const task = useData<any>(`/tasks/${id}`);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const t = task.data;
  // Admins and operations managers post management comments (the server decides the tag).
  const isManager = can('projects.manage_all');

  async function setStatus(status: string) {
    try {
      await api(`/tasks/${id}`, { method: 'PATCH', body: { status } });
      toast.success(`Status set to ${label(status)}`);
      task.reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await api(`/tasks/${id}/comments`, { method: 'POST', body: { body: comment.trim() } });
      setComment('');
      task.reload();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this task? This cannot be undone.')) return;
    try {
      await api(`/tasks/${id}`, { method: 'DELETE' });
      toast.success('Task deleted');
      router.replace('/tasks');
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  if (task.error) return <Alert>{task.error}</Alert>;
  if (!t || !user) return <Loading rows={5} />;

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={`${t.project?.name ?? 'Project'}${t.dueDate ? ` · due ${fmtDateTime(t.dueDate)}` : ''}`}
        actions={
          <>
            <select className="input" style={{ width: 'auto' }} value={t.status} onChange={(e) => setStatus(e.target.value)} aria-label="Task status">
              {STATUSES.map((s) => (
                <option key={s} value={s}>{label(s)}</option>
              ))}
            </select>
            <Button variant="danger" icon={<Trash2 size={16} />} onClick={remove}>Delete</Button>
          </>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(260px, 1fr)', gap: 16, alignItems: 'start' }} className="task-detail-grid">
        <div className="stack" style={{ gap: 16 }}>
          <Card title="Description">
            <p style={{ whiteSpace: 'pre-wrap' }}>{t.description || <span className="faint">No description.</span>}</p>
          </Card>

          <Card title={`Subtasks (${t.subtasks?.length ?? 0})`}>
            {(t.subtasks ?? []).length === 0 ? (
              <span className="small faint">No subtasks.</span>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {t.subtasks.map((s: any) => (
                  <div key={s.id} className="row between">
                    <a href={`/tasks/${s.id}`}>{s.title}</a>
                    <StatusBadge status={s.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Discussion">
            <div className="stack" style={{ gap: 14 }}>
              {(t.comments ?? []).length === 0 && <span className="small faint">No comments yet.</span>}
              {(t.comments ?? []).map((c: any) => (
                <div
                  key={c.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: c.management ? 'var(--brand-soft)' : 'var(--surface-solid)',
                  }}
                >
                  <div className="row between small" style={{ marginBottom: 4 }}>
                    <span>
                      <strong>{c.author?.fullName ?? 'Someone'}</strong>{' '}
                      <span className="faint">· {fmtDateTime(c.createdAt)}</span>
                    </span>
                    <Badge tone={c.management ? 'brand' : 'neutral'}>{c.management ? 'Management' : 'Team member'}</Badge>
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
                </div>
              ))}
              <form className="stack" style={{ gap: 6 }} onSubmit={postComment}>
                <textarea
                  className="input"
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={isManager ? 'Write a management comment or reply' : 'Write a comment for the team'}
                  aria-label="Comment"
                />
                <div className="row between small">
                  <span className="faint">{isManager ? 'Posted as management, shown with a Management tag.' : 'Posted as a team member.'}</span>
                  <Button type="submit" loading={busy} disabled={!comment.trim()}>Post comment</Button>
                </div>
              </form>
            </div>
          </Card>
        </div>

        <div className="stack" style={{ gap: 16 }}>
          <Card title="Details">
            <dl className="stack small" style={{ gap: 10 }}>
              <div className="row between"><dt className="muted">Priority</dt><dd><StatusBadge status={t.priority} /></dd></div>
              <div className="row between"><dt className="muted">Assignee</dt><dd>{t.assignee?.fullName ?? 'Unassigned'}</dd></div>
              <div className="row between"><dt className="muted">Created by</dt><dd>{t.createdBy?.fullName ?? '—'}</dd></div>
              <div className="row between"><dt className="muted">Completed</dt><dd>{t.completedAt ? fmtDateTime(t.completedAt) : '—'}</dd></div>
            </dl>
          </Card>

          <Card title="Evidence">
            <div className="stack" style={{ gap: 10 }}>
              <EvidenceSection kind="TASK" refId={t.id} items={t.evidence ?? []} onChanged={task.reload} />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
