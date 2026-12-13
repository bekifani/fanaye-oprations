import { ForbiddenException, Injectable } from '@nestjs/common';
import { AccessService } from '../common/access.service';
import { ActivityService } from '../common/activity.service';
import { AuthUser } from '../common/decorators';
import { SettingsService } from '../common/settings.service';
import { addDays, dateOnly, round1, saturdayOfWeek, todayKey, weekdayName, WEEKLY_WORKDAY } from '../common/time';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService, recordMetrics } from '../attendance/attendance.service';
import { ChecklistsService } from '../checklists/checklists.service';
import { FinanceService } from '../finance/finance.service';
import { KpisService } from '../kpis/kpis.service';
import { periodWindow } from '../kpis/kpi-math';
import { PermissionsService } from '../permissions/permissions.service';


@Injectable()
export class DashboardService {
  constructor(
    private prisma: PrismaService,
    private access: AccessService,
    private settings: SettingsService,
    private attendance: AttendanceService,
    private checklists: ChecklistsService,
    private kpis: KpisService,
    private activity: ActivityService,
    private finance: FinanceService,
    private perms: PermissionsService,
  ) {}

  /** Company-wide executive overview. Computed from live data only. */
  async overview(user: AuthUser) {
    if (!this.access.hasCompanyView(user)) throw new ForbiddenException('The company overview is for managers only');
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const todayDate = dateOnly(today);
    const now = new Date();
    const week = periodWindow('WEEKLY', today);
    const in30 = addDays(today, 30);

    const [employees, activeEmployees, projects, leavesToday, tasksCompleted, tasksOverdue, pendingKpi, approvedThisWeek, pendingLeave, expiringSubs] =
      await Promise.all([
        this.prisma.employee.findMany({ select: { id: true, status: true } }),
        this.prisma.employee.findMany({ where: { status: { in: ['ACTIVE', 'ON_LEAVE'] } }, select: { id: true } }),
        this.prisma.project.findMany({ select: { id: true, status: true } }),
        this.prisma.leaveRequest.findMany({
          where: { status: 'APPROVED', startDate: { lte: todayDate }, endDate: { gte: todayDate } },
          select: { employeeId: true },
        }),
        this.prisma.task.count({ where: { status: 'DONE' } }),
        this.prisma.task.count({ where: { status: { notIn: ['DONE', 'SKIPPED'] }, dueDate: { lt: now } } }),
        this.prisma.kpiSubmission.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
        this.prisma.kpiSubmission.count({
          where: { status: 'APPROVED', periodStart: dateOnly(week.start) },
        }),
        this.prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
        this.prisma.subscription.count({
          where: { status: 'ACTIVE', renewalDate: { gte: todayDate, lte: dateOnly(in30) } },
        }),
      ]);

    const activeIds = activeEmployees.map((e) => e.id);
    const todayRecords = await this.prisma.attendanceRecord.findMany({
      where: { employeeId: { in: activeIds }, date: todayDate },
    });
    const working = todayRecords.filter((r) => r.clockIn && !r.clockOut).length;
    const clockedIn = todayRecords.filter((r) => r.clockIn).length;
    const onLeaveIds = new Set(leavesToday.map((l) => l.employeeId));
    const workday = this.attendance.isWorkday(s, today);
    const absent = workday ? Math.max(0, activeIds.length - clockedIn - [...onLeaveIds].filter((id) => activeIds.includes(id)).length) : 0;

    // Average attendance and worked hours for the current week
    const weekRows = await this.attendance.summary(user, week.start, today);
    const avgAttendance = weekRows.filter((r) => r.attendancePct !== null);
    const attendanceAvg = avgAttendance.length
      ? round1(avgAttendance.reduce((sum, r) => sum + (r.attendancePct ?? 0), 0) / avgAttendance.length)
      : null;
    const workedHoursWeek = round1(weekRows.reduce((sum, r) => sum + r.workedHours, 0));

    // Overall KPI achievement across active employees (weekly windows)
    const kpiVals: number[] = [];
    for (const id of activeIds) {
      const perf = await this.kpis.performance(id, today);
      if (perf.weighted !== null) kpiVals.push(perf.weighted);
    }
    const overallKpi = kpiVals.length ? round1(kpiVals.reduce((a, b) => a + b, 0) / kpiVals.length) : null;

    // Profitability only for users the permission matrix allows to see it.
    const financials = (await this.perms.has(user, 'dashboard.financials')) ? await this.finance.profitability() : null;

    return {
      today,
      financials,
      employees: {
        total: employees.length,
        active: activeEmployees.length,
        currentlyWorking: working,
        absentToday: absent,
        onLeaveToday: onLeaveIds.size,
      },
      projects: {
        active: projects.filter((p) => p.status === 'ACTIVE').length,
        atRisk: projects.filter((p) => p.status === 'AT_RISK').length,
        completed: projects.filter((p) => p.status === 'COMPLETED').length,
      },
      performance: {
        overallKpiAchievement: overallKpi,
        averageAttendancePct: attendanceAvg,
        workedHoursThisWeek: workedHoursWeek,
        approvedAchievementsThisWeek: approvedThisWeek,
      },
      tasks: { completed: tasksCompleted, overdue: tasksOverdue },
      approvals: { pendingKpiSubmissions: pendingKpi, pendingLeaveRequests: pendingLeave },
      subscriptions: { expiringWithin30Days: expiringSubs },
    };
  }

