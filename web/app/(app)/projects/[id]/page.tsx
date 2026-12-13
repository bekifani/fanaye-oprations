'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { ADMIN_ROLES, DIRECTORY_ROLES, useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData, clean, formValues } from '@/lib/useData';
import { fmtDateTime, label } from '@/lib/format';
import { WeekdayPicker, scheduleText } from '@/components/WeekdayPicker';
import { Alert, Badge, Button, Card, EmptyState, Field, Loading, Modal, PageHeader, StatusBadge, Table, Tabs, UserCell, errMsg, useToast } from '@/components/ui';

type Tab = 'overview' | 'team' | 'checklist' | 'kpis' | 'settings';
const KPI_PERIODS = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY'];
const MEASUREMENTS = ['COUNT', 'PERCENTAGE', 'CURRENCY', 'DURATION', 'BOOLEAN', 'RATING', 'CUSTOM'];
const RECURRENCES = ['EVERY_WORKDAY', 'EVERY_CALENDAR_DAY', 'SELECTED_WEEKDAYS', 'WEEKLY', 'MONTHLY'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
/** Sentinel for "type a new position" in the checklist form. */
const OTHER_POSITION = '__other__';
/** Label for KPIs that apply to the whole project (no position). */
const WHOLE = 'Whole project';

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { can } = usePermissions();
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('overview');
  const [modal, setModal] = useState<null | 'member' | 'item' | 'kpi'>(null);
  const [busy, setBusy] = useState(false);
  const [posFilter, setPosFilter] = useState('all');
  // Checklist form state
  const [itemPosition, setItemPosition] = useState('');
  const [otherPosition, setOtherPosition] = useState('');
  const [recurrence, setRecurrence] = useState('EVERY_WORKDAY');
  const [days, setDays] = useState<number[]>([]);

  const project = useData<any>(`/projects/${id}`);
  const overview = useData<any>(`/projects/${id}/overview`);
  const team = useData<any[]>(`/projects/${id}/team`);
  const items = useData<any[]>(tab === 'checklist' ? `/checklists/items?projectId=${id}` : null);
  const kpis = useData<any[]>(tab === 'kpis' ? `/kpis/definitions?projectId=${id}` : null);
  const people = useData<any[]>(user && can('page.employees') ? '/employees' : null);

  if (!user) return null;
  const p = project.data;
  const canManage = can('projects.manage_all') || p?.projectManagerId === user.id;

  // Job positions come from the team assignments; checklist items and KPIs are grouped by them.
  const teamPositions: string[] = Array.from(new Set((team.data ?? []).map((a: any) => a.position as string))).sort();
  const allPositions: string[] = Array.from(
    new Set([...teamPositions, ...(items.data ?? []).map((i: any) => i.position), ...(kpis.data ?? []).map((k: any) => k.position || WHOLE)]),
  ).sort();
  const visibleItems = (items.data ?? []).filter((i: any) => i.active !== false && (posFilter === 'all' || i.position === posFilter));
  const visibleKpis = (kpis.data ?? []).filter((k: any) => posFilter === 'all' || (k.position || WHOLE) === posFilter);

  function openItem() {
    setItemPosition('');
    setOtherPosition('');
    setRecurrence('EVERY_WORKDAY');
    setDays([]);
    setModal('item');
  }

  async function run(fn: () => Promise<unknown>, done: string, after?: () => void) {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      setModal(null);
      after?.();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  function submitItem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = clean(formValues(e));
    const position = itemPosition === OTHER_POSITION ? otherPosition.trim() : itemPosition;
    const needsDays = recurrence === 'SELECTED_WEEKDAYS' || recurrence === 'WEEKLY';
    if (!position) return toast.error('Choose a job position');
    if (needsDays && days.length === 0) return toast.error('Pick the weekday(s) this item applies to');
    const weekdays = needsDays
      ? recurrence === 'WEEKLY'
        ? String(days[0])
        : days.join(',')
      : recurrence === 'MONTHLY'
        ? String(v.monthDay ?? '')
        : undefined;
    run(
      () =>
        api('/checklists/items', {
          method: 'POST',
          body: {
            projectId: id,
            position,
            title: v.title,
            instructions: v.instructions,
            dueTime: v.dueTime,
            priority: v.priority,
            recurrence,
            weekdays,
            requiresEvidence: v.requiresEvidence === 'on',
          },
        }),
      'Checklist item added',
      items.reload,
    );
  }

  if (project.error) return <Alert>{project.error}</Alert>;
  if (!p) return <Loading rows={5} />;

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={`${label(p.category)} · ${label(p.status)}`}
        actions={<StatusBadge status={p.status} />}
      />
      <div style={{ marginBottom: 16 }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'overview', label: 'Overview' },
            { value: 'team', label: 'Team', count: team.data?.length },
            { value: 'checklist', label: 'Checklist' },
            { value: 'kpis', label: 'KPIs' },
            ...(canManage ? [{ value: 'settings' as Tab, label: 'Settings' }] : []),
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) minmax(260px,1fr)', gap: 16, alignItems: 'start' }}>
          <Card title="About">
            <p style={{ whiteSpace: 'pre-wrap' }}>{p.description || <span className="faint">No description yet.</span>}</p>
            {p.objectives && (
              <>
                <h4 style={{ margin: '16px 0 6px' }}>Objectives</h4>
                <p style={{ whiteSpace: 'pre-wrap' }}>{p.objectives}</p>
              </>
            )}
          </Card>
          <Card title="Key dates">
            <dl className="stack small" style={{ gap: 10 }}>
              <div className="row between"><dt className="muted">Start</dt><dd>{p.startDate ? fmtDateTime(p.startDate) : '—'}</dd></div>
              <div className="row between"><dt className="muted">Expected launch</dt><dd>{p.expectedLaunchDate ? fmtDateTime(p.expectedLaunchDate) : '—'}</dd></div>
            </dl>
          </Card>
          <Card title="Recent activity" flush className="" >
            <Table
              rowKey={(a: any) => a.id}
              rows={overview.data?.activity ?? []}
              empty={<EmptyState title="No activity yet" />}
              columns={[
                { key: 'when', header: 'When', render: (a: any) => fmtDateTime(a.createdAt) },
                { key: 'summary', header: 'Event', render: (a: any) => a.summary },
              ]}
            />
          </Card>
        </div>
      )}

      {tab === 'team' && (
        <Card
          title="Assignments"
          flush
          actions={canManage ? <Button size="sm" onClick={() => setModal('member')}>Add member</Button> : undefined}
        >
          <Table
            rowKey={(a: any) => a.id}
            rows={team.data ?? []}
            empty={<EmptyState title="No team members" body="Add people and their positions in this project." />}
            columns={[
              { key: 'name', header: 'Member', render: (a: any) => <UserCell name={a.employee?.fullName} /> },
              { key: 'position', header: 'Position', render: (a: any) => a.position },
              { key: 'resp', header: 'Responsibilities', render: (a: any) => <span className="small muted">{a.responsibilities ?? '—'}</span> },
              {
                key: 'active',
                header: 'Status',
                render: (a: any) => (a.active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>),
              },
              {
                key: 'act',
                header: '',
                align: 'right',
                render: (a: any) =>
                  canManage ? (
                    <Button size="sm" variant="ghost" onClick={() => run(() => api(`/projects/assignments/${a.id}`, { method: 'PATCH', body: { active: !a.active } }), 'Assignment updated', team.reload)}>
                      {a.active ? 'Deactivate' : 'Reactivate'}
                    </Button>
                  ) : null,
              },
            ]}
          />
        </Card>
      )}

      {tab === 'checklist' && (
        <>
          <PositionBar
            positions={allPositions}
            value={posFilter}
            onChange={setPosFilter}
            action={canManage ? <Button size="sm" onClick={openItem}>Add checklist item</Button> : undefined}
          />
          {visibleItems.length === 0 && (
            <Card>
              <EmptyState title="No checklist items" body="Items define the daily routine for this project's team, grouped by job position." />
            </Card>
          )}
          {groupBy(visibleItems, (i: any) => i.position).map(([pos, rows]) => (
            <Card key={pos} title={`${pos} · ${rows.length} item${rows.length === 1 ? '' : 's'}`} flush>
              <Table
                rowKey={(i: any) => i.id}
                rows={rows}
                empty={null}
                columns={[
                  { key: 'title', header: 'Item', render: (i: any) => <span style={{ fontWeight: 550 }}>{i.title}</span> },
                  { key: 'rec', header: 'Schedule', render: (i: any) => scheduleText(i.recurrence, i.weekdays) },
                  { key: 'time', header: 'Due', render: (i: any) => i.dueTime ?? '—' },
                  { key: 'prio', header: 'Priority', render: (i: any) => <StatusBadge status={i.priority} /> },
                  { key: 'ev', header: 'Evidence', render: (i: any) => (i.requiresEvidence ? 'Required' : '—') },
                  {
                    key: 'act',
                    header: '',
                    align: 'right',
                    render: (i: any) =>
                      canManage ? (
                        <Button size="sm" variant="ghost" onClick={() => run(() => api(`/checklists/items/${i.id}`, { method: 'DELETE' }), 'Item deactivated', items.reload)}>
                          Deactivate
                        </Button>
                      ) : null,
                  },
                ]}
              />
            </Card>
          ))}
        </>
      )}

      {tab === 'kpis' && (
        <>
          <PositionBar
            positions={allPositions}
            value={posFilter}
            onChange={setPosFilter}
            action={canManage ? <Button size="sm" onClick={() => setModal('kpi')}>Add KPI</Button> : undefined}
          />
          {visibleKpis.length === 0 && (
            <Card>
              <EmptyState title="No KPIs yet" body="Define measurable targets. Each KPI belongs to a job position, or to the whole project." />
            </Card>
          )}
          {groupBy(visibleKpis, (k: any) => k.position || WHOLE).map(([pos, rows]) => (
            <Card key={pos} title={`${pos} · ${rows.length} KPI${rows.length === 1 ? '' : 's'}`} flush>
              <Table
                rowKey={(k: any) => k.id}
                rows={rows}
                empty={null}
                columns={[
                  { key: 'name', header: 'KPI', render: (k: any) => <span style={{ fontWeight: 550 }}>{k.name}</span> },
                  { key: 'period', header: 'Period', render: (k: any) => label(k.period) },
                  { key: 'target', header: 'Target', render: (k: any) => `${k.target}${k.unit ? ` ${k.unit}` : ''}` },
                  { key: 'agg', header: 'Aggregation', render: (k: any) => label(k.aggregation) },
                  { key: 'weight', header: 'Weight', align: 'right', render: (k: any) => k.weight },
                  { key: 'assignee', header: 'Person', render: (k: any) => k.assignee?.fullName ? <UserCell name={k.assignee.fullName} size="xs" /> : <span className="faint">Everyone in the position</span> },
                ]}
              />
            </Card>
          ))}
        </>
      )}

      {tab === 'settings' && canManage && <ProjectSettings project={p} onSaved={project.reload} people={people.data ?? []} />}

      <Modal
        open={modal === 'member'}
        title="Add team member"
        onClose={() => setModal(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" form="member-form" loading={busy}>Add</Button>
          </>
        }
      >
        <form
          id="member-form"
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const v = clean(formValues(e));
            run(() => api(`/projects/${id}/assignments`, { method: 'POST', body: v }), 'Member added', team.reload);
          }}
        >
          <Field label="Employee" required>
            <select className="input" name="employeeId" required defaultValue="">
              <option value="" disabled>Choose a person</option>
              {(people.data ?? []).map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
            </select>
          </Field>
          <Field label="Position" required>
            <input className="input" name="position" required minLength={2} placeholder="e.g. Sales lead" />
          </Field>
          <Field label="Responsibilities">
            <textarea className="input" name="responsibilities" rows={3} />
          </Field>
        </form>
      </Modal>

      <Modal
        open={modal === 'item'}
        title="New checklist item"
        onClose={() => setModal(null)}
        width={680}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" form="item-form" loading={busy}>Add item</Button>
          </>
        }
      >
        <form id="item-form" className="stack" onSubmit={submitItem}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Job position" required>
              <select className="input" value={itemPosition} onChange={(e) => setItemPosition(e.target.value)} required>
                <option value="" disabled>Choose a position</option>
                {teamPositions.map((p) => <option key={p} value={p}>{p}</option>)}
                <option value={OTHER_POSITION}>+ Other position…</option>
              </select>
            </Field>
            <Field label="Title" required><input className="input" name="title" required minLength={2} /></Field>
          </div>
          {itemPosition === OTHER_POSITION && (
            <Field label="New position name" required>
              <input className="input" value={otherPosition} onChange={(e) => setOtherPosition(e.target.value)} required minLength={2} placeholder="e.g. Field technician" />
            </Field>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <Field label="Recurrence">
              <select className="input" value={recurrence} onChange={(e) => { setRecurrence(e.target.value); setDays(e.target.value === 'WEEKLY' ? [6] : []); }}>
                {RECURRENCES.map((r) => <option key={r} value={r}>{label(r)}</option>)}
              </select>
            </Field>
            <Field label="Due time"><input className="input" name="dueTime" placeholder="HH:MM" /></Field>
            <Field label="Priority">
              <select className="input" name="priority" defaultValue="MEDIUM">
                {PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
              </select>
            </Field>
          </div>
          {(recurrence === 'SELECTED_WEEKDAYS' || recurrence === 'WEEKLY') && (
            <Field
              label={recurrence === 'WEEKLY' ? 'Day of the week' : 'Days of the week'}
              hint={recurrence === 'WEEKLY' ? 'Saturday is the company weekly work day' : 'Click every day this item applies to'}
            >
              <WeekdayPicker value={days} onChange={setDays} single={recurrence === 'WEEKLY'} />
            </Field>
          )}
          {recurrence === 'MONTHLY' && (
            <Field label="Day of the month" required hint="1 to 31">
              <input className="input" name="monthDay" type="number" min={1} max={31} required style={{ maxWidth: 160 }} />
            </Field>
          )}
          <Field label="Instructions"><textarea className="input" name="instructions" rows={2} /></Field>
          <label className="row small"><input type="checkbox" name="requiresEvidence" /> Evidence required to complete</label>
        </form>
      </Modal>

      <Modal
        open={modal === 'kpi'}
        title="New KPI"
        onClose={() => setModal(null)}
        width={680}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModal(null)}>Cancel</Button>
            <Button type="submit" form="kpi-form" loading={busy}>Create KPI</Button>
          </>
        }
      >
        <form
          id="kpi-form"
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const v = clean(formValues(e));
            run(
              () =>
                api('/kpis/definitions', {
                  method: 'POST',
                  body: {
                    ...v,
                    projectId: id,
                    target: Number(v.target),
                    weight: v.weight ? Number(v.weight) : undefined,
                    requiresEvidence: v.requiresEvidence === 'on',
                    requiresApproval: v.requiresApproval !== 'off',
                  },
                }),
              'KPI created',
              kpis.reload,
            );
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Name" required><input className="input" name="name" required minLength={2} /></Field>
            <Field label="Job position" hint="The position this KPI measures">
              <select className="input" name="position" defaultValue="">
                <option value="">{WHOLE}</option>
                {teamPositions.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <Field label="Target" required><input className="input" name="target" type="number" step="any" required /></Field>
            <Field label="Unit"><input className="input" name="unit" placeholder="calls, %, ETB" /></Field>
            <Field label="Measurement">
              <select className="input" name="measurementType" defaultValue="COUNT">
                {MEASUREMENTS.map((m) => <option key={m} value={m}>{label(m)}</option>)}
              </select>
            </Field>
            <Field label="Period">
              <select className="input" name="period" defaultValue="WEEKLY">
                {KPI_PERIODS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
              </select>
            </Field>
            <Field label="Aggregation">
              <select className="input" name="aggregation" defaultValue="SUM">
                <option value="SUM">Sum</option>
                <option value="AVERAGE">Average</option>
                <option value="LATEST">Latest</option>
              </select>
            </Field>
            <Field label="Weight"><input className="input" name="weight" type="number" step="any" min="0.01" defaultValue="1" /></Field>
          </div>
          <div className="row wrap small">
            <label className="row"><input type="checkbox" name="requiresEvidence" /> Evidence required</label>
            <label className="row"><input type="checkbox" name="requiresApproval" defaultChecked /> Manager approval required</label>
          </div>
        </form>
      </Modal>
    </>
  );
}

/** Group rows by a key, keeping the order keys first appear in (rows are already sorted by position). */
function groupBy<T>(rows: T[], key: (r: T) => string): Array<[string, T[]]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.entries()].sort(([a], [b]) => (a === WHOLE ? 1 : b === WHOLE ? -1 : a.localeCompare(b)));
}

