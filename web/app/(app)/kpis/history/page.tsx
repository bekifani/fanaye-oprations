'use client';

import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useProjects } from '@/lib/session';
import { useData } from '@/lib/useData';
import { isoDate, query, autoGrid } from '@/lib/query';
import { label } from '@/lib/format';
import { Alert, Badge, Button, Card, EmptyState, Loading, Metric, PageHeader, StatusBadge, Table, errMsg, useToast } from '@/components/ui';

type GroupBy = 'week' | 'day';
type Filters = { from: string; to: string; position: string; employeeId: string; kpiId: string; status: string };

const EMPTY: Filters = { from: '', to: '', position: '', employeeId: '', kpiId: '', status: '' };
const PAGE_SIZE = 50;

/** Monday of the week that contains the given YYYY-MM-DD day (UTC, so no timezone drift). */
function mondayOf(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}

function dayLabel(ymd: string): string {
  return new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function rangeFor(kind: 'week' | 'month' | 'all'): { from: string; to: string } {
  if (kind === 'all') return { from: '', to: '' };
  const today = isoDate();
  if (kind === 'month') {
    const [y, m] = today.split('-');
    const last = new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
    return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(last).padStart(2, '0')}` };
  }
  return { from: mondayOf(today), to: today };
}

export default function KpiHistoryPage() {
  const { selected, selectedProject } = useProjects();
  const toast = useToast();
  const projectId = selected !== 'company' ? selected : undefined;

  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [groupBy, setGroupBy] = useState<GroupBy>('week');
  const [rows, setRows] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const definitions = useData<any[]>(projectId ? `/kpis/definitions${query({ projectId })}` : null);
  const people = useData<any[]>('/employees');

  const positions = useMemo(() => {
    const set = new Set<string>();
    (definitions.data ?? []).forEach((d) => d.position && set.add(d.position));
    return [...set].sort();
  }, [definitions.data]);

  // Any filter change starts again from the first page.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api<any>(`/kpis/submission-history${query({ projectId, ...filters, page: 0 })}`)
      .then((r) => {
        if (!alive) return;
        setRows(r.items);
        setTotal(r.total);
        setPage(0);
      })
      .catch((e) => alive && setError(errMsg(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [projectId, filters]);

  async function loadMore() {
    const next = page + 1;
    setLoading(true);
    try {
      const r = await api<any>(`/kpis/submission-history${query({ projectId, ...filters, page: next })}`);
      setRows((prev) => [...prev, ...r.items]);
      setTotal(r.total);
      setPage(next);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  function set<K extends keyof Filters>(key: K, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  const groups = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const r of rows) {
      const day = String(r.periodStart).slice(0, 10);
      const key = groupBy === 'week' ? mondayOf(day) : day;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(r);
    }
    return [...map.entries()];
  }, [rows, groupBy]);

  const approvedCount = rows.filter((r) => r.status === 'APPROVED').length;
  const pendingCount = rows.filter((r) => ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status)).length;

  return (
    <>
      <PageHeader
        title="KPI history"
        subtitle={selectedProject ? `${selectedProject.name} · every KPI entry, grouped by ${groupBy === 'week' ? 'week' : 'day'}` : 'Every KPI entry you can see, grouped by week or day.'}
        actions={
          <div className="row" style={{ gap: 6 }}>
            <Button size="sm" variant={groupBy === 'week' ? 'primary' : 'secondary'} onClick={() => setGroupBy('week')}>By week</Button>
            <Button size="sm" variant={groupBy === 'day' ? 'primary' : 'secondary'} onClick={() => setGroupBy('day')}>By day</Button>
          </div>
        }
      />

      <div style={{ marginBottom: 16 }}>
      <Card title="Filters">
        <div className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
          <Button size="sm" variant="ghost" onClick={() => setFilters((f) => ({ ...f, ...rangeFor('week') }))}>This week</Button>
          <Button size="sm" variant="ghost" onClick={() => setFilters((f) => ({ ...f, ...rangeFor('month') }))}>This month</Button>
          <Button size="sm" variant="ghost" onClick={() => setFilters((f) => ({ ...f, ...rangeFor('all') }))}>Whole history</Button>
        </div>
        <div style={autoGrid(170)}>
          <label className="field">
            <span className="field-label">From</span>
            <input className="input" type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">To</span>
            <input className="input" type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Position</span>
            <select className="input" value={filters.position} onChange={(e) => set('position', e.target.value)} disabled={!projectId}>
              <option value="">All positions</option>
              {positions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Employee</span>
            <select className="input" value={filters.employeeId} onChange={(e) => set('employeeId', e.target.value)} disabled={people.error !== null && !people.data}>
              <option value="">All employees</option>
              {(people.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">KPI</span>
            <select className="input" value={filters.kpiId} onChange={(e) => set('kpiId', e.target.value)} disabled={!projectId}>
              <option value="">All KPIs</option>
              {(definitions.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Status</span>
            <select className="input" value={filters.status} onChange={(e) => set('status', e.target.value)}>
              <option value="">Any status</option>
              {['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'REVISION_REQUESTED'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          </label>
        </div>
      </Card>
      </div>

      <div style={{ ...autoGrid(180), marginBottom: 16 }}>
        <Metric label="Entries" value={total} sub={rows.length < total ? `Showing ${rows.length}` : 'Matching your filters'} />
        <Metric label="Approved (loaded)" value={approvedCount} />
        <Metric label="Awaiting review (loaded)" value={pendingCount} />
      </div>

      {error && <Alert>{error}</Alert>}
      {loading && rows.length === 0 ? (
        <Loading rows={5} />
      ) : groups.length === 0 ? (
        <Card><EmptyState title="No entries" body="Nothing matches these filters. Try Whole history or clear the employee or position." /></Card>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {groups.map(([key, list]) => {
            const approved = list.filter((r) => r.status === 'APPROVED').length;
            const pending = list.filter((r) => ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status)).length;
            const title = groupBy === 'week' ? `Week of ${dayLabel(key)}` : dayLabel(key);
            return (
              <Card
                key={key}
                title={title}
                actions={<span className="small muted">{list.length} entries · {approved} approved · {pending} awaiting review</span>}
                flush
              >
                <Table
                  rowKey={(r: any) => r.id}
                  rows={list}
                  empty={<EmptyState title="No entries" />}
                  columns={[
                    { key: 'date', header: 'Date', render: (r: any) => dayLabel(String(r.periodStart).slice(0, 10)) },
                    {
                      key: 'emp',
                      header: 'Employee',
                      render: (r: any) => (
                        <div>
                          <div style={{ fontWeight: 550 }}>{r.employee?.fullName ?? '—'}</div>
                          <div className="caption">{r.employee?.jobTitle ?? ''}</div>
                        </div>
                      ),
                    },
                    { key: 'pos', header: 'Position', render: (r: any) => r.kpi?.position ?? '—' },
                    {
                      key: 'kpi',
                      header: 'KPI',
                      render: (r: any) => (
                        <div>
                          <div>{r.kpi?.name ?? '—'}</div>
                          <div className="caption">target {r.kpi?.target}{r.kpi?.unit ? ` ${r.kpi.unit}` : ''} · {label(r.kpi?.period ?? '')}</div>
                        </div>
                      ),
                    },
                    { key: 'value', header: 'Reported', align: 'right', render: (r: any) => r.value },
                    { key: 'approved', header: 'Approved', align: 'right', render: (r: any) => r.approvedValue ?? '—' },
                    { key: 'status', header: 'Status', render: (r: any) => <StatusBadge status={r.status} /> },
                    { key: 'ev', header: 'Evidence', align: 'right', render: (r: any) => (r.evidence?.length ? <Badge tone="info">{r.evidence.length}</Badge> : '—') },
                    { key: 'rev', header: 'Reviewed by', render: (r: any) => r.reviewedBy?.fullName ?? '—' },
                  ]}
                />
              </Card>
            );
          })}
        </div>
      )}

      {rows.length < total && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <Button variant="secondary" loading={loading} onClick={loadMore}>
            Load more ({total - rows.length} left)
          </Button>
        </div>
      )}
    </>
  );
}
