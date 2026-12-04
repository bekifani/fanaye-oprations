import { ForbiddenException, Injectable } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { dateOnly, dayKey, round1, todayKey, addDays } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from '../attendance/attendance.service';
import { KpisService } from '../kpis/kpis.service';
import { MONTHLY_FACTOR } from '../customers/customers.service';

type Row = Record<string, any>;

/** CSV-escapes one value. */
function esc(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = v instanceof Date ? v.toISOString() : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function toCsv(rows: Row[], headers: string[]): string {
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n');
}


@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private settings: SettingsService,
    private attendance: AttendanceService,
    private kpis: KpisService,
  ) {}

  /** CSV exports. Excel and PDF are not implemented yet. */
  async exportCsv(user: AuthUser, type: string, from?: string, to?: string, projectId?: string) {
    const range = (field: string) => ({
      ...(from ? { [field]: { gte: dateOnly(from) } } : {}),
      ...(to ? { [field]: { lte: dateOnly(to) } } : {}),
    });
    const projectWhere = projectId ? { projectId } : {};
    let csv = '';
    let filename = '';

    if (type === 'kpi') {
      if (!this.access.can(user, 'reports.export')) throw new ForbiddenException('KPI exports are for managers');
      const subs = await this.prisma.kpiSubmission.findMany({
        where: { ...range('periodStart'), kpi: projectWhere },
        orderBy: { periodStart: 'asc' },
        include: {
          kpi: { select: { name: true, target: true, unit: true, period: true, project: { select: { name: true } } } },
          employee: { select: { employeeCode: true, fullName: true } },
          reviewedBy: { select: { fullName: true } },
        },
      });
      const rows = subs.map((s) => ({
        employee_code: s.employee.employeeCode,
        employee: s.employee.fullName,
        project: s.kpi.project.name,
        kpi: s.kpi.name,
        period: s.kpi.period,
        period_start: dayKey(s.periodStart),
        target: s.kpi.target,
        unit: s.kpi.unit,
        submitted_value: s.value,
        approved_value: s.approvedValue,
        status: s.status,
        reviewed_by: s.reviewedBy?.fullName ?? null,
        submitted_at: s.submittedAt,
      }));
      csv = toCsv(rows, Object.keys(rows[0] ?? { employee_code: '', employee: '', project: '', kpi: '', period: '', period_start: '', target: '', unit: '', submitted_value: '', approved_value: '', status: '', reviewed_by: '', submitted_at: '' }));
      filename = 'kpi-submissions';
    } else if (type === 'attendance') {
      if (!this.access.can(user, 'reports.export')) throw new ForbiddenException('Attendance exports are for managers');
      const s = await this.settings.get();
      const recs = await this.prisma.attendanceRecord.findMany({
        where: range('date'),
        orderBy: [{ date: 'asc' }],
        include: { employee: { select: { employeeCode: true, fullName: true } } },
      });
      const rows = recs.map((r) => {
        const m = this.attendanceMetrics(r, s);
        return {
          employee_code: r.employee.employeeCode,
          employee: r.employee.fullName,
          date: dayKey(r.date),
          clock_in: r.clockIn,
          clock_out: r.clockOut,
          break_minutes: r.breakMinutes,
          status: r.status,
          worked_hours: round1(m.workedMinutes / 60),
          overtime_hours: round1(m.overtimeMinutes / 60),
        };
      });
      csv = toCsv(rows, ['employee_code', 'employee', 'date', 'clock_in', 'clock_out', 'break_minutes', 'status', 'worked_hours', 'overtime_hours']);
      filename = 'attendance';
    } else if (type === 'checklist') {
      if (!this.access.can(user, 'reports.export')) throw new ForbiddenException('Checklist exports are for managers');
      const comps = await this.prisma.checklistCompletion.findMany({
        where: { ...range('date'), checklistItem: projectWhere },
        orderBy: { date: 'asc' },
        include: {
          employee: { select: { employeeCode: true, fullName: true } },
          checklistItem: { select: { title: true, position: true, projectId: true, project: { select: { name: true } } } },
        },
      });
      const rows = comps.map((c) => ({
        employee_code: c.employee.employeeCode,
        employee: c.employee.fullName,
        project: c.checklistItem.project.name,
        position: c.checklistItem.position,
        item: c.checklistItem.title,
        date: dayKey(c.date),
        status: c.status,
        completed_at: c.completedAt,
        missed_reason: c.missedReason,
      }));
      csv = toCsv(rows, ['employee_code', 'employee', 'project', 'position', 'item', 'date', 'status', 'completed_at', 'missed_reason']);
      filename = 'checklists';
    } else if (type === 'tasks') {
      const tasks = await this.prisma.task.findMany({
        where: projectWhere,
        orderBy: { createdAt: 'asc' },
        include: { project: { select: { name: true } }, assignee: { select: { fullName: true } } },
      });
      const rows = tasks.map((t) => ({
        project: t.project.name,
        title: t.title,
        priority: t.priority,
        status: t.status,
        assignee: t.assignee?.fullName ?? null,
        due_date: t.dueDate,
        completed_at: t.completedAt,
      }));
      csv = toCsv(rows, ['project', 'title', 'priority', 'status', 'assignee', 'due_date', 'completed_at']);
      filename = 'tasks';
    } else if (type === 'subscriptions') {
      if (!this.access.can(user, 'reports.export')) {
        throw new ForbiddenException('Subscription exports are for managers');
      }
      const subs = await this.prisma.subscription.findMany({
        where: projectWhere,
        orderBy: { renewalDate: 'asc' },
        include: { customer: { select: { name: true } }, project: { select: { name: true } } },
      });
      const rows = subs.map((s) => ({
        project: s.project.name,
        customer: s.customer.name,
        plan: s.plan,
        billing: s.billingFrequency,
        amount: (s.amountCents / 100).toFixed(2),
        currency: s.currency,
        monthly_equivalent: ((s.amountCents / 100) * (MONTHLY_FACTOR[s.billingFrequency] ?? 0)).toFixed(2),
        start_date: dayKey(s.startDate),
        renewal_date: s.renewalDate ? dayKey(s.renewalDate) : null,
        status: s.status,
        payment_status: s.paymentStatus,
      }));
      csv = toCsv(rows, ['project', 'customer', 'plan', 'billing', 'amount', 'currency', 'monthly_equivalent', 'start_date', 'renewal_date', 'status', 'payment_status']);
      filename = 'subscriptions';
    } else {
      throw new ForbiddenException('Unknown export type. Use kpi, attendance, checklist, tasks or subscriptions.');
    }

    return { filename: `${filename}-${todayKey(0)}.csv`, csv };
  }

  private attendanceMetrics(r: any, s: any) {
    // Reuse the same calculation as the attendance module
    const minutes = r.clockIn && r.clockOut ? Math.max(0, Math.round((+r.clockOut - +r.clockIn) / 60000) - r.breakMinutes) : 0;
    return { workedMinutes: minutes, overtimeMinutes: Math.max(0, minutes - s.expectedHoursPerDay * 60) };
  }

  /** Employee ranking for a period: KPI performance, attendance, checklist compliance, missed items. */
  async ranking(user: AuthUser, from?: string, to?: string, projectId?: string) {
    if (!this.access.can(user, 'reports.export')) throw new ForbiddenException('Rankings are for managers');
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const end = to || today;
    const start = from || addDays(end, -6);
    const employees = await this.prisma.employee.findMany({
      where: { status: { in: ['ACTIVE', 'ON_LEAVE'] }, ...(projectId ? { assignments: { some: { projectId, active: true } } } : {}) },
      select: { id: true, fullName: true, employeeCode: true, jobTitle: true },
    });
    const attendanceRows = await this.attendance.summary(user, start, end);
    const attendanceById = new Map(attendanceRows.map((r) => [r.employee.id, r]));
    const comps = await this.prisma.checklistCompletion.findMany({
      where: { date: { gte: dateOnly(start), lte: dateOnly(end) }, ...(projectId ? { checklistItem: { projectId } } : {}) },
      select: { employeeId: true, status: true },
    });

    const rows: any[] = [];
    for (const e of employees) {
      const perf = await this.kpis.performance(e.id, end, projectId);
      const mine = comps.filter((c) => c.employeeId === e.id);
      const completed = mine.filter((c) => c.status === 'COMPLETED').length;
      const missed = mine.filter((c) => c.status === 'MISSED').length;
      const att = attendanceById.get(e.id);
      rows.push({
        employee: e,
        kpiPerformance: perf.weighted,
        checklistCompletionPct: mine.length ? Math.round((completed / mine.length) * 100) : null,
        missedResponsibilities: missed,
        attendancePct: att?.attendancePct ?? null,
        workedHours: att?.workedHours ?? 0,
        lateArrivals: att?.lateArrivals ?? 0,
      });
    }
    rows.sort((a, b) => (b.kpiPerformance ?? -1) - (a.kpiPerformance ?? -1));
    return { from: start, to: end, rows: rows.map((r, i) => ({ rank: i + 1, ...r })) };
  }

  /** Project-specific report: tasks, KPI approvals, checklist compliance, customers and recurring revenue. */
  async projectReport(user: AuthUser, projectId: string, from?: string, to?: string) {
    await this.access.assertView(user, projectId);
    const range = (field: string) => ({
      ...(from ? { [field]: { gte: dateOnly(from) } } : {}),
      ...(to ? { [field]: { lte: dateOnly(to) } } : {}),
    });
    const [project, tasksDone, tasksOpen, kpiApproved, kpiRejected, compStatus, customersByStatus, subs] = await Promise.all([
      this.prisma.project.findUnique({ where: { id: projectId }, select: { name: true, status: true } }),
      this.prisma.task.count({ where: { projectId, status: 'DONE', ...(from || to ? { completedAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to + 'T23:59:59Z') } : {}) } } : {}) } }),
      this.prisma.task.count({ where: { projectId, status: { notIn: ['DONE', 'SKIPPED'] } } }),
      this.prisma.kpiSubmission.count({ where: { kpi: { projectId }, status: 'APPROVED', ...range('periodStart') } }),
      this.prisma.kpiSubmission.count({ where: { kpi: { projectId }, status: 'REJECTED', ...range('periodStart') } }),
      this.prisma.checklistCompletion.groupBy({
        by: ['status'],
        where: { checklistItem: { projectId }, ...range('date') },
        _count: { _all: true },
      }),
      this.prisma.customer.groupBy({ by: ['status'], where: { projectId }, _count: { _all: true } }),
      this.prisma.subscription.findMany({ where: { projectId, status: 'ACTIVE' }, select: { amountCents: true, billingFrequency: true } }),
    ]);
    if (!project) throw new ForbiddenException('Project not found');
    const total = compStatus.reduce((s, g) => s + g._count._all, 0);
    const completed = compStatus.find((g) => g.status === 'COMPLETED')?._count._all ?? 0;
    const mrr = subs.reduce((sum, s) => sum + s.amountCents * (MONTHLY_FACTOR[s.billingFrequency] ?? 0), 0);
    return {
      project,
      period: { from: from ?? null, to: to ?? null },
      tasks: { completed: tasksDone, open: tasksOpen },
      kpi: { approved: kpiApproved, rejected: kpiRejected },
      checklist: {
        completionPct: total ? Math.round((completed / total) * 100) : null,
        byStatus: Object.fromEntries(compStatus.map((g) => [g.status, g._count._all])),
      },
      customers: Object.fromEntries(customersByStatus.map((g) => [g.status, g._count._all])),
      revenue: {
        activeSubscriptions: subs.length,
        monthlyRecurringRevenue: round1(mrr / 100),
        currency: 'USD',
      },
    };
  }
}
