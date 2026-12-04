'use client';

import { useMemo, useState } from 'react';
import { Check, Minus, X } from 'lucide-react';
import { isoDate, query } from '@/lib/query';
import { useData } from '@/lib/useData';
import { label } from '@/lib/format';
import { api } from '@/lib/api';
import { Alert, Button, EmptyState, Loading, Modal, errMsg, useToast } from './ui';

type View = 'daily' | 'weekly';
type Project = { id: string; name: string };

function shiftDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function mondayOf(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  return shiftDays(ymd, -((d.getUTCDay() + 6) % 7));
}

function dayHead(ymd: string): { top: string; bottom: string } {
  const d = new Date(`${ymd}T00:00:00Z`);
  return {
    top: d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
    bottom: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  };
}

function weekHead(ymd: string): { top: string; bottom: string } {
  const end = shiftDays(ymd, 6);
  const fmt = (k: string) => new Date(`${k}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return { top: 'Week', bottom: `${fmt(ymd)} – ${fmt(end)}` };
}

/** Preset ranges: daily views default to a month, weekly views to the last 12 weeks. */
function presetRange(kind: 'week' | 'month' | 'quarter' | 'weeks12'): { from: string; to: string } {
  const today = isoDate();
  if (kind === 'week') return { from: mondayOf(today), to: today };
  if (kind === 'month') return { from: `${today.slice(0, 8)}01`, to: today };
  if (kind === 'quarter') return { from: shiftDays(today, -91), to: today };
  return { from: shiftDays(mondayOf(today), -77), to: today };
}

const BOX = 22;

function Box({ kind, title }: { kind: 'done' | 'missed' | 'open' | 'na' | 'partial'; title: string }) {
  const base: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: BOX,
    height: BOX,
    borderRadius: 6,
    border: '1.5px solid',
    boxSizing: 'border-box',
  };
  const styles: Record<string, React.CSSProperties> = {
    done: { ...base, background: 'var(--forest)', borderColor: 'var(--forest)', color: 'var(--paper)' },
    partial: { ...base, background: 'var(--sage)', borderColor: 'var(--forest)', color: 'var(--forest)' },
    missed: { ...base, background: 'rgba(192, 57, 43, 0.12)', borderColor: '#c0392b', color: '#c0392b' },
    open: { ...base, background: 'var(--surface-solid)', borderColor: 'var(--line)', color: 'var(--muted)' },
    na: { ...base, background: 'transparent', borderColor: 'transparent', color: 'var(--faint)' },
  };
  const icon = kind === 'done' ? <Check size={14} /> : kind === 'missed' ? <X size={14} /> : kind === 'na' ? <Minus size={14} /> : null;
  return (
    <span role="img" aria-label={title} title={title} style={styles[kind]}>
      {icon}
    </span>
  );
}

export function ChecklistMatrix({ employeeId, projects, canEdit = false }: { employeeId: string; projects: Project[]; canEdit?: boolean }) {
  const toast = useToast();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [view, setView] = useState<View>('daily');
  const [range, setRange] = useState(() => presetRange('month'));
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [weekDialog, setWeekDialog] = useState<{ itemId: string; weekKey: string } | null>(null);

  const activeProject = projects.find((p) => p.id === projectId) ?? projects[0];
  const matrix = useData<any>(
    activeProject ? `/checklists/matrix${query({ projectId: activeProject.id, employeeId, from: range.from, to: range.to, view })}` : null,
  );
  const m = matrix.data;

  /** Ticks or unticks one day's item. Unticking leaves it open, so it can be ticked again. */
  async function toggle(itemId: string, date: string, wasDone: boolean) {
    const key = `${itemId}|${date}`;
    setBusyKey(key);
    try {
      await api('/checklists/completions', {
        method: 'POST',
        body: { checklistItemId: itemId, date, status: wasDone ? 'PENDING' : 'COMPLETED', employeeId },
      });
      matrix.reload();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyKey(null);
    }
  }

  function switchView(next: View) {
    setView(next);
    setRange(presetRange(next === 'weekly' ? 'weeks12' : 'month'));
  }

  const today = m?.today ?? isoDate();
  const columns: string[] = m?.columns ?? [];
  const rows: any[] = m?.rows ?? [];

  // The day list for the weekly popup is read from the live matrix, so ticks show up straight away.
  const weekDialogRow = weekDialog ? rows.find((r) => r.item.id === weekDialog.itemId) : null;
  const weekDialogDays: any[] = weekDialogRow?.cells?.[weekDialog!.weekKey]?.days ?? [];
  const weekDialogLabel = weekDialog
    ? `week of ${new Date(`${weekDialog.weekKey}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`
    : '';

  const footer = useMemo(() => {
    let done = 0;
    let total = 0;
    rows.forEach((r) => {
      done += r.done;
      total += r.total;
    });
    return { done, total, rate: total ? Math.round((done / total) * 100) : null };
  }, [rows]);

  if (projects.length === 0) return <EmptyState title="Not on any project" body="Assign this person to a project to see their checklist." />;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row wrap" style={{ gap: 8, justifyContent: 'space-between' }}>
        <div className="row wrap" style={{ gap: 8 }}>
          {projects.length > 1 && (
            <select className="input" style={{ width: 'auto' }} value={activeProject?.id} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <div className="row" style={{ gap: 4 }}>
            <Button size="sm" variant={view === 'daily' ? 'primary' : 'secondary'} onClick={() => switchView('daily')}>Daily</Button>
            <Button size="sm" variant={view === 'weekly' ? 'primary' : 'secondary'} onClick={() => switchView('weekly')}>Weekly</Button>
          </div>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {view === 'daily' ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => setRange(presetRange('week'))}>This week</Button>
              <Button size="sm" variant="ghost" onClick={() => setRange(presetRange('month'))}>This month</Button>
              <Button size="sm" variant="ghost" onClick={() => setRange(presetRange('quarter'))}>Last 3 months</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => setRange(presetRange('month'))}>Last 4 weeks</Button>
              <Button size="sm" variant="ghost" onClick={() => setRange(presetRange('weeks12'))}>Last 12 weeks</Button>
            </>
          )}
        </div>
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <label className="row small muted" style={{ gap: 6 }}>
          From
          <input className="input" type="date" style={{ width: 'auto' }} value={range.from} onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))} />
        </label>
        <label className="row small muted" style={{ gap: 6 }}>
          To
          <input className="input" type="date" style={{ width: 'auto' }} value={range.to} onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))} />
        </label>
        {m && (
          <span className="small muted" style={{ marginLeft: 'auto' }}>
            {footer.done}/{footer.total} done{footer.rate !== null ? ` · ${footer.rate}%` : ''}
          </span>
        )}
      </div>

      {matrix.error && <Alert>{matrix.error}</Alert>}
      {matrix.loading && !m ? (
        <Loading rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState title="No checklist items in this range" body="Items appear here for the positions this person holds on the project." />
      ) : (
        <div className="table-wrap" style={{ maxHeight: 560, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
          <table className="table" style={{ borderCollapse: 'separate', borderSpacing: 0, minWidth: 260 + columns.length * (view === 'daily' ? 64 : 110) }}>
            <thead>
              <tr>
                <th style={{ position: 'sticky', left: 0, top: 0, zIndex: 3, background: 'var(--surface-solid)', minWidth: 260, textAlign: 'left' }}>Checklist task</th>
                {columns.map((c) => {
                  const h = view === 'daily' ? dayHead(c) : weekHead(c);
                  const isToday = view === 'daily' && c === today;
                  return (
                    <th
                      key={c}
                      style={{
                        position: 'sticky',
                        top: 0,
                        zIndex: 2,
                        background: isToday ? 'var(--sage)' : 'var(--surface-solid)',
                        textAlign: 'center',
                        minWidth: view === 'daily' ? 64 : 110,
                        padding: '8px 6px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <div className="caption" style={{ fontWeight: 600 }}>{h.top}</div>
                      <div className="small" style={{ fontWeight: 500 }}>{h.bottom}</div>
                    </th>
                  );
                })}
                <th style={{ position: 'sticky', top: 0, zIndex: 2, background: 'var(--surface-solid)', textAlign: 'right', minWidth: 90 }}>Done</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.item.id}>
                  <td style={{ position: 'sticky', left: 0, zIndex: 1, background: 'var(--surface-solid)', minWidth: 260 }}>
                    <div style={{ fontWeight: 550 }}>{r.item.title}</div>
                    <div className="caption">
                      {r.item.position} · {label(r.item.recurrence)}{r.item.dueTime ? ` · due ${r.item.dueTime}` : ''}
                    </div>
                  </td>
                  {columns.map((c) => {
                    const cell = r.cells[c];
                    const isToday = view === 'daily' && c === today;
                    let node: React.ReactNode = <span className="faint">·</span>;
                    if (cell) {
                      if (cell.total - cell.na === 0) node = <Box kind="na" title="Not applicable" />;
                      else if (cell.done === cell.total - cell.na) node = <Box kind="done" title="Done" />;
                      else if (view === 'weekly' && cell.done > 0) node = (
                        <span className="row" style={{ gap: 4, justifyContent: 'center' }}>
                          <Box kind="partial" title={`${cell.done} of ${cell.total - cell.na} done`} />
                          <span className="caption">{cell.done}/{cell.total - cell.na}</span>
                        </span>
                      );
                      else if (cell.missed > 0 && cell.open === 0) node = <Box kind="missed" title={`${cell.missed} missed`} />;
                      else node = <Box kind="open" title={c < today ? 'Not recorded' : 'Open'} />;
                    }
                    const occurrences = cell ? cell.total - cell.na : 0;
                    const isDone = occurrences > 0 && cell.done === occurrences;
                    const editable = canEdit && occurrences > 0 && (view === 'weekly' || c <= today);
                    const busy = busyKey === `${r.item.id}|${c}`;
                    return (
                      <td key={c} style={{ textAlign: 'center', background: isToday ? 'rgba(95, 179, 184, 0.10)' : undefined, padding: '8px 6px' }}>
                        {editable ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => (view === 'weekly' ? setWeekDialog({ itemId: r.item.id, weekKey: c }) : toggle(r.item.id, c, isDone))}
                            aria-label={view === 'weekly' ? `Open days: ${r.item.title}` : isDone ? `Mark not done: ${r.item.title}` : `Mark done: ${r.item.title}`}
                            title={view === 'weekly' ? 'Click to tick individual days' : isDone ? 'Click to mark not done' : 'Click to mark done'}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.5 : 1 }}
                          >
                            {node}
                          </button>
                        ) : (
                          node
                        )}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <strong>{r.done}/{r.total}</strong>
                    {r.total > 0 && <div className="caption">{Math.round((r.done / r.total) * 100)}%</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!weekDialog}
        title={weekDialogRow ? `${weekDialogRow.item.title} · ${weekDialogLabel}` : 'Days'}
        onClose={() => setWeekDialog(null)}
        width={420}
        footer={<Button variant="secondary" onClick={() => setWeekDialog(null)}>Done</Button>}
      >
        {weekDialogDays.length === 0 ? (
          <span className="small faint">Nothing due this week.</span>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {weekDialogDays.map((d: any) => {
              const notApplicable = d.status === 'NOT_APPLICABLE';
              const done = d.status === 'COMPLETED';
              const future = d.date > today;
              const busy = busyKey === `${weekDialogRow?.item.id}|${d.date}`;
              const disabled = notApplicable || future || busy;
              return (
                <div key={d.date} className="row between" style={{ padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 10 }}>
                  <span>
                    <strong>{new Date(`${d.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })}</strong>
                    <span className="caption" style={{ marginLeft: 8 }}>{label(d.status)}</span>
                  </span>
                  <button
                    type="button"
                    disabled={disabled || !canEdit}
                    onClick={() => weekDialogRow && toggle(weekDialogRow.item.id, d.date, done)}
                    aria-label={done ? `Mark not done ${d.date}` : `Mark done ${d.date}`}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: disabled || !canEdit ? 'default' : 'pointer', opacity: future || notApplicable ? 0.4 : 1 }}
                  >
                    {notApplicable ? <Box kind="na" title="Not applicable" /> : done ? <Box kind="done" title="Done" /> : d.status === 'MISSED' ? <Box kind="missed" title="Missed" /> : <Box kind="open" title={future ? 'Not yet due' : 'Open'} />}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <div className="row wrap small muted" style={{ gap: 14 }}>
        <span className="row" style={{ gap: 6 }}><Box kind="done" title="Done" /> Done</span>
        <span className="row" style={{ gap: 6 }}><Box kind="partial" title="Partly done" /> Partly done (weekly)</span>
        <span className="row" style={{ gap: 6 }}><Box kind="missed" title="Missed" /> Missed</span>
        <span className="row" style={{ gap: 6 }}><Box kind="open" title="Open" /> Open or not recorded</span>
        <span className="row" style={{ gap: 6 }}><span className="faint">·</span> Not due</span>
        <span style={{ marginLeft: 'auto' }}>
          {canEdit ? 'Click a box to change it. Weekly boxes open the days of that week.' : 'Read only.'}
        </span>
      </div>
    </div>
  );
}