  /** Project comparison table for every project the user can see. */
  async projects(user: AuthUser) {
    const ids = await this.access.visibleProjectIds(user);
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const projects = await this.prisma.project.findMany({
      where: ids === null ? {} : { id: { in: ids } },
      orderBy: { name: 'asc' },
    });
    const now = new Date();
    const rows: any[] = [];
    for (const p of projects) {
      const assignments = await this.prisma.projectAssignment.findMany({
        where: { projectId: p.id, active: true },
        select: { employeeId: true },
      });
      const members = [...new Set(assignments.map((a) => a.employeeId))];
      let kpiSum = 0;
      let kpiN = 0;
      let done = 0;
      let applicable = 0;
      for (const id of members) {
        const perf = await this.kpis.performance(id, today, p.id);
        if (perf.weighted !== null) {
          kpiSum += perf.weighted;
          kpiN++;
        }
        const day = await this.checklists.buildDay(id, p.id, today);
        done += day.summary.completed;
        applicable += day.rows.filter((r) => r.status !== 'NOT_APPLICABLE').length;
      }
      const [openTasks, overdueTasks] = await Promise.all([
        this.prisma.task.count({ where: { projectId: p.id, status: { notIn: ['DONE', 'SKIPPED'] } } }),
        this.prisma.task.count({ where: { projectId: p.id, status: { notIn: ['DONE', 'SKIPPED'] }, dueDate: { lt: now } } }),
      ]);
      const kpi = kpiN ? round1(kpiSum / kpiN) : null;
      const checklist = applicable ? round1((done / applicable) * 100) : null;
      rows.push({
        project: { id: p.id, name: p.name, color: p.color, status: p.status },
        team: members.length,
        kpiAchievement: kpi,
        checklistCompletion: checklist,
        openTasks,
        overdueTasks,
        health:
          p.status === 'AT_RISK' || (kpi !== null && kpi < 60)
            ? 'AT_RISK'
            : (kpi ?? 100) >= 80 && (checklist ?? 100) >= 80 && overdueTasks === 0
              ? 'ON_TRACK'
              : 'WATCH',
      });
    }
    return rows;
  }

