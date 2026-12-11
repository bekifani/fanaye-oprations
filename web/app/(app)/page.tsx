'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/session';
import { usePermissions } from '@/lib/permissions';
import { useData } from '@/lib/useData';
import { fmtDateTime, fmtPct } from '@/lib/format';
import { autoGrid } from '@/lib/query';
import { money, monthLabel } from '@/lib/finance';
import { Alert, Avatar, Card, EmptyState, Loading, Metric, PageHeader, ProjectLogo, StatusBadge, Table } from '@/components/ui';
import { ProjectComparisonChart } from '@/components/charts';

export default function OverviewPage() {
  const { user } = useAuth();
  const { can, loading: permsLoading } = usePermissions();
  const router = useRouter();
  const isCompany = can('page.overview') && can('company.view');

  useEffect(() => {
    // Wait for the permission matrix before deciding; people without the overview go to their workspace.
    if (!permsLoading && user && !isCompany) router.replace('/workspace');
  }, [user, isCompany, permsLoading, router]);

  const overview = useData<any>(isCompany ? '/dashboard/overview' : null);
  const projects = useData<any[]>(isCompany ? '/dashboard/projects' : null);
  const attention = useData<any>(isCompany ? '/dashboard/attention' : null);

  if (!isCompany) return <Loading rows={3} />;
  const o = overview.data;
  const a = attention.data;

  return (
    <>
      <PageHeader title="Company overview" subtitle="Live figures from attendance, KPIs, tasks and approvals." />
      {overview.error && <Alert>{overview.error}</Alert>}
      {!o ? (
        <Loading rows={4} />
      ) : (
        <>
          <div style={autoGrid(190)}>
            <Metric label="Active employees" value={o.employees.active} sub={`${o.employees.total} total`} />
            <Metric label="Working now" value={o.employees.currentlyWorking} sub={`${o.employees.absentToday} absent today`} />
            <Metric label="On leave today" value={o.employees.onLeaveToday} />
            <Metric label="Overall KPI" value={fmtPct(o.performance.overallKpiAchievement)} sub="Weekly, approved reports only" />
            <Metric label="Attendance (week)" value={fmtPct(o.performance.averageAttendancePct)} sub={`${o.performance.workedHoursThisWeek} hours worked`} />
            <Metric label="Active projects" value={o.projects.active} sub={`${o.projects.atRisk} at risk`} />
          </div>

          <div style={{ ...autoGrid(190), marginTop: 16 }}>
            <Link href="/approvals" className="card-link"><Metric label="KPI reports awaiting review" value={o.approvals.pendingKpiSubmissions} /></Link>
            <Link href="/leave" className="card-link"><Metric label="Leave requests pending" value={o.approvals.pendingLeaveRequests} /></Link>
            <Link href="/customers?tab=renewals" className="card-link"><Metric label="Renewals in 30 days" value={o.subscriptions.expiringWithin30Days} /></Link>
            <Link href="/tasks" className="card-link"><Metric label="Overdue tasks" value={o.tasks.overdue} sub={`${o.tasks.completed} completed`} /></Link>
          </div>

          {o.financials && (
            <div style={{ marginTop: 16 }}>
              <Card
                title="Profitability"
                actions={<Link href="/finance" className="card-link small">Open finance</Link>}
                flush
              >
                <div style={{ padding: '0 16px 16px' }}>
                  <div style={autoGrid(170)}>
                    <Metric label="Revenue this month" value={money(o.financials.month.revenue.total)} sub={`${money(o.financials.month.revenue.subscription)} subscriptions`} />
                    <Metric label="Payroll this month" value={money(o.financials.month.payroll)} />
                    <Metric label="Other costs this month" value={money(o.financials.month.costs)} />
                    <Metric
                      label="Profit this month"
                      value={money(o.financials.month.profit)}
                      sub={o.financials.month.margin !== null ? `${o.financials.month.margin}% margin` : 'No revenue yet'}
                    />
                  </div>
                </div>
                <Table
                  rows={o.financials.trend}
                  rowKey={(r: any) => r.month}
                  empty="No months yet"
                  columns={[
                    { key: 'month', header: 'Month', render: (r: any) => monthLabel(r.month) },
                    { key: 'revenue', header: 'Revenue', align: 'right', render: (r: any) => money(r.revenue) },
                    { key: 'cost', header: 'Payroll + costs', align: 'right', render: (r: any) => money(r.payroll + r.costs) },
                    { key: 'profit', header: 'Profit', align: 'right', render: (r: any) => <strong>{money(r.profit)}</strong> },
                  ]}
                />
              </Card>
            </div>
          )}

          <div style={{ ...autoGrid(440, 16), marginTop: 16, alignItems: 'start' }}>
            <Card title="Project comparison" flush>
              <div style={{ padding: '8px 16px 16px' }}>
                {projects.loading && !projects.data ? (
                  <Loading rows={3} />
                ) : (
                  <ProjectComparisonChart
                    rows={(projects.data ?? []).map((r) => ({ name: r.project.name, kpi: r.kpiAchievement, checklist: r.checklistCompletion }))}
                  />
                )}
              </div>
            </Card>
            <Card title="Needs attention" flush>
              {!a ? (
                <Loading rows={4} />
              ) : (
                <div className="stack" style={{ padding: 16, gap: 14 }}>
                  <div>
                    <div className="small muted" style={{ marginBottom: 6 }}>Overdue tasks</div>
                    {a.overdueTasks.length === 0 && <div className="small faint">None — well done.</div>}
                    {a.overdueTasks.slice(0, 5).map((t: any) => (
                      <Link key={t.id} href={`/tasks?task=${t.id}`} className="row between small" style={{ padding: '4px 0' }}>
                        <span className="truncate">{t.title}</span>
                        <span className="row faint" style={{ gap: 6 }}>
                          {t.assignee?.fullName && <Avatar name={t.assignee.fullName} size="xs" />}
                          {t.assignee?.fullName ?? 'Unassigned'}
                        </span>
                      </Link>
                    ))}
                  </div>
                  <div>
                    <div className="small muted" style={{ marginBottom: 6 }}>Missed checklist items (last 7 days)</div>
                    {a.missedChecklists.length === 0 && <div className="small faint">No missed items.</div>}
                    {a.missedChecklists.slice(0, 5).map((m: any) => (
                      <div key={m.id} className="row between small" style={{ padding: '4px 0' }}>
                        <span className="truncate">{m.checklistItem.title}</span>
                        <span className="row faint" style={{ gap: 6 }}>
                          {m.employee?.fullName && <Avatar name={m.employee.fullName} size="xs" />}
                          {m.employee?.fullName}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="small muted" style={{ marginBottom: 6 }}>Subscriptions renewing within 30 days</div>
                    {a.expiringSubscriptions.length === 0 && <div className="small faint">Nothing due.</div>}
                    {a.expiringSubscriptions.slice(0, 5).map((s: any) => (
                      <Link key={s.id} href={`/customers/${s.customer.id}`} className="row between small" style={{ padding: '4px 0' }}>
                        <span className="truncate">{s.customer.name}</span>
                        <span className="faint">{fmtDateTime(s.renewalDate)}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>

          <div style={{ marginTop: 16 }}>
            <Card title="Project health" flush>
              {projects.loading && !projects.data ? (
                <Loading rows={3} />
              ) : (
                <Table
                  rowKey={(r: any) => r.project.id}
                  rows={projects.data ?? []}
                  onRowClick={(r: any) => router.push(`/projects/${r.project.id}`)}
                  empty={<EmptyState title="No projects yet" body="Create a project to start tracking its performance." />}
                  columns={[
                    {
                      key: 'name',
                      header: 'Project',
                      render: (r: any) => (
                        <span className="row">
                          <ProjectLogo name={r.project.name} color={r.project.color} />
                          <span style={{ fontWeight: 550 }}>{r.project.name}</span>
                        </span>
                      ),
                    },
                    { key: 'health', header: 'Health', render: (r: any) => <StatusBadge status={r.health} /> },
                    { key: 'team', header: 'Team', render: (r: any) => r.team },
                    { key: 'kpi', header: 'KPI', render: (r: any) => fmtPct(r.kpiAchievement) },
                    { key: 'checklist', header: 'Checklist', render: (r: any) => fmtPct(r.checklistCompletion) },
                    { key: 'overdue', header: 'Overdue tasks', align: 'right', render: (r: any) => r.overdueTasks },
                  ]}
                />
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
