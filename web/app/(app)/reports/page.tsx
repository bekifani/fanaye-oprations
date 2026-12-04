'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { openBlob } from '@/lib/api';
import { useProjects } from '@/lib/session';
import { useData } from '@/lib/useData';
import { isoDate, query, autoGrid } from '@/lib/query';
import { fmtPct, fmtMoney, label } from '@/lib/format';
import { RankingChart } from '@/components/charts';
import { Alert, Button, Card, EmptyState, Field, Loading, Metric, PageHeader, Table, Tabs, errMsg, useToast } from '@/components/ui';

type Tab = 'export' | 'ranking' | 'project';
const EXPORTS = [
  { value: 'kpi', label: 'KPI submissions' },
  { value: 'attendance', label: 'Attendance records' },
  { value: 'checklist', label: 'Checklist completions' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'subscriptions', label: 'Subscriptions' },
];

export default function ReportsPage() {
  const { selected, selectedProject } = useProjects();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('ranking');
  const [from, setFrom] = useState(isoDate(-6));
  const [to, setTo] = useState(isoDate());
  const [type, setType] = useState('kpi');
  const projectId = selected !== 'company' ? selected : undefined;

  const ranking = useData<any>(tab === 'ranking' ? `/reports/ranking${query({ from, to, projectId })}` : null);
  const project = useData<any>(tab === 'project' && projectId ? `/reports/project${query({ projectId, from, to })}` : null);

  async function download() {
    try {
      await openBlob(`/reports/export${query({ type, from, to, projectId })}`, `${type}-${from}-to-${to}.csv`);
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Rankings, project summaries and CSV exports for the selected period." />
      <div className="row wrap" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'ranking', label: 'Team ranking' },
            { value: 'project', label: 'Project report' },
            { value: 'export', label: 'Export CSV' },
          ]}
        />
        <div className="row wrap">
          <Field label="From"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </div>

      {tab === 'ranking' && (
        <>
          {ranking.error && <Alert>{ranking.error}</Alert>}
          {ranking.loading && !ranking.data ? (
            <Loading rows={5} />
          ) : (
            <>
              <Card title={`Weighted KPI performance, ${ranking.data?.from ?? from} to ${ranking.data?.to ?? to}`}>
                <RankingChart rows={(ranking.data?.rows ?? []).slice(0, 12).map((r: any) => ({ name: r.employee.fullName, value: r.kpiPerformance ?? 0 }))} />
                {(ranking.data?.rows ?? []).length === 0 && <EmptyState title="No ranking data for this period" />}
              </Card>
              <div style={{ marginTop: 16 }} className="card card-flush">
                <Table
                  rowKey={(r: any) => r.employee.id}
                  rows={ranking.data?.rows ?? []}
                  empty={<EmptyState title="No data" />}
                  columns={[
                    { key: 'rank', header: '#', render: (r: any) => r.rank },
                    { key: 'name', header: 'Employee', render: (r: any) => <div><div style={{ fontWeight: 550 }}>{r.employee.fullName}</div><div className="caption">{r.employee.jobTitle ?? r.employee.employeeCode}</div></div> },
                    { key: 'kpi', header: 'KPI', align: 'right', render: (r: any) => fmtPct(r.kpiPerformance) },
                    { key: 'check', header: 'Checklist', align: 'right', render: (r: any) => fmtPct(r.checklistCompletionPct) },
                    { key: 'att', header: 'Attendance', align: 'right', render: (r: any) => fmtPct(r.attendancePct) },
                    { key: 'hours', header: 'Hours', align: 'right', render: (r: any) => r.workedHours },
                    { key: 'late', header: 'Late', align: 'right', render: (r: any) => r.lateArrivals },
                    { key: 'missed', header: 'Missed', align: 'right', render: (r: any) => r.missedResponsibilities },
                  ]}
                />
              </div>
            </>
          )}
        </>
      )}

      {tab === 'project' && (
        <>
          {!projectId && <EmptyState title="Select a project" body="Choose a project in the top bar to see its report." />}
          {projectId && project.error && <Alert>{project.error}</Alert>}
          {projectId && project.loading && !project.data && <Loading rows={4} />}
          {projectId && project.data && (
            <>
              <div style={autoGrid(170)}>
                <Metric label="Tasks completed" value={project.data.tasks.completed} sub={`${project.data.tasks.open} open`} />
                <Metric label="KPI reports approved" value={project.data.kpi.approved} sub={`${project.data.kpi.rejected} rejected`} />
                <Metric label="Checklist completion" value={fmtPct(project.data.checklist.completionPct)} />
                <Metric label="Monthly recurring revenue" value={fmtMoney(project.data.revenue?.monthlyRecurringCents ?? project.data.revenue?.mrrCents ?? 0)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 16, alignItems: 'start' }}>
                <Card title="Checklist by status">
                  <Table
                    rowKey={([k]: [string, number]) => k}
                    rows={Object.entries(project.data.checklist.byStatus ?? {}) as Array<[string, number]>}
                    empty={<EmptyState title="No checklist activity" />}
                    columns={[
                      { key: 'k', header: 'Status', render: ([k]: [string, number]) => label(k) },
                      { key: 'v', header: 'Count', align: 'right', render: ([, v]: [string, number]) => v },
                    ]}
                  />
                </Card>
                <Card title="Customers by status">
                  <Table
                    rowKey={([k]: [string, number]) => k}
                    rows={Object.entries(project.data.customers ?? {}) as Array<[string, number]>}
                    empty={<EmptyState title="No customers yet" />}
                    columns={[
                      { key: 'k', header: 'Status', render: ([k]: [string, number]) => label(k) },
                      { key: 'v', header: 'Count', align: 'right', render: ([, v]: [string, number]) => v },
                    ]}
                  />
                </Card>
              </div>
              <p className="small faint" style={{ marginTop: 12 }}>{selectedProject?.name}</p>
            </>
          )}
        </>
      )}

      {tab === 'export' && (
        <Card title="Download a CSV file">
          <div className="stack" style={{ maxWidth: 460 }}>
            <Field label="Dataset">
              <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                {EXPORTS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
              </select>
            </Field>
            <p className="small muted">Uses the period and project selected above. Files are generated from live data.</p>
            <div><Button icon={<Download size={16} />} onClick={download}>Download CSV</Button></div>
          </div>
        </Card>
      )}
    </>
  );
}