  /** The employee's daily workspace: selected project, checklist, KPIs, tasks, attendance. */
  async workspace(user: AuthUser, projectId?: string) {
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const assignments = await this.prisma.projectAssignment.findMany({
      where: { employeeId: user.sub, active: true },
      include: { project: { select: { id: true, name: true, color: true, status: true } } },
    });
    const projectMap = new Map<string, { project: any; positions: string[] }>();
    for (const a of assignments) {
      const entry = projectMap.get(a.projectId) ?? { project: a.project, positions: [] };
      entry.positions.push(a.position);
      projectMap.set(a.projectId, entry);
    }
    const projects = [...projectMap.values()];
    const selectedId = projectId && projectMap.has(projectId) ? projectId : projects[0]?.project.id;
    const selected = selectedId ? projectMap.get(selectedId) : null;

    const weeklyDate = saturdayOfWeek(today);
    const isWeeklyDay = today === weeklyDate;
    const [checklist, weeklyPack, kpis, tasks, attendance, unread, activity] = await Promise.all([
      selectedId ? this.checklists.buildDay(user.sub, selectedId, today) : Promise.resolve(null),
      selectedId && weeklyDate !== today ? this.checklists.buildDay(user.sub, selectedId, weeklyDate) : Promise.resolve(null),
      selectedId ? this.kpis.performance(user.sub, today, selectedId) : Promise.resolve(null),
      this.prisma.task.findMany({
        where: {
          assigneeId: user.sub,
          status: { notIn: ['DONE', 'SKIPPED'] },
          ...(selectedId ? { projectId: selectedId } : {}),
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: 10,
        include: { project: { select: { id: true, name: true } } },
      }),
      this.prisma.attendanceRecord.findFirst({ where: { employeeId: user.sub, date: dateOnly(today) } }),
      this.prisma.notification.count({ where: { recipientId: user.sub, readAt: null } }),
      this.prisma.activityLog.findMany({
        where: { OR: [{ actorId: user.sub }, { subjectId: user.sub }] },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    return {
      today,
      projects,
      selectedProject: selected ? { id: selectedId, ...selected.project, positions: selected.positions } : null,
      checklist,
      weeklyChecklist: {
        date: weeklyDate,
        locked: !isWeeklyDay,
        rows: (isWeeklyDay ? checklist?.rows : weeklyPack?.rows)?.filter((r: any) => r.cadence === 'weekly') ?? [],
      },
      rhythm: {
        today,
        weekday: weekdayName(today),
        weeklyWorkday: WEEKLY_WORKDAY,
        weeklyDate,
        isWeeklyDay,
        message: isWeeklyDay
          ? 'Saturday is weekly work day. Complete this week’s tasks together with today’s daily list.'
          : weeklyDate > today
            ? `Weekly work is on Saturday ${weeklyDate}. Today is for daily tasks only.`
            : `Weekly work was Saturday ${weeklyDate}. Next weekly day is next Saturday.`,
      },
      kpis,
      tasks,
      attendance: {
        record: attendance,
        metrics: recordMetrics(attendance, s),
        clockedIn: !!attendance?.clockIn && !attendance?.clockOut,
      },
      unreadNotifications: unread,
      activity,
    };
  }

  /** Items that need management attention. */
  async attention(user: AuthUser) {
    const scope = await this.access.projectFilter(user);
    const s = await this.settings.get();
    const today = todayKey(s.timezoneOffsetMinutes);
    const now = new Date();
    const in30 = addDays(today, 30);
    const projectScope = scope.projectId ? { projectId: scope.projectId } : {};
    const canApprove = this.access.hasCompanyView(user) || this.access.can(user, 'page.approvals');

    const [overdueTasks, missed, pendingKpi, atRisk, expiring, leave] = await Promise.all([
      this.prisma.task.findMany({
        where: { ...projectScope, status: { notIn: ['DONE', 'SKIPPED'] }, dueDate: { lt: now } },
        orderBy: { dueDate: 'asc' },
        take: 10,
        include: { project: { select: { id: true, name: true } }, assignee: { select: { id: true, fullName: true } } },
      }),
      this.prisma.checklistCompletion.findMany({
        where: {
          status: 'MISSED',
          date: { gte: dateOnly(addDays(today, -6)), lte: dateOnly(today) },
          checklistItem: projectScope.projectId ? { projectId: projectScope.projectId } : {},
        },
        orderBy: { date: 'desc' },
        take: 10,
        include: { employee: { select: { id: true, fullName: true } }, checklistItem: { select: { title: true, projectId: true } } },
      }),
      canApprove
        ? this.prisma.kpiSubmission.findMany({
            where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW'] }, kpi: projectScope.projectId ? { projectId: projectScope.projectId } : {} },
            orderBy: { submittedAt: 'asc' },
            take: 10,
            include: { kpi: { select: { name: true, projectId: true } }, employee: { select: { fullName: true } } },
          })
        : Promise.resolve([]),
      this.prisma.project.findMany({ where: { ...(scope.projectId ? { id: scope.projectId } : {}), status: 'AT_RISK' }, select: { id: true, name: true } }),
      this.prisma.subscription.findMany({
        where: { ...projectScope, status: 'ACTIVE', renewalDate: { lte: dateOnly(in30) } },
        orderBy: { renewalDate: 'asc' },
        take: 10,
        include: { customer: { select: { id: true, name: true } } },
      }),
      this.access.hasCompanyView(user)
        ? this.prisma.leaveRequest.findMany({
            where: { status: 'PENDING' },
            orderBy: { createdAt: 'asc' },
            take: 10,
            include: { employee: { select: { id: true, fullName: true } } },
          })
        : Promise.resolve([]),
    ]);

    return {
      today,
      overdueTasks,
      missedChecklists: missed,
      pendingApprovals: pendingKpi,
      projectsAtRisk: atRisk,
      expiringSubscriptions: expiring,
      pendingLeave: leave,
      counts: {
        overdueTasks: overdueTasks.length,
        missedChecklists: missed.length,
        pendingApprovals: pendingKpi.length,
        projectsAtRisk: atRisk.length,
        expiringSubscriptions: expiring.length,
        pendingLeave: leave.length,
      },
    };
  }
}