/** Job-position filter shown above checklist and KPI lists. */
function PositionBar({
  positions,
  value,
  onChange,
  action,
}: {
  positions: string[];
  value: string;
  onChange: (v: string) => void;
  action?: React.ReactNode;
}) {
  return (
    <div className="row between wrap" style={{ marginBottom: 14, gap: 12 }}>
      <label className="row small" style={{ gap: 10 }}>
        <span className="muted">Job position</span>
        <select className="input" style={{ width: 'auto', minWidth: 240 }} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Filter by job position">
          <option value="all">All positions</option>
          {positions.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </label>
      {action}
    </div>
  );
}

function ProjectSettings({ project, onSaved, people }: { project: any; onSaved: () => void; people: any[] }) {
  const { user } = useAuth();
  const { can } = usePermissions();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/projects/${project.id}`, { method: 'PATCH', body: clean(formValues(e)) });
      toast.success('Project saved');
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${project.name}"? Projects with KPI history cannot be deleted.`)) return;
    try {
      await api(`/projects/${project.id}`, { method: 'DELETE' });
      toast.success('Project deleted');
      router.replace('/projects');
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <Card title="Project details">
        <form className="stack" onSubmit={save}>
          <Field label="Name" required><input className="input" name="name" defaultValue={project.name} required minLength={2} /></Field>
          <Field label="Description"><textarea className="input" name="description" rows={3} defaultValue={project.description ?? ''} /></Field>
          <Field label="Objectives"><textarea className="input" name="objectives" rows={3} defaultValue={project.objectives ?? ''} /></Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Status">
              <select className="input" name="status" defaultValue={project.status}>
                {['PLANNING', 'ACTIVE', 'ON_HOLD', 'AT_RISK', 'COMPLETED', 'ARCHIVED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
            <Field label="Color"><input className="input" name="color" defaultValue={project.color} /></Field>
            {(['projectManagerId', 'operationalManagerId', 'marketingManagerId'] as const).map((key) => (
              <Field key={key} label={key === 'projectManagerId' ? 'Project manager' : key === 'operationalManagerId' ? 'Operations manager' : 'Marketing manager'}>
                <select className="input" name={key} defaultValue={project[key] ?? ''}>
                  <option value="">None</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                </select>
              </Field>
            ))}
          </div>
          <div><Button type="submit" loading={busy}>Save changes</Button></div>
        </form>
      </Card>
      {can('projects.delete') && (
        <Card title="Danger zone">
          <p className="small muted" style={{ marginBottom: 12 }}>Deleting removes the project and its records. Projects with KPI history are protected; archive them instead.</p>
          <Button variant="danger" onClick={remove}>Delete project</Button>
        </Card>
      )}
    </div>
  );
}
